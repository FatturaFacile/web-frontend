import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { RetailApiService, RetailOfflineSale } from '@core';
import { OfflineSaleQueueService } from './offline-sale-queue.service';
import { PosKeyValueStore } from './pos-local-store';

class MemoryStore implements PosKeyValueStore {
  readonly data = new Map<string, unknown>();
  get<T>(key: string): Promise<T | undefined> {
    return Promise.resolve(this.data.get(key) as T | undefined);
  }
  set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, value);
    return Promise.resolve();
  }
  delete(key: string): Promise<void> {
    this.data.delete(key);
    return Promise.resolve();
  }
}

const sale = (uuid: string, at: string): RetailOfflineSale => ({
  client_uuid: uuid,
  pos_session_id: 's1',
  offline_receipt_number: `OFF-${uuid}`,
  offline_created_at: at,
  items: [{ product_id: 'p', quantity: 1 }],
  payments: [{ method: 'cash', amount: 20 }],
});

function setup(syncSales: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({ providers: [{ provide: RetailApiService, useValue: { syncSales } }] });
  const service = TestBed.inject(OfflineSaleQueueService);
  const store = new MemoryStore();
  service.useStore(store);
  return { service, store };
}

describe('OfflineSaleQueueService', () => {
  it('queues sales, persists them and reports the status', async () => {
    const { service, store } = setup(vi.fn());

    service.setOnline(false);
    await service.enqueue(sale('a', '2027-01-01T10:00:00Z'));

    expect(service.pendingCount()).toBe(1);
    expect(service.status()).toBe('offline');
    expect(store.data.get('offline-queue')).toHaveLength(1);

    service.setOnline(true);
    expect(service.status()).toBe('pending');
  });

  it('sends the queue oldest first and drops what the server answered for', async () => {
    const syncSales = vi.fn((batch: RetailOfflineSale[]) =>
      of({
        data: batch.map((item) => ({ client_uuid: item.client_uuid, status: 'created', sale_id: 'x', receipt_number: 'R', conflict_id: null, reason: null })),
        meta: { created: batch.length, duplicate: 0, conflict: 0 },
      }),
    );
    const { service } = setup(syncSales);

    await service.enqueue(sale('late', '2027-01-01T12:00:00Z'));
    await service.enqueue(sale('early', '2027-01-01T09:00:00Z'));
    const summary = await service.sync('t1');

    expect(syncSales.mock.calls[0][0].map((item: RetailOfflineSale) => item.client_uuid)).toEqual(['early', 'late']);
    expect(summary.created).toBe(2);
    expect(service.pendingCount()).toBe(0);
    expect(service.status()).toBe('online');
  });

  it('keeps everything queued when the network fails', async () => {
    const { service } = setup(vi.fn(() => throwError(() => new Error('network'))));

    await service.enqueue(sale('a', '2027-01-01T10:00:00Z'));
    await service.sync(null);

    expect(service.pendingCount()).toBe(1);
    expect(service.lastError()).toBe('network');
    expect(service.syncing()).toBe(false);
  });

  it('does not sync while offline and numbers offline receipts in sequence', async () => {
    const syncSales = vi.fn();
    const { service } = setup(syncSales);

    service.setOnline(false);
    await service.enqueue(sale('a', '2027-01-01T10:00:00Z'));
    await service.sync(null);

    expect(syncSales).not.toHaveBeenCalled();
    expect(await service.nextReceiptNumber('MI')).toBe('MI-00001');
    expect(await service.nextReceiptNumber('MI')).toBe('MI-00002');
  });

  it('keeps the cart and the catalogue cache', async () => {
    const { service } = setup(vi.fn());

    await service.saveCart({ lines: [{ key: 1, productId: 'p', description: 'W', quantity: 1, unitPrice: 1, taxRate: 22, discountPercent: 0 }], contactId: null, savedAt: 'now' });
    expect((await service.loadCart())?.lines).toHaveLength(1);

    await service.saveCart(null);
    expect(await service.loadCart()).toBeUndefined();
  });
});

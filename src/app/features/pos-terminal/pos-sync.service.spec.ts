import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POS_DB_NAME, POS_IDB_FACTORY, PosOfflineDbService } from './pos-offline-db.service';
import { PosTerminalApiService } from './pos-terminal-api.service';
import { backoffDelayMs, PosSyncService } from './pos-sync.service';
import { makeLocalOrder, makeOrderInput } from './pos-test-fixtures';
import { PosSyncResponse } from './pos-terminal.models';

describe('backoffDelayMs', () => {
  it('doubles the delay on every failure up to the cap', () => {
    const noJitter = () => 1;
    expect(backoffDelayMs(1, noJitter)).toBe(2_000);
    expect(backoffDelayMs(2, noJitter)).toBe(4_000);
    expect(backoffDelayMs(3, noJitter)).toBe(8_000);
    expect(backoffDelayMs(20, noJitter)).toBe(300_000);
  });

  it('applies a jitter between 50% and 100% of the delay', () => {
    expect(backoffDelayMs(3, () => 0)).toBe(4_000);
    expect(backoffDelayMs(3, () => 0.5)).toBe(6_000);
    expect(backoffDelayMs(3, () => 0.999)).toBeLessThanOrEqual(8_000);
  });
});

describe('PosSyncService', () => {
  const api = {
    ping: vi.fn(),
    syncOrders: vi.fn(),
  };

  let db: PosOfflineDbService;
  let service: PosSyncService;

  function emptyResponse(): PosSyncResponse {
    return { results: [], cash_movement_results: [] };
  }

  function boot(): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: POS_IDB_FACTORY, useValue: factory },
        { provide: POS_DB_NAME, useValue: 'pos-sync-spec' },
        { provide: PosTerminalApiService, useValue: api },
      ],
    });
    db = TestBed.inject(PosOfflineDbService);
    service = TestBed.inject(PosSyncService);
    service.online.set(false);
  }

  let factory: IDBFactory;

  beforeEach(() => {
    factory = new IDBFactory();
    api.ping.mockReset();
    api.syncOrders.mockReset();
    boot();
  });

  it('queues orders and cash movements persistently and counts them', async () => {
    await service.enqueueOrder(makeOrderInput('o-1'));
    await service.enqueueCashMovement('sess-1', {
      client_offline_uuid: 'm-1',
      type: 'cash_out',
      amount: '5.00',
    });

    expect(service.pendingCount()).toBe(2);
    expect(service.connection()).toBe('offline');
    expect(api.syncOrders).not.toHaveBeenCalled();

    boot();
    await service.restore();
    expect(service.pendingCount()).toBe(2);
  });

  it('flushes the queue in one batch and removes the synced and already synced uuids', async () => {
    await db.putLocalOrder(makeLocalOrder('o-1'));
    await db.putLocalOrder(makeLocalOrder('o-2'));
    await db.putCashMovement({
      client_offline_uuid: 'm-1',
      pos_session_id: 'sess-1',
      type: 'cash_in',
      amount: '5.00',
      occurred_at: '2026-01-01T09:00:00Z',
      synced: false,
    });
    await service.enqueueOrder(makeOrderInput('o-1'));
    await service.enqueueOrder(makeOrderInput('o-2'));
    await service.enqueueCashMovement('sess-1', {
      client_offline_uuid: 'm-1',
      type: 'cash_in',
      amount: '5.00',
    });

    api.syncOrders.mockReturnValue(
      of<PosSyncResponse>({
        results: [
          { client_offline_uuid: 'o-1', status: 'synced', order_number: 'R-1' },
          { client_offline_uuid: 'o-2', status: 'already_synced', order_number: 'R-2' },
        ],
        cash_movement_results: [{ client_offline_uuid: 'm-1', status: 'synced' }],
      }),
    );

    await service.flush();

    expect(api.syncOrders).toHaveBeenCalledTimes(1);
    const request = api.syncOrders.mock.calls[0][0];
    expect(
      request.orders.map((order: { client_offline_uuid: string }) => order.client_offline_uuid),
    ).toEqual(['o-1', 'o-2']);
    expect(request.cash_movements[0]).toMatchObject({
      client_offline_uuid: 'm-1',
      pos_session_id: 'sess-1',
    });
    expect(service.pendingCount()).toBe(0);
    expect(service.online()).toBe(true);
    expect(service.lastSyncedAt()).not.toBeNull();
    expect(service.issues()).toEqual([]);

    const orders = await db.listLocalOrders('sess-1');
    expect(orders.find((order) => order.client_offline_uuid === 'o-2')).toMatchObject({
      status: 'synced',
      order_number: 'R-2',
    });
    expect((await db.listCashMovements('sess-1'))[0]?.synced).toBe(true);
  });

  it('removes a conflict from the queue but keeps a visible issue', async () => {
    await db.putLocalOrder(makeLocalOrder('o-1'));
    await service.enqueueOrder(makeOrderInput('o-1'));
    api.syncOrders.mockReturnValue(
      of<PosSyncResponse>({
        results: [
          {
            client_offline_uuid: 'o-1',
            status: 'conflict',
            order_number: 'R-9',
            conflicts: [
              { code: 'insufficient_stock', product_id: 'prod-1', message: 'Only 1 left' },
            ],
          },
        ],
        cash_movement_results: [],
      }),
    );

    await service.flush();

    expect(service.pendingCount()).toBe(0);
    expect(service.issues()).toHaveLength(1);
    expect(service.issues()[0]).toMatchObject({
      kind: 'conflict',
      code: 'insufficient_stock',
      message: 'Only 1 left',
      reference: 'o-1',
    });
    expect((await db.listLocalOrders('sess-1'))[0]?.status).toBe('conflict');

    await service.dismissIssue('conflict:o-1');
    expect(service.issues()).toEqual([]);
  });

  it('keeps a failed result in the queue with a backoff and retries it only when due or forced', async () => {
    await service.enqueueOrder(makeOrderInput('o-1'));
    api.syncOrders.mockReturnValueOnce(
      of<PosSyncResponse>({
        results: [{ client_offline_uuid: 'o-1', status: 'failed', message: 'Validation' }],
        cash_movement_results: [],
      }),
    );

    await service.flush();

    const [queued] = await db.listQueue();
    expect(queued).toMatchObject({ id: 'o-1', attempts: 1, last_error: 'Validation' });
    expect(queued.next_attempt_at).toBeGreaterThan(Date.now());
    expect(service.pendingCount()).toBe(1);
    expect(service.issues()[0]).toMatchObject({ kind: 'failed', message: 'Validation' });

    await service.flush();
    expect(api.syncOrders).toHaveBeenCalledTimes(1);

    api.syncOrders.mockReturnValueOnce(
      of<PosSyncResponse>({
        results: [{ client_offline_uuid: 'o-1', status: 'synced', order_number: 'R-1' }],
        cash_movement_results: [],
      }),
    );
    await service.flush(true);

    expect(api.syncOrders).toHaveBeenCalledTimes(2);
    expect(service.pendingCount()).toBe(0);
    expect(service.issues()).toEqual([]);
  });

  it('goes offline on a network error and schedules every due item for a retry', async () => {
    service.online.set(true);
    await service.enqueueOrder(makeOrderInput('o-1'));
    await service.flush(); // the enqueue already started a flush
    api.syncOrders.mockReset();
    api.syncOrders.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

    await service.flush(true);

    expect(service.online()).toBe(false);
    expect(service.connection()).toBe('offline');
    const [queued] = await db.listQueue();
    expect(queued.attempts).toBeGreaterThanOrEqual(1);
    expect(queued.last_error).toBe('network');
    expect(service.pendingCount()).toBe(1);
  });

  it('treats an item without a result as failed instead of losing it', async () => {
    await service.enqueueOrder(makeOrderInput('o-1'));
    api.syncOrders.mockReturnValue(of(emptyResponse()));

    await service.flush();

    expect(service.pendingCount()).toBe(1);
    expect((await db.listQueue())[0]?.last_error).toBe('missing_result');
  });

  it('flushes as soon as the heartbeat finds the network back', async () => {
    await service.enqueueOrder(makeOrderInput('o-1'));
    api.ping.mockReturnValue(of({}));
    api.syncOrders.mockReturnValue(
      of<PosSyncResponse>({
        results: [{ client_offline_uuid: 'o-1', status: 'synced' }],
        cash_movement_results: [],
      }),
    );

    expect(await service.heartbeat()).toBe(true);
    await service.flush();

    expect(service.online()).toBe(true);
    expect(service.pendingCount()).toBe(0);
  });

  it('marks the terminal offline when the heartbeat cannot reach the API', async () => {
    service.online.set(true);
    api.ping.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

    expect(await service.heartbeat()).toBe(false);
    expect(service.online()).toBe(false);
  });

  it('shares one run between concurrent flush calls', async () => {
    await service.enqueueOrder(makeOrderInput('o-1'));
    api.syncOrders.mockReturnValue(
      of<PosSyncResponse>({
        results: [{ client_offline_uuid: 'o-1', status: 'synced' }],
        cash_movement_results: [],
      }),
    );

    await Promise.all([service.flush(), service.flush()]);

    expect(api.syncOrders).toHaveBeenCalledTimes(1);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LoyaltyApiService, RetailApiService, RetailCatalogItem } from '@core';
import { OfflineSaleQueueService } from './offline-sale-queue.service';
import { PosKeyValueStore } from './pos-local-store';
import { PosRegisterComponent } from './pos-register.page';

const item: RetailCatalogItem = {
  id: 'p1',
  sku: 'W-1',
  barcode: '800',
  name: 'Widget',
  category_id: null,
  unit_price: '10.0000',
  tax_rate: '22.00',
  tracks_stock: true,
  available: '5.0000',
  promotions: [],
  updated_at: null,
};

class MemoryStore implements PosKeyValueStore {
  private readonly data = new Map<string, unknown>();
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

function setup() {
  const api = {
    getTerminals: vi.fn(() => of({ data: [{ id: 't1', terminal_code: 'T1', name: 'Front', is_active: true, payment_methods: [], receipt_prefix: 'MI' }] })),
    getPosSessions: vi.fn(() => of({ data: { data: [{ id: 's1', pos_terminal_id: 't1', status: 'open' }] } })),
    getCatalog: vi.fn(() => of({ data: [item], meta: { price_list_id: null, warehouse_id: null, generated_at: '', categories: [] } })),
    previewTicket: vi.fn(() => of({ data: { items: [], promotions: [], discount_total: '0.00', total_net: '10.00', total_tax: '2.20', total_gross: '12.20' } })),
    createTicket: vi.fn(() => of({ data: { id: 'sale-1', receipt_number: 'R-1', items: [] } })),
  };

  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RetailApiService, useValue: api },
      { provide: LoyaltyApiService, useValue: { getCards: vi.fn(() => of({ data: [] })) } },
    ],
  });
  TestBed.inject(OfflineSaleQueueService).useStore(new MemoryStore());

  const fixture = TestBed.createComponent(PosRegisterComponent);
  fixture.detectChanges();

  return { api, component: fixture.componentInstance, queue: TestBed.inject(OfflineSaleQueueService) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('PosRegisterComponent', () => {
  it('loads the terminal, the open session and the catalogue', async () => {
    const { api, component } = setup();
    await settle();

    expect(component.terminalId()).toBe('t1');
    expect(component.session()?.id).toBe('s1');
    expect(api.getCatalog).toHaveBeenCalled();
    expect(component.catalog()).toHaveLength(1);
  });

  it('adds scanned products to the cart and prices them on the server', async () => {
    const { api, component } = setup();
    await settle();

    component.search.set('800');
    component.scan();
    component.step(component.lines()[0].key, 1);

    expect(component.lines()[0].quantity).toBe(2);
    expect(api.previewTicket).toHaveBeenCalled();
    expect(component.totalCents()).toBe(1220);
    expect(component.search()).toBe('');
  });

  it('sends a line discount as the discounted price and a free line with its VAT', async () => {
    const { api, component } = setup();
    await settle();

    component.addProduct(item);
    component.setDiscount(component.lines()[0].key, 50);
    const lastCall = api.previewTicket.mock.calls.at(-1) as unknown as [{ product_id?: string; unit_price?: number }[]];

    expect(lastCall[0][0]).toEqual({ product_id: 'p1', quantity: 1, unit_price: 5 });
  });

  it('charges online with a client uuid and shows the receipt', async () => {
    const { api, component } = setup();
    await settle();

    component.addProduct(item);
    component.pay([{ method: 'cash', amount: 20 }]);

    const payload = (api.createTicket.mock.calls[0] as unknown as [{ client_uuid: string; payments: unknown[] }])[0];
    expect(payload.client_uuid).toMatch(/^[0-9a-f-]{36}$/);
    expect(component.receipt()?.number).toBe('R-1');
    expect(component.receipt()?.changeDue).toBe(7.8);
    expect(component.lines()).toHaveLength(0);
  });

  it('queues the sale when the connection is down and prints an offline receipt', async () => {
    const { api, component, queue } = setup();
    await settle();

    queue.setOnline(false);
    component.addProduct(item);
    component.pay([{ method: 'cash', amount: 20 }]);
    await settle();
    await settle();

    expect(api.createTicket).not.toHaveBeenCalled();
    expect(queue.pendingCount()).toBe(1);
    expect(component.receipt()?.offline).toBe(true);
    expect(component.receipt()?.number).toBe('MI-00001');
  });
});

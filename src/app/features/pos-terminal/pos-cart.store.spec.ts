import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { effectivePriceList, PosCartStore, PosCartStoreInstance } from './pos-cart.store';
import { POS_DB_NAME, POS_IDB_FACTORY, PosOfflineDbService } from './pos-offline-db.service';
import { makeCustomer, makeProduct, makeSnapshot } from './pos-test-fixtures';

describe('PosCartStore', () => {
  let store: PosCartStoreInstance;
  let snapshot = makeSnapshot();

  beforeEach(async () => {
    snapshot = makeSnapshot({
      price_lists: [
        ...makeSnapshot().price_lists,
        {
          id: 'pl-vip',
          name: 'VIP',
          currency: 'EUR',
          is_default: false,
          items: [{ product_id: 'prod-1', price: '7.00', min_quantity: '1' }],
        },
      ],
    });

    TestBed.configureTestingModule({
      providers: [
        PosCartStore,
        { provide: POS_IDB_FACTORY, useValue: new IDBFactory() },
        { provide: POS_DB_NAME, useValue: 'pos-cart-spec' },
      ],
    });
    await TestBed.inject(PosOfflineDbService).saveCatalog('term-1', snapshot);
    store = TestBed.inject(PosCartStore);
    store.configure({
      priceLists: snapshot.price_lists,
      defaultPriceListId: null,
      cashRounding: false,
    });
  });

  const product = (id = 'prod-1') => snapshot.products.find((candidate) => candidate.id === id)!;

  it('adds a product at the default list price and merges a second scan into the same line', () => {
    store.addProduct(product(), { barcode: '8000000000011' });
    store.addProduct(product(), { barcode: '8000000000011' });

    expect(store.lines()).toHaveLength(1);
    expect(store.lines()[0]).toMatchObject({
      quantity: '2',
      unit_price_net: '9.00',
      barcode_scanned: '8000000000011',
    });
    expect(store.totals().subtotal_net_cents).toBe(1800);
    expect(store.totals().total_vat_cents).toBe(396);
    expect(store.totals().total_gross_cents).toBe(2196);
  });

  it('follows the price tiers when the quantity changes and drops the line at zero', () => {
    const key = store.addProduct(product());
    store.setQuantity(key, '10');
    expect(store.lines()[0].unit_price_net).toBe('8.00');
    store.setQuantity(key, '3');
    expect(store.lines()[0].unit_price_net).toBe('9.00');

    store.setQuantity(key, '0');
    expect(store.isEmpty()).toBe(true);
  });

  it('keeps a typed price override when the quantity changes, until it is reset', () => {
    const key = store.addProduct(product());
    store.overridePrice(key, '5.00');
    store.setQuantity(key, '20');
    expect(store.lines()[0]).toMatchObject({ unit_price_net: '5.00', price_overridden: true });

    store.resetPrice(key);
    expect(store.lines()[0]).toMatchObject({ unit_price_net: '8.00', price_overridden: false });
  });

  it('applies and clamps the line discount', () => {
    const key = store.addProduct(product());
    store.setDiscount(key, '10');
    expect(store.lines()[0].discount_percent).toBe('10');
    expect(store.totals().subtotal_net_cents).toBe(810);

    store.setDiscount(key, '250');
    expect(store.lines()[0].discount_percent).toBe('100');
    expect(store.totals().total_gross_cents).toBe(0);
  });

  it('reprices the lines with the price list of the customer', () => {
    store.addProduct(product());
    expect(store.lines()[0].unit_price_net).toBe('9.00');

    store.setCustomer(makeCustomer({ price_list_id: 'pl-vip' }));
    expect(store.priceList()?.id).toBe('pl-vip');
    expect(store.lines()[0].unit_price_net).toBe('7.00');

    store.setCustomer(null);
    expect(store.lines()[0].unit_price_net).toBe('9.00');
  });

  it('keeps lot tracked lines apart and gives every serial its own line', () => {
    const lotted = makeProduct({
      id: 'lot-1',
      sku: 'L',
      tracking_type: 'lot',
      barcodes: [],
      barcode: null,
    });
    store.addProduct(lotted, { lot: { id: 'lot-a', lot_number: 'A1' } });
    store.addProduct(lotted, { lot: { id: 'lot-a', lot_number: 'A1' } });
    store.addProduct(lotted, { lot: { id: 'lot-b', lot_number: 'B1' } });
    expect(store.lines().map((line) => [line.lot_label, line.quantity])).toEqual([
      ['A1', '2'],
      ['B1', '1'],
    ]);

    const serialised = makeProduct({
      id: 'ser-1',
      sku: 'S',
      tracking_type: 'serial',
      barcodes: [],
      barcode: null,
    });
    store.addProduct(serialised, { serial: { id: 'sn-1', serial_number: 'SN1' } });
    store.addProduct(serialised, { serial: { id: 'sn-2', serial_number: 'SN2' } });
    expect(store.lines().filter((line) => line.product_id === 'ser-1')).toHaveLength(2);
  });

  it('previews the Swiss rounding when it is configured', () => {
    store.configure({ priceLists: [], defaultPriceListId: null, cashRounding: true });
    store.addProduct(makeProduct({ unit_price_net: '9.27', vat_rate: '8.1' }));

    expect(store.totals()).toMatchObject({
      total_gross_cents: 1002,
      payable_cents: 1000,
      rounding_cents: -2,
    });
  });

  it('builds the order payload with a customer id, or with new_customer for an offline customer', () => {
    store.addProduct(product(), { barcode: '8000000000011' });
    store.setDocumentType('fattura_pa');
    store.setNote('gift wrap');
    store.setCustomer(makeCustomer());

    const online = store.toOrderInput(
      'sess-1',
      [{ tender_type: 'card_eft', amount: '10.98' }],
      '2026-01-01T10:00:00Z',
    );
    expect(online).toMatchObject({
      pos_session_id: 'sess-1',
      customer_id: 'cust-1',
      new_customer: null,
      price_list_id: 'pl-1',
      document_type: 'fattura_pa',
      note: 'gift wrap',
      table_label: null,
      issued_at: '2026-01-01T10:00:00Z',
    });
    expect(online.lines[0]).toMatchObject({
      product_id: 'prod-1',
      quantity: '1',
      unit_price_net: '9.00',
      barcode_scanned: '8000000000011',
    });
    expect(online.client_offline_uuid).toBe(store.clientUuid());

    store.setCustomer(
      makeCustomer({
        id: 'offline-uuid',
        pending: true,
        new_customer: { company_name: 'Neu GmbH', country: 'CH', uid_number: 'CHE-1' },
      }),
    );
    const offline = store.toOrderInput('sess-1', []);
    expect(offline.customer_id).toBeNull();
    expect(offline.new_customer).toMatchObject({
      company_name: 'Neu GmbH',
      client_uuid: 'offline-uuid',
    });
  });

  it('restores a parked cart with its order identity and starts a new one on clear', () => {
    store.addProduct(product());
    store.setTableLabel('T4');
    const parked = store.snapshot();

    store.clear();
    expect(store.isEmpty()).toBe(true);
    expect(store.clientUuid()).not.toBe(parked.client_offline_uuid);
    expect(store.tableLabel()).toBe('');

    store.restore(parked);
    expect(store.clientUuid()).toBe(parked.client_offline_uuid);
    expect(store.lines()).toHaveLength(1);
    expect(store.tableLabel()).toBe('T4');
  });
});

describe('effectivePriceList', () => {
  const lists = makeSnapshot().price_lists;

  it('prefers the customer list, then the terminal default, then the flagged default', () => {
    expect(effectivePriceList(lists, makeCustomer({ price_list_id: 'pl-1' }), null)?.id).toBe(
      'pl-1',
    );
    expect(effectivePriceList(lists, null, 'pl-1')?.id).toBe('pl-1');
    expect(effectivePriceList(lists, null, null)?.id).toBe('pl-1');
    expect(effectivePriceList([], null, null)).toBeNull();
  });
});

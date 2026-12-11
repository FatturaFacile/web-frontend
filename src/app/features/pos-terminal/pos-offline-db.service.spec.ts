import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { POS_DB_NAME, POS_IDB_FACTORY, PosOfflineDbService } from './pos-offline-db.service';
import {
  makeCustomer,
  makeLine,
  makeLocalOrder,
  makeOrderInput,
  makeProduct,
  makeSession,
  makeSnapshot,
  makeTerminal,
} from './pos-test-fixtures';
import { PosParkedCart } from './pos-terminal.models';

describe('PosOfflineDbService', () => {
  let factory: IDBFactory;

  function create(): PosOfflineDbService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: POS_IDB_FACTORY, useValue: factory },
        { provide: POS_DB_NAME, useValue: 'pos-spec' },
      ],
    });
    return TestBed.inject(PosOfflineDbService);
  }

  beforeEach(() => {
    factory = new IDBFactory();
  });

  it('persists the catalog and rebuilds the in-memory indexes after a reload', async () => {
    const first = create();
    await first.saveCatalog('term-1', makeSnapshot());
    expect(first.findByBarcode('8000000000028')?.id).toBe('prod-1');

    const reloaded = create();
    expect(reloaded.findByBarcode('8000000000028')).toBeUndefined();

    const catalog = await reloaded.loadCatalog('term-1');
    expect(catalog?.products).toHaveLength(2);
    expect(catalog?.categories).toHaveLength(2);
    expect(catalog?.warehouse.code).toBe('MAIN');
    expect(reloaded.findByBarcode('8000000000028')?.name).toBe('Espresso beans');
    expect(reloaded.findByBarcode(' SKU-2 ')?.id).toBe('prod-2');
    expect(reloaded.productById('prod-2')?.name).toBe('Green tea');
    expect(reloaded.findByBarcode('0000')).toBeUndefined();
  });

  it('looks a barcode up in the in-memory map well under 50 ms even with a large catalog', async () => {
    const db = create();
    const products = Array.from({ length: 20_000 }, (_, index) =>
      makeProduct({
        id: `p-${index}`,
        sku: `S-${index}`,
        barcode: `4000${String(index).padStart(9, '0')}`,
        barcodes: [`4000${String(index).padStart(9, '0')}`],
      }),
    );
    await db.saveCatalog('term-1', makeSnapshot({ products }));

    const started = performance.now();
    const found = db.findByBarcode('4000000019999');
    const elapsed = performance.now() - started;

    expect(found?.id).toBe('p-19999');
    expect(elapsed).toBeLessThan(50);
  });

  it('replaces the previous products of the terminal on a new snapshot and keeps other terminals', async () => {
    const db = create();
    await db.saveCatalog('term-1', makeSnapshot());
    await db.saveCatalog(
      'term-2',
      makeSnapshot({
        products: [makeProduct({ id: 'only-2', sku: 'X', barcode: null, barcodes: [] })],
      }),
    );
    await db.saveCatalog(
      'term-1',
      makeSnapshot({
        products: [makeProduct({ id: 'prod-9', sku: 'S9', barcode: '999', barcodes: ['999'] })],
      }),
    );

    expect((await db.loadCatalog('term-1'))?.products.map((product) => product.id)).toEqual([
      'prod-9',
    ]);
    expect((await db.loadCatalog('term-2'))?.products.map((product) => product.id)).toEqual([
      'only-2',
    ]);
    expect(await db.loadCatalog('term-3')).toBeNull();
    expect(db.catalog).toBeNull();
  });

  it('searches products by text and category', async () => {
    const db = create();
    await db.saveCatalog('term-1', makeSnapshot());

    expect(db.searchProducts('tea').map((product) => product.id)).toEqual(['prod-2']);
    expect(db.searchProducts('', 'cat-1').map((product) => product.id)).toEqual(['prod-1']);
    expect(db.searchProducts('sku-')).toHaveLength(2);
  });

  it('searches customers offline and keeps offline-created customers', async () => {
    const db = create();
    await db.saveCatalog('term-1', makeSnapshot());
    await db.upsertCustomer(
      makeCustomer({
        id: 'uuid-new',
        display_name: 'Bianchi Mario',
        vat_number: null,
        fiscal_code: 'BNCMRA80A01H501Z',
        email: 'mario@bianchi.example',
        pending: true,
      }),
    );

    expect(db.searchCustomers('rossi').map((customer) => customer.id)).toEqual(['cust-1']);
    expect(db.searchCustomers('bncmra')[0]?.pending).toBe(true);
    expect(db.searchCustomers('')).toHaveLength(2);

    const reloaded = create();
    await reloaded.loadCustomers();
    expect(reloaded.searchCustomers('bianchi')).toHaveLength(1);
  });

  it('stores the active session, cash movements, local orders, parked carts and the draft', async () => {
    const db = create();
    await db.saveSession({ pos_terminal_id: 'term-1', session: makeSession(), closed: false });
    expect((await db.loadSession('term-1'))?.session.id).toBe('sess-1');

    await db.putCashMovement({
      client_offline_uuid: 'mv-1',
      pos_session_id: 'sess-1',
      type: 'cash_in',
      amount: '20.00',
      occurred_at: '2026-01-01T09:00:00Z',
      synced: false,
    });
    await db.markCashMovementSynced('mv-1');
    expect((await db.listCashMovements('sess-1'))[0]?.synced).toBe(true);
    expect(await db.listCashMovements('other')).toEqual([]);

    await db.putLocalOrder(makeLocalOrder('o-1'));
    await db.updateLocalOrder('o-1', { status: 'synced', order_number: 'R-1' });
    expect((await db.listLocalOrders('sess-1'))[0]).toMatchObject({
      status: 'synced',
      order_number: 'R-1',
    });

    const parked: PosParkedCart = {
      client_offline_uuid: 'park-1',
      pos_terminal_id: 'term-1',
      pos_session_id: 'sess-1',
      cart: {
        client_offline_uuid: 'park-1',
        lines: [makeLine()],
        customer: null,
        document_type: 'receipt',
        note: '',
        table_label: 'T4',
      },
      total_gross_cents: 1220,
      parked_at: '2026-01-01T09:10:00Z',
      mirrored: false,
      server_order_id: null,
    };
    await db.putParked(parked);
    expect((await db.listParked('sess-1')).map((entry) => entry.cart.table_label)).toEqual(['T4']);
    await db.deleteParked('park-1');
    expect(await db.getParked('park-1')).toBeNull();

    await db.saveDraft('term-1', parked.cart);
    expect((await db.loadDraft('term-1'))?.lines).toHaveLength(1);
    await db.clearDraft('term-1');
    expect(await db.loadDraft('term-1')).toBeNull();
  });

  it('keeps the sync queue and the issues across a reload', async () => {
    const db = create();
    const base = {
      kind: 'order' as const,
      pos_session_id: 'sess-1',
      attempts: 0,
      next_attempt_at: 0,
      last_error: null,
    };
    await db.putQueueItem({
      ...base,
      id: 'b',
      payload: makeOrderInput('b'),
      created_at: '2026-01-01T09:02:00Z',
    });
    await db.putQueueItem({
      ...base,
      id: 'a',
      payload: makeOrderInput('a'),
      created_at: '2026-01-01T09:01:00Z',
    });
    await db.putIssue({
      id: 'conflict:a',
      kind: 'conflict',
      item_kind: 'order',
      reference: 'a',
      code: 'insufficient_stock',
      message: null,
      at: '2026-01-01T10:00:00Z',
    });

    const reloaded = create();
    expect((await reloaded.listQueue()).map((item) => item.id)).toEqual(['a', 'b']);
    expect(await reloaded.countQueue()).toBe(2);
    expect(await reloaded.listIssues()).toHaveLength(1);

    await reloaded.deleteQueueItem('a');
    await reloaded.deleteIssue('conflict:a');
    expect(await reloaded.countQueue()).toBe(1);
    expect(await reloaded.listIssues()).toEqual([]);
  });

  it('caches the terminals and clears everything', async () => {
    const db = create();
    await db.saveTerminals([makeTerminal()]);
    expect(await db.loadTerminals()).toHaveLength(1);

    await db.saveCatalog('term-1', makeSnapshot());
    await db.clearAll();

    expect(await db.loadTerminals()).toEqual([]);
    expect(db.findByBarcode('8000000000011')).toBeUndefined();
    expect(await db.loadCatalog('term-1')).toBeNull();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosCartStore } from './pos-cart.store';
import { PosOfflineDbService } from './pos-offline-db.service';
import { PosSyncService } from './pos-sync.service';
import { PosTerminalApiService } from './pos-terminal-api.service';
import {
  errorMessageOf,
  isRetryableFailure,
  PosBusinessError,
  PosTerminalFacade,
} from './pos-terminal.facade';
import { makeTerminal } from './pos-test-fixtures';

const failed = (status: number, detail = 'Refused') =>
  throwError(() => new HttpErrorResponse({ status, error: { detail } }));

describe('PosTerminalFacade', () => {
  const terminal = makeTerminal({ id: 'term-1' });
  const openShift = {
    id: 'sess-1',
    status: 'open',
    opening_cash_float: '100.00',
    expected_closing_cash: '150.00',
  };

  const createApi = () => ({
    listTerminals: vi.fn(() => of([terminal])),
    catalogSnapshot: vi.fn(() => of({})),
    currentSession: vi.fn(() => of<unknown>(openShift)),
    openSession: vi.fn(() => of(openShift)),
    recordCashMovement: vi.fn(() => of({})),
    xReport: vi.fn(() => of({ local: false })),
    parkOrder: vi.fn(() => of({ id: 'srv-1' })),
    discardOrder: vi.fn(() => of(undefined)),
    quickCustomer: vi.fn(() => of({ id: 'cust-9' })),
    lookupGiftCard: vi.fn(() => of({ code: 'GC' })),
    lookupLoyalty: vi.fn(() => of({ points: 10 })),
    completeOrder: vi.fn(() =>
      of({ order_number: 'R-1', invoice: { invoice_number: 'INV-1', qr_bill_url: null } }),
    ),
    beginClosing: vi.fn(() => of({ ...openShift, status: 'closing_control' })),
    closeSession: vi.fn(() => of({ difference: '0.00' })),
  });

  const createDb = () => ({
    saveTerminals: vi.fn(async () => undefined),
    loadTerminals: vi.fn(async () => [terminal, makeTerminal({ id: 'old', is_active: false })]),
    saveCatalog: vi.fn(async () => ({ price_lists: [], loyalty: { point_value: '0.0200' } })),
    loadCatalog: vi.fn(async () => null),
    loadSession: vi.fn(async () => null as unknown),
    saveSession: vi.fn(async () => undefined),
    clearSession: vi.fn(async () => undefined),
    loadDraft: vi.fn(async () => ({ lines: [{}] }) as unknown),
    saveDraft: vi.fn(async () => undefined),
    clearDraft: vi.fn(async () => undefined),
    listCashMovements: vi.fn(async () => []),
    listParked: vi.fn(async () => []),
    listLocalOrders: vi.fn(async () => []),
    putCashMovement: vi.fn(async () => undefined),
    markCashMovementSynced: vi.fn(async () => undefined),
    putParked: vi.fn(async () => undefined),
    deleteParked: vi.fn(async () => undefined),
    upsertCustomer: vi.fn(async () => undefined),
    putLocalOrder: vi.fn(async () => undefined),
  });

  const createCart = () => ({
    configure: vi.fn(),
    restore: vi.fn(),
    clear: vi.fn(),
    setNote: vi.fn(),
    setTableLabel: vi.fn(),
    isEmpty: vi.fn(() => false),
    note: vi.fn(() => 'note'),
    tableLabel: vi.fn(() => 'T1'),
    snapshot: vi.fn(() => ({ client_offline_uuid: 'uuid-1' })),
    totals: vi.fn(() => ({
      subtotal_net_cents: 820,
      total_vat_cents: 180,
      total_gross_cents: 1000,
      vat_breakdown: [{ rate: '22', net_cents: 820, vat_cents: 180 }],
    })),
    lines: vi.fn(() => []),
    customer: vi.fn(() => null),
    toOrderInput: vi.fn((sessionId: string, payments: unknown[]) => ({
      client_offline_uuid: 'abcdef12-3456',
      pos_session_id: sessionId,
      issued_at: '2026-01-01T10:00:00Z',
      document_type: 'receipt',
      payments,
    })),
  });

  const summary = {
    adjustment_cents: 0,
    payable_cents: 1000,
    change_cents: 0,
    cash_tendered_cents: 0,
    cash_applied_cents: 0,
  } as never;
  const entries = [{ tender_type: 'card', amount_cents: 1000 }] as never;

  let api: ReturnType<typeof createApi>;
  let db: ReturnType<typeof createDb>;
  let cart: ReturnType<typeof createCart>;
  const online = signal(true);
  const sync = {
    online,
    start: vi.fn(async () => undefined),
    pendingCount: vi.fn(() => 0),
    enqueueOrder: vi.fn(async () => undefined),
    enqueueCashMovement: vi.fn(async () => undefined),
  };

  let facade: PosTerminalFacade;

  beforeEach(() => {
    localStorage.clear();
    online.set(true);
    vi.clearAllMocks();
    api = createApi();
    db = createDb();
    cart = createCart();
    TestBed.configureTestingModule({
      providers: [
        PosTerminalFacade,
        { provide: PosTerminalApiService, useValue: api },
        { provide: PosOfflineDbService, useValue: db },
        { provide: PosSyncService, useValue: sync },
        { provide: PosCartStore, useValue: cart },
      ],
    });
    facade = TestBed.inject(PosTerminalFacade);
  });

  afterEach(() => localStorage.clear());

  const enter = () => facade.selectTerminal(terminal);

  it('tells a failure that can be retried from a refusal', () => {
    expect(isRetryableFailure(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(isRetryableFailure(new HttpErrorResponse({ status: 503 }))).toBe(true);
    expect(isRetryableFailure(new HttpErrorResponse({ status: 422 }))).toBe(false);
    expect(isRetryableFailure(new PosBusinessError('no', 422))).toBe(false);
    expect(isRetryableFailure(new Error('network'))).toBe(true);

    expect(errorMessageOf(new Error('boom'))).toBe('boom');
    expect(errorMessageOf('text')).toBeNull();
    expect(
      errorMessageOf(new HttpErrorResponse({ error: { errors: { amount: ['Too high'] } } })),
    ).toBe('Too high');
    expect(errorMessageOf(new HttpErrorResponse({ error: { message: 'Nope' } }))).toBe('Nope');
    expect(errorMessageOf(new HttpErrorResponse({ error: null }))).toBeNull();
  });

  it('re-enters the terminal used last and restores the cart in progress', async () => {
    localStorage.setItem('ff_pos_terminal_id', 'term-1');

    await facade.init();

    expect(facade.terminal()?.id).toBe('term-1');
    expect(facade.sessionOpen()).toBe(true);
    expect(facade.session()?.expected_closing_cash).toBeUndefined();
    expect(facade.loyaltyPointValue()).toBe('0.0200');
    expect(facade.currency()).toBe('EUR');
    expect(cart.configure).toHaveBeenCalled();
    expect(cart.restore).toHaveBeenCalled();
    expect(facade.loading()).toBe(false);

    facade.leaveTerminal();
    expect(facade.terminal()).toBeNull();
    expect(localStorage.getItem('ff_pos_terminal_id')).toBeNull();
  });

  it('falls back to the cached terminals and shift while the API cannot be reached', async () => {
    api.listTerminals.mockReturnValueOnce(failed(0));
    api.catalogSnapshot.mockReturnValueOnce(failed(0));
    api.currentSession.mockReturnValueOnce(failed(0));
    db.loadSession.mockResolvedValueOnce({ closed: false, session: openShift });

    await facade.loadTerminals();
    await enter();

    expect(facade.terminalsFromCache()).toBe(true);
    expect(facade.terminals().map((item) => item.id)).toEqual(['term-1']);
    expect(facade.catalog()).toBeNull();
    expect(facade.loyaltyPointValue()).toBe('0.0100');
    expect(facade.session()?.id).toBe('sess-1');
  });

  it('forgets a cached shift the server no longer has', async () => {
    db.loadSession.mockResolvedValueOnce({ closed: false, session: openShift });
    api.currentSession.mockReturnValueOnce(of(null));

    await enter();

    expect(db.clearSession).toHaveBeenCalledWith('term-1');
    expect(facade.session()).toBeNull();
    expect(facade.parked()).toEqual([]);
  });

  it('refreshes the catalog only inside a terminal and while online', async () => {
    expect(await facade.refreshCatalog()).toBe(false);
    await enter();

    expect(await facade.refreshCatalog()).toBe(true);
    api.catalogSnapshot.mockReturnValueOnce(failed(500));
    expect(await facade.refreshCatalog()).toBe(false);
  });

  it('opens a shift and turns a refusal into a business error', async () => {
    await expect(facade.openSession('100.00')).rejects.toThrow('No terminal selected');
    await enter();

    expect((await facade.openSession('100.00')).id).toBe('sess-1');

    api.openSession.mockReturnValueOnce(failed(409, 'Already open'));
    await expect(facade.openSession('100.00')).rejects.toThrow('Already open');
  });

  it('sends a cash movement, queues it offline and raises a refusal', async () => {
    await expect(facade.recordCashMovement('cash_in', '5.00', null)).rejects.toThrow(
      'No open session',
    );
    await enter();

    await facade.recordCashMovement('cash_in', '5.00', 'float');
    expect(db.markCashMovementSynced).toHaveBeenCalledTimes(1);
    expect(sync.enqueueCashMovement).not.toHaveBeenCalled();

    api.recordCashMovement.mockReturnValueOnce(failed(503));
    await facade.recordCashMovement('cash_out', '5.00', null);
    online.set(false);
    await facade.recordCashMovement('safe_drop', '5.00', null);
    expect(sync.enqueueCashMovement).toHaveBeenCalledTimes(2);

    online.set(true);
    api.recordCashMovement.mockReturnValueOnce(failed(422, 'Too much'));
    await expect(facade.recordCashMovement('cash_out', '999.00', null)).rejects.toThrow('Too much');
  });

  it('computes the X report on the device when the server cannot', async () => {
    await enter();
    expect((await facade.xReport()).local).toBe(false);

    api.xReport.mockReturnValueOnce(failed(500));
    const report = await facade.xReport();

    expect(report.local).toBe(true);
    expect(report.cash.expected_closing_cash).toBe('100.00');
  });

  it('parks the cart and mirrors it on the server', async () => {
    await enter();

    await facade.park('later', 'T2');

    expect(cart.setNote).toHaveBeenCalledWith('later');
    expect(cart.setTableLabel).toHaveBeenCalledWith('T2');
    expect(db.putParked).toHaveBeenCalledTimes(2);
    expect(db.putParked).toHaveBeenLastCalledWith(
      expect.objectContaining({ mirrored: true, server_order_id: 'srv-1' }),
    );

    api.parkOrder.mockReturnValueOnce(failed(500));
    await facade.park('', '');
    expect(db.putParked).toHaveBeenCalledTimes(3);

    cart.isEmpty.mockReturnValue(true);
    await facade.park('', '');
    expect(db.putParked).toHaveBeenCalledTimes(3);
  });

  it('resumes and discards parked carts', async () => {
    await enter();
    const parked = {
      client_offline_uuid: 'uuid-2',
      cart: {},
      mirrored: true,
      server_order_id: 'srv-2',
    } as never;

    await facade.resume(parked);
    expect(cart.restore).toHaveBeenLastCalledWith({});
    expect(db.deleteParked).toHaveBeenCalledWith('uuid-2');
    expect(db.saveDraft).toHaveBeenCalled();

    cart.isEmpty.mockReturnValue(true);
    await facade.persistDraft();
    expect(db.clearDraft).toHaveBeenCalledWith('term-1');

    await facade.discardParked(parked);
    expect(api.discardOrder).toHaveBeenCalledWith('srv-2');
    api.discardOrder.mockReturnValueOnce(failed(404));
    await expect(facade.discardParked(parked)).resolves.toBeUndefined();
  });

  it('creates a customer online, or with a local id while offline', async () => {
    const form = {
      isCompany: true,
      company_name: 'Rossi Srl',
      first_name: 'ignored',
      country: 'IT',
    } as never;

    expect((await facade.createCustomer(form)).id).toBe('cust-9');
    expect(api.quickCustomer).toHaveBeenCalledWith(
      expect.objectContaining({ company_name: 'Rossi Srl', first_name: null, last_name: null }),
    );

    api.quickCustomer.mockReturnValueOnce(failed(422, 'Invalid VAT'));
    await expect(facade.createCustomer(form)).rejects.toThrow('Invalid VAT');

    online.set(false);
    const local = await facade.createCustomer({
      isCompany: false,
      first_name: 'Ada',
      last_name: 'Bianchi',
      country: 'CH',
    } as never);
    expect(local.pending).toBe(true);
    expect(local.display_name).toBe('Ada Bianchi');
    expect(local.new_customer?.client_uuid).toBe(local.id);
  });

  it('completes a sale on the server', async () => {
    await enter();

    const result = await facade.checkout(entries, summary);

    expect(result.queued).toBe(false);
    expect(result.orderNumber).toBe('R-1');
    expect(result.invoiceNumber).toBe('INV-1');
    expect(result.localRef).toBe('ABCDEF12');
    expect(result.unverifiedGiftCards).toBe(false);
    expect(cart.clear).toHaveBeenCalled();
    expect(sync.enqueueOrder).not.toHaveBeenCalled();
  });

  it('queues a sale the server cannot take, but not one it refuses', async () => {
    await enter();

    api.completeOrder.mockReturnValueOnce(failed(503));
    const queued = await facade.checkout(entries, summary);
    expect(queued.queued).toBe(true);
    expect(queued.invoiceNumber).toBeNull();
    expect(sync.enqueueOrder).toHaveBeenCalledTimes(1);

    api.completeOrder.mockReturnValueOnce(failed(422, 'Out of stock'));
    await expect(facade.checkout(entries, summary)).rejects.toThrow('Out of stock');
    expect(sync.enqueueOrder).toHaveBeenCalledTimes(1);
  });

  it('closes the shift once nothing waits to be synchronized', async () => {
    await enter();

    sync.pendingCount.mockReturnValueOnce(2);
    await expect(facade.beginClosing()).rejects.toThrow('sync_pending');

    await facade.beginClosing();
    expect(facade.session()?.status).toBe('closing_control');

    await facade.closeSession({} as never);
    expect(facade.closeResult()).not.toBeNull();
    expect(db.clearSession).toHaveBeenCalledWith('term-1');

    facade.finishClosing();
    expect(facade.closeResult()).toBeNull();
    expect(facade.session()).toBeNull();
  });

  it('looks up gift cards and loyalty points', async () => {
    await facade.lookupGiftCard('GC');
    await facade.lookupLoyalty('cust-1');

    expect(api.lookupGiftCard).toHaveBeenCalledWith('GC');
    expect(api.lookupLoyalty).toHaveBeenCalledWith('cust-1');
  });
});

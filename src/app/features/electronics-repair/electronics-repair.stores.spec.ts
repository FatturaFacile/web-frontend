import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElectronicsRepairApiService } from '@core';
import {
  RepairBoardStore,
  RepairIntakeStore,
  RepairLookupStore,
  RepairNetworkStore,
  RepairPartsStore,
  RepairPublicStore,
} from './electronics-repair.stores';
import {
  board,
  buyback,
  claim,
  dealer,
  labels,
  loaner,
  lookup,
  order,
  publicQuote,
  publicTicket,
  reference,
  stats,
  ticket,
  unclaimed,
  variant,
  wrap,
} from './electronics-repair.testing';

const problem = (code: string, context: Record<string, string | number> = {}, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, context } }));

describe('electronics repair stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getReference: vi.fn(() => of(wrap(reference()))),
      listLoaners: vi.fn(() => of(wrap([loaner('l-1'), loaner('l-2', { available: false })]))),
      listDealers: vi.fn(() => of(wrap([dealer('d-1')]))),
      lookup: vi.fn(() => of(wrap(lookup()))),
      createTicket: vi.fn(() => of(wrap({ ticket: ticket('1'), labels: labels() }))),
      getBoard: vi.fn(() => of(wrap(board({ in_progress: [ticket('1')] })))),
      getStats: vi.fn(() => of(wrap(stats()))),
      getTicket: vi.fn(() => of(wrap(ticket('1', { parts: [] })))),
      getWipeLogs: vi.fn(() => of(wrap([]))),
      moveTicket: vi.fn(() => of(wrap(ticket('1')))),
      sendQuote: vi.fn(() => of(wrap({}))),
      fitPart: vi.fn(() => of(wrap({}))),
      flagDefective: vi.fn(() => of(wrap(claim('1')))),
      assignLoaner: vi.fn(() => of(wrap(ticket('1')))),
      returnLoaner: vi.fn(() => of(wrap(ticket('1')))),
      completeTicket: vi.fn(() => of(wrap({ ticket: ticket('1', { status: 'ready_for_pickup' }), notified: true, failed_points: [] }))),
      deliverTicket: vi.fn(() => of(wrap({ ticket: ticket('1', { status: 'delivered', credentials_held: false }), wipe: null }))),
      revealCredentials: vi.fn(() => of(wrap({ passcode: '1234', pattern: [0, 1, 2, 5] }))),
      listVariants: vi.fn(() => of(wrap([variant('v-1')]))),
      listClaims: vi.fn(() => of(wrap([claim('1')]))),
      saveVariant: vi.fn(() => of(wrap(variant('v-1')))),
      adjustStock: vi.fn(() => of(wrap(variant('v-1')))),
      updateClaim: vi.fn(() => of(wrap(claim('1', { status: 'SHIPPED' })))),
      listDealerOrders: vi.fn(() => of(wrap([order('1')]))),
      listUnclaimed: vi.fn(() => of(wrap([unclaimed('1')]))),
      listBuybacks: vi.fn(() => of(wrap([buyback('1')]))),
      getBilling: vi.fn(() => of(wrap({ month: '2028-02', dealers: [] }))),
      saveDealer: vi.fn(() => of(wrap(dealer('d-1')))),
      deleteDealer: vi.fn(() => of(wrap(null))),
      submitDealerOrder: vi.fn(() => of(wrap(order('1')))),
      setDealerOrderStatus: vi.fn(() => of(wrap(order('1', { status: 'COMPLETED' })))),
      closeBilling: vi.fn(() => of(wrap({ closed: 2 }))),
      saveLoaner: vi.fn(() => of(wrap(loaner('l-3')))),
      deleteLoaner: vi.fn(() => of(wrap(null))),
      runReminders: vi.fn(() => of(wrap({ sent: 1, failed: 0 }))),
      recordBuyback: vi.fn(() => of(wrap(buyback('2')))),
      getPublicTicket: vi.fn(() => of(wrap(publicTicket()))),
      getPublicQuote: vi.fn(() => of(wrap(publicQuote()))),
      answerPublicQuote: vi.fn(() => of(wrap(publicQuote({ status: 'approved' })))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronicsRepairApiService, useValue: api },
        RepairIntakeStore,
        RepairBoardStore,
        RepairPartsStore,
        RepairNetworkStore,
        RepairPublicStore,
      ],
    });
  });

  it('loads the reference lists, the loaners and the partner shops once', async () => {
    const store = TestBed.inject(RepairLookupStore);

    await store.load();
    await store.load();

    expect(api['getReference']).toHaveBeenCalledTimes(1);
    expect(store.loaded()).toBe(true);
    expect(store.loaners()).toHaveLength(2);
    expect(store.dealers()).toHaveLength(1);

    await store.load(true);
    expect(api['getReference']).toHaveBeenCalledTimes(2);
  });

  it('keeps the lookup empty when the API is unreachable', async () => {
    api['getReference'].mockReturnValueOnce(throwError(() => new Error('offline')));
    const store = TestBed.inject(RepairLookupStore);

    await store.load();

    expect(store.loaded()).toBe(false);
    expect(store.reference()).toBeNull();
  });

  describe('intake', () => {
    it('looks up an IMEI and keeps the tiers', async () => {
      const store = TestBed.inject(RepairIntakeStore);

      await store.lookupImei('490154203237518');

      expect(api['lookup']).toHaveBeenCalledWith('490154203237518');
      expect(store.lookup()?.tiers).toHaveLength(3);
      expect(store.looking()).toBe(false);
    });

    it('submits the intake and keeps the labels, or reports the refusal', async () => {
      const store = TestBed.inject(RepairIntakeStore);
      const payload = { customer_name: 'Marta', imei_or_serial: '490154203237518', signature_image: 'data:image/png;base64,AA' };

      const outcome = await store.submit(payload);

      expect(outcome.ok).toBe(true);
      expect(store.result()?.labels.receipt.qr_url).toContain('/repair/track/');

      store.reset();
      api['createTicket'].mockReturnValueOnce(problem('invalid_imei'));
      const refused = await store.submit(payload);

      expect(refused.errorKey).toBe('erepair.error.invalid_imei');
      expect(store.error()).toBe('erepair.error.invalid_imei');
      expect(store.result()).toBeNull();
    });
  });

  describe('board', () => {
    const create = () => TestBed.inject(RepairBoardStore);

    it('loads the columns and the figures', async () => {
      const store = create();

      await store.load();

      expect(store.columns().in_progress).toHaveLength(1);
      expect(store.columns().intake).toEqual([]);
      expect(store.stats()?.open_rma).toBe(3);
    });

    it('opens a ticket with its wipe log and closes it', async () => {
      const store = create();

      await store.open('1');
      expect(store.detail()?.id).toBe('1');
      expect(api['getWipeLogs']).toHaveBeenCalledWith('1');

      store.close();
      expect(store.detail()).toBeNull();
    });

    it('moves a ticket and reloads the board, and reports a refused move', async () => {
      const store = create();

      expect((await store.move('1', 'waiting_parts')).ok).toBe(true);
      expect(api['moveTicket']).toHaveBeenCalledWith('1', 'waiting_parts');
      expect(api['getBoard']).toHaveBeenCalledTimes(1);

      api['moveTicket'].mockReturnValueOnce(problem('status_change_refused', { from: 'delivered', to: 'intake' }));
      const refused = await store.move('1', 'intake');
      expect(refused.errorKey).toBe('erepair.error.status_change_refused');
      expect(refused.params).toEqual({ from: 'delivered', to: 'intake' });
    });

    it('fits a scanned part and flags a defective one, refreshing the open ticket', async () => {
      const store = create();

      await store.fitPart('1', { barcode: '8001234567890', quantity: 1 });
      await store.flagDefective('1', 'p-1', 'dead pixels');

      expect(api['fitPart']).toHaveBeenCalledWith('1', { barcode: '8001234567890', quantity: 1 });
      expect(api['flagDefective']).toHaveBeenCalledWith('p-1', 'dead pixels');
      expect(api['getTicket']).toHaveBeenCalledTimes(2);
    });

    it('completes the repair and tells whether the customer was notified', async () => {
      const store = create();

      const outcome = await store.complete('1', { results: {} , override_reason: 'manager' });

      expect(outcome.ok).toBe(true);
      expect(outcome.result?.notified).toBe(true);
      expect(outcome.result?.ticket.status).toBe('ready_for_pickup');
    });

    it('refuses to complete with a missing checklist', async () => {
      api['completeTicket'].mockReturnValueOnce(problem('checklist_incomplete', { missing: 4 }));
      const store = create();

      const outcome = await store.complete('1', { results: {} });

      expect(outcome.ok).toBe(false);
      expect(outcome.result).toBeNull();
      expect(outcome.params).toEqual({ missing: '4' });
    });

    it('delivers the device and shows the ticket without credentials', async () => {
      const store = create();

      const outcome = await store.deliver('1');

      expect(outcome.result?.ticket.status).toBe('delivered');
      expect(store.detail()?.credentials_held).toBe(false);
    });

    it('reveals the credentials and refreshes the audit trail', async () => {
      const store = create();

      const outcome = await store.reveal('1');

      expect(outcome.credentials).toEqual({ passcode: '1234', pattern: [0, 1, 2, 5] });
      expect(api['getWipeLogs']).toHaveBeenCalledWith('1');
    });

    it('lends and takes back a loaner', async () => {
      const store = create();

      await store.assignLoaner('1', 'l-1');
      await store.returnLoaner('1');

      expect(api['assignLoaner']).toHaveBeenCalledWith('1', 'l-1');
      expect(api['returnLoaner']).toHaveBeenCalledWith('1');
    });
  });

  describe('parts', () => {
    const create = () => TestBed.inject(RepairPartsStore);

    it('loads the variants and the claims and reloads after a change', async () => {
      const store = create();

      await store.load({ quality_tier: 'SoftOLED' });
      expect(api['listVariants']).toHaveBeenCalledWith({ per_page: 100, quality_tier: 'SoftOLED' });
      expect(store.claims()).toHaveLength(1);

      await store.saveVariant({ sku: 'X', part_name: 'Y', device_model: 'Z', quality_tier: 'SoftOLED', retail_price: 1, b2b_price: 1 });
      await store.adjustStock('v-1', 5);
      await store.updateClaim('1', { status: 'SHIPPED' });

      expect(api['listVariants']).toHaveBeenCalledTimes(4);
    });
  });

  describe('network', () => {
    const create = () => TestBed.inject(RepairNetworkStore);

    it('loads partner shops, orders, loaners, unclaimed devices and buybacks', async () => {
      const store = create();

      await store.load();

      expect(store.dealers()).toHaveLength(1);
      expect(store.orders()).toHaveLength(1);
      expect(store.loaners()).toHaveLength(2);
      expect(store.unclaimed()[0].days_waiting).toBe(35);
      expect(store.buybacks()).toHaveLength(1);
    });

    it('changes the billing month and closes a dealer month', async () => {
      const store = create();

      await store.setBillingMonth('2028-03');
      expect(api['getBilling']).toHaveBeenCalledWith('2028-03');

      await store.closeBilling('d-1');
      expect(api['closeBilling']).toHaveBeenCalledWith('d-1', '2028-03');
    });

    it('writes through the API and reloads', async () => {
      const store = create();

      await store.saveDealer({ name: 'Shop' });
      await store.submitOrder('d-1', { service_type: 'CPU_REBALLING', device_label: 'board' });
      await store.setOrderStatus('1', 'COMPLETED');
      await store.saveLoaner({ label: 'L', imei_or_serial: 'S' });
      await store.runReminders();
      await store.recordBuyback({ seller_name: 'A', imei_or_serial: '1', purchase_price: 10 });
      await store.abandon('1');

      expect(api['moveTicket']).toHaveBeenCalledWith('1', 'abandoned');
      expect(api['listDealers']).toHaveBeenCalledTimes(7);
    });

    it('reports a refused dealer deletion', async () => {
      api['deleteDealer'].mockReturnValueOnce(problem('dealer_has_open_orders'));
      const store = create();

      const outcome = await store.deleteDealer('d-1');

      expect(outcome.errorKey).toBe('erepair.error.dealer_has_open_orders');
    });
  });

  describe('public pages', () => {
    const create = () => TestBed.inject(RepairPublicStore);

    it('loads the ticket and the quote of the link', async () => {
      const store = create();

      await store.load('track-1', 'quote-token');

      expect(api['getPublicQuote']).toHaveBeenCalledWith('quote-token');
      expect(store.quote()?.status).toBe('pending');
      expect(store.ticket()?.status).toBe('in_progress');
    });

    it('does not ask for a quote without a token and reports an unknown link', async () => {
      const store = create();
      await store.load('track-1', null);
      expect(api['getPublicQuote']).not.toHaveBeenCalled();
      expect(store.quote()).toBeNull();

      api['getPublicTicket'].mockReturnValueOnce(problem('ticket_not_found', {}, 404));
      await store.load('bad', null);
      expect(store.error()).toBe('erepair.error.ticket_not_found');
    });

    it('answers the quote with one click', async () => {
      const store = create();

      const outcome = await store.answer('quote-token', true);

      expect(api['answerPublicQuote']).toHaveBeenCalledWith('quote-token', true);
      expect(outcome.ok).toBe(true);
      expect(store.quote()?.status).toBe('approved');
    });

    it('reports an expired link', async () => {
      api['answerPublicQuote'].mockReturnValueOnce(problem('quote_expired', {}, 410));
      const store = create();

      const outcome = await store.answer('quote-token', false);

      expect(outcome.errorKey).toBe('erepair.error.quote_expired');
    });
  });
});

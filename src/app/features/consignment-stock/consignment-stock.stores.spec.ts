import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  ConsignmentStockAgreement,
  ConsignmentConsumptionResult,
  ConsignmentDashboard,
  ConsignmentEnvelope,
  ConsignmentLot,
  ConsignmentReplenishmentSuggestion,
  ConsignmentStockApiService,
} from '@core';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConsignmentAgreementsStore,
  ConsignmentConsumptionStore,
  ConsignmentDashboardStore,
  ConsignmentLotsStore,
  ConsignmentRegisterStore,
  ConsignmentReplenishmentStore,
  ConsignmentValuationStore,
} from './consignment-stock.stores';

const envelope = <T>(data: T): Observable<ConsignmentEnvelope<T>> =>
  of({ success: true, message: 'ok', data });

const lot = (id: string, overrides: Partial<ConsignmentLot> = {}): ConsignmentLot => ({
  id,
  agreement_id: 'a1',
  partner_name: 'Rossi Srl',
  direction: 'outbound_at_customer',
  source_delivery_note_ddt_id: `d-${id}`,
  ddt_number: `DDT-${id}`,
  ddt_date: '2026-01-10',
  delivery_date: '2026-01-10',
  statutory_1year_deadline_date: '2027-01-10',
  days_remaining: 40,
  traffic_light: 'green',
  product_id: 'p1',
  product_name: 'Widget',
  sku: 'W-1',
  batch_or_serial_number: null,
  initial_delivered_qty: 10,
  consumed_invoiced_qty: 0,
  returned_to_main_stock_qty: 0,
  remaining_open_qty_at_partner: 10,
  agreed_unit_price_at_delivery: 5,
  currency: 'EUR',
  tax_rate: 22,
  status: 'open',
  ...overrides,
});

const result = (
  overrides: Partial<ConsignmentConsumptionResult> = {},
): ConsignmentConsumptionResult => ({
  declaration_id: null,
  declaration_type: 'shelf_difference_inventory',
  lines: [],
  total_net: 0,
  total_gross: 0,
  generated_document_type: null,
  generated_document_id: null,
  replenishment_alerts: [],
  ...overrides,
});

describe('consignment stock stores', () => {
  const api = {
    getDashboard: vi.fn(),
    listAgreements: vi.fn(),
    saveAgreement: vi.fn(),
    deleteAgreement: vi.fn(),
    dispatch: vi.fn(),
    registerReturn: vi.fn(),
    replenish: vi.fn(),
    listReplenishmentSuggestions: vi.fn(),
    listLots: vi.fn(),
    forceInvoice: vi.fn(),
    previewConsumption: vi.fn(),
    declareConsumption: vi.fn(),
    listRegister: vi.fn(),
    exportRegister: vi.fn(),
    getValuation: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ConsignmentStockApiService, useValue: api },
        ConsignmentDashboardStore,
        ConsignmentLotsStore,
        ConsignmentAgreementsStore,
        ConsignmentConsumptionStore,
        ConsignmentRegisterStore,
        ConsignmentValuationStore,
        ConsignmentReplenishmentStore,
      ],
    });
  });

  describe('ConsignmentDashboardStore', () => {
    it('splits the agreements into stock at third parties and supplier stock at our premises', async () => {
      const dashboard = {
        currency: 'EUR',
        by_agreement: [
          {
            agreement_id: 'a1',
            partner_name: 'A',
            direction: 'outbound_at_customer',
            value: 10,
            open_qty: 1,
            nearest_deadline_date: null,
          },
          {
            agreement_id: 'a2',
            partner_name: 'B',
            direction: 'inbound_from_supplier',
            value: 20,
            open_qty: 2,
            nearest_deadline_date: null,
          },
        ],
      } as ConsignmentDashboard;
      api['getDashboard'].mockReturnValue(envelope(dashboard));
      const store = TestBed.inject(ConsignmentDashboardStore);

      await store.load();

      expect(store.outbound().map((row) => row.agreement_id)).toEqual(['a1']);
      expect(store.inbound().map((row) => row.agreement_id)).toEqual(['a2']);
    });

    it('keeps the refusal of the API when the load fails', async () => {
      api['getDashboard'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 403, error: { detail: 'Forbidden' } })),
      );
      const store = TestBed.inject(ConsignmentDashboardStore);

      await store.load();

      expect(store.error()?.detail).toBe('Forbidden');
      expect(store.loading()).toBe(false);
    });
  });

  describe('ConsignmentLotsStore', () => {
    it('loads a page of lots with the filters and counts the traffic lights', async () => {
      api['listLots'].mockReturnValue(
        envelope([
          lot('a', { traffic_light: 'red' }),
          lot('b', { traffic_light: 'amber' }),
          lot('c'),
        ]),
      );
      const store = TestBed.inject(ConsignmentLotsStore);

      await store.load({ direction: 'outbound_at_customer' });

      expect(api['listLots']).toHaveBeenCalledWith({
        per_page: 25,
        direction: 'outbound_at_customer',
      });
      expect(store.redCount()).toBe(1);
      expect(store.amberCount()).toBe(1);
    });

    it('replaces the lot with the invoiced one after the forced invoice', async () => {
      api['listLots'].mockReturnValue(envelope([lot('a', { traffic_light: 'red' })]));
      const store = TestBed.inject(ConsignmentLotsStore);
      await store.load({});
      api['forceInvoice'].mockReturnValue(
        envelope({
          generated_document_type: 'sales_invoice',
          generated_document_id: 'inv1',
          lot: lot('a', { status: 'expired_invoiced', remaining_open_qty_at_partner: 0 }),
        }),
      );

      const outcome = await store.forceInvoice('a');

      expect(outcome.ok).toBe(true);
      expect(outcome.value?.generated_document_id).toBe('inv1');
      expect(store.items()[0].status).toBe('expired_invoiced');
    });

    it('returns the refusal of a failed forced invoice without touching the lots', async () => {
      api['listLots'].mockReturnValue(envelope([lot('a')]));
      const store = TestBed.inject(ConsignmentLotsStore);
      await store.load({});
      api['forceInvoice'].mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { message: 'Nothing open' } }),
        ),
      );

      const outcome = await store.forceInvoice('a');

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('Nothing open');
      expect(store.items()[0].status).toBe('open');
    });

    it('applies the lots updated by a return', async () => {
      api['listLots'].mockReturnValue(envelope([lot('a')]));
      const store = TestBed.inject(ConsignmentLotsStore);
      await store.load({});
      api['registerReturn'].mockReturnValue(
        envelope({
          delivery_note_id: 'dn1',
          ddt_number: 'DDT-R1',
          lots: [
            lot('a', {
              returned_to_main_stock_qty: 10,
              remaining_open_qty_at_partner: 0,
              status: 'closed',
            }),
          ],
        }),
      );

      const outcome = await store.registerReturn('a1', {
        destination_warehouse_id: 'w1',
        lines: [{ lot_position_id: 'a', product_id: 'p1', quantity: 10 }],
      });

      expect(outcome.value?.ddt_number).toBe('DDT-R1');
      expect(store.items()[0].status).toBe('closed');
    });
  });

  describe('ConsignmentAgreementsStore', () => {
    const agreement = (
      id: string,
      status: ConsignmentStockAgreement['status'] = 'active',
    ): ConsignmentStockAgreement => ({
      id,
      partner_id: 'c1',
      partner_name: 'Rossi Srl',
      direction: 'outbound_at_customer',
      agreement_type: 'consignment_call_off_stock',
      fiscal_jurisdiction: 'IT_EU',
      virtual_logical_warehouse_id: null,
      virtual_warehouse_name: null,
      statutory_max_days_limit: 365,
      auto_invoice_on_expiry: true,
      min_stock_threshold: null,
      max_stock_threshold: null,
      status,
      open_qty: 0,
      open_value: 0,
      created_at: '2026-01-01',
    });

    it('adds a new agreement on top and replaces an updated one', async () => {
      api['listAgreements'].mockReturnValue(envelope([agreement('a1'), agreement('a2')]));
      const store = TestBed.inject(ConsignmentAgreementsStore);
      await store.load({});

      api['saveAgreement'].mockReturnValueOnce(envelope(agreement('a3')));
      await store.save({ partner_id: 'c1' }, null);
      api['saveAgreement'].mockReturnValueOnce(envelope(agreement('a1', 'suspended')));
      await store.save({ status: 'suspended' }, 'a1');

      expect(store.items().map((row) => row.id)).toEqual(['a3', 'a1', 'a2']);
      expect(store.active().map((row) => row.id)).toEqual(['a3', 'a2']);
    });

    it('removes a deleted agreement and returns the dispatch document', async () => {
      api['listAgreements'].mockReturnValue(envelope([agreement('a1')]));
      const store = TestBed.inject(ConsignmentAgreementsStore);
      await store.load({});
      api['deleteAgreement'].mockReturnValue(envelope(null));
      api['dispatch'].mockReturnValue(
        envelope({ delivery_note_id: 'dn1', ddt_number: 'DDT-1', lots: [] }),
      );

      const dispatched = await store.dispatch('a1', {
        origin_warehouse_id: 'w1',
        lines: [{ product_id: 'p1', quantity: 2 }],
      });
      await store.remove('a1');

      expect(dispatched.value?.delivery_note_id).toBe('dn1');
      expect(store.items()).toEqual([]);
    });
  });

  describe('ConsignmentConsumptionStore', () => {
    const opened = async (): Promise<InstanceType<typeof ConsignmentConsumptionStore>> => {
      api['listLots'].mockReturnValue(
        envelope([
          lot('a', { remaining_open_qty_at_partner: 4, ddt_date: '2026-01-10' }),
          lot('b', {
            remaining_open_qty_at_partner: 6,
            ddt_date: '2026-03-01',
            agreed_unit_price_at_delivery: 6,
          }),
          lot('c', { product_id: 'p2', product_name: 'Gadget', remaining_open_qty_at_partner: 2 }),
          lot('d', { status: 'closed', remaining_open_qty_at_partner: 0 }),
        ]),
      );
      const store = TestBed.inject(ConsignmentConsumptionStore);
      await store.open('a1');
      return store;
    };

    it('groups the open lots of the agreement by product', async () => {
      const store = await opened();

      expect(store.lines().map((line) => [line.product_id, line.remaining_open_qty])).toEqual([
        ['p2', 2],
        ['p1', 10],
      ]);
    });

    it('can be limited to one product of a lot row', async () => {
      api['listLots'].mockReturnValue(envelope([lot('a'), lot('c', { product_id: 'p2' })]));
      const store = TestBed.inject(ConsignmentConsumptionStore);

      await store.open('a1', 'p2');

      expect(store.lines().map((line) => line.product_id)).toEqual(['p2']);
    });

    it('computes the shelf difference and the FIFO attribution instantly', async () => {
      const store = await opened();
      store.setMode('shelf_difference');
      store.setCounted('p1', 3);

      const row = store.local().find((entry) => entry.product_id === 'p1');

      expect(row?.consumed).toBe(7);
      expect(
        row?.allocations.map((allocation) => [allocation.ddt_number, allocation.quantity]),
      ).toEqual([
        ['DDT-a', 4],
        ['DDT-b', 3],
      ]);
      expect(store.localNet()).toBe(38);
      expect(store.payloadLines()).toEqual([{ product_id: 'p1', counted_remaining_qty: 3 }]);
      expect(store.canSubmit()).toBe(true);
    });

    it('blocks a count above the books', async () => {
      const store = await opened();
      store.setMode('shelf_difference');
      store.setCounted('p1', 11);

      expect(store.hasInvalid()).toBe(true);
      expect(store.canSubmit()).toBe(false);
    });

    it('sends the consumed quantity in the direct mode', async () => {
      const store = await opened();
      store.setConsumed('p2', 1);

      expect(store.payloadLines()).toEqual([{ product_id: 'p2', consumed_qty: 1 }]);
    });

    it('previews on the server without confirming, then confirms and keeps the generated document', async () => {
      const store = await opened();
      store.setMode('shelf_difference');
      store.setPeriod('2026-11-30');
      store.setCounted('p1', 3);
      api['previewConsumption'].mockReturnValue(envelope(result({ total_net: 38 })));
      api['declareConsumption'].mockReturnValue(
        envelope(
          result({
            declaration_id: 'd1',
            generated_document_type: 'sales_invoice',
            generated_document_id: 'inv1',
          }),
        ),
      );

      await store.runPreview();
      expect(store.preview()?.total_net).toBe(38);
      expect(api['declareConsumption']).not.toHaveBeenCalled();
      expect(api['previewConsumption']).toHaveBeenCalledWith('a1', {
        mode: 'shelf_difference',
        period_date: '2026-11-30',
        notes: null,
        lines: [{ product_id: 'p1', counted_remaining_qty: 3 }],
      });

      const outcome = await store.confirm();

      expect(outcome.ok).toBe(true);
      expect(store.result()?.generated_document_id).toBe('inv1');
      expect(store.saving()).toBe(false);
    });

    it('drops a stale preview when an input changes and keeps the refusal of a failed confirmation', async () => {
      const store = await opened();
      store.setConsumed('p1', 2);
      api['previewConsumption'].mockReturnValue(envelope(result()));
      await store.runPreview();
      store.setConsumed('p1', 3);
      expect(store.preview()).toBeNull();

      api['declareConsumption'].mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 422, error: { message: 'Over the open quantity' } }),
        ),
      );
      const outcome = await store.confirm();

      expect(outcome.ok).toBe(false);
      expect(store.error()?.detail).toBe('Over the open quantity');
      expect(store.result()).toBeNull();
    });
  });

  describe('ConsignmentRegisterStore', () => {
    it('loads the register and counts the INTRASTAT rows', async () => {
      api['listRegister'].mockReturnValue(
        envelope([
          { id: 'e1', intrastat_section: 'intra_1_sexies' },
          { id: 'e2', intrastat_section: null },
        ]),
      );
      const store = TestBed.inject(ConsignmentRegisterStore);

      await store.load({ from: '2026-01-01' });

      expect(api['listRegister']).toHaveBeenCalledWith({ per_page: 25, from: '2026-01-01' });
      expect(store.intrastatCount()).toBe(1);
    });

    it('exports with the filters of the last search', async () => {
      api['listRegister'].mockReturnValue(envelope([]));
      api['exportRegister'].mockReturnValue(of(new Blob(['csv'])));
      const store = TestBed.inject(ConsignmentRegisterStore);
      await store.load({ movement_type: 'dispatch' });

      const outcome = await store.export('csv');

      expect(api['exportRegister']).toHaveBeenCalledWith({ movement_type: 'dispatch' }, 'csv');
      expect(outcome.value).toBeInstanceOf(Blob);
    });
  });

  describe('ConsignmentValuationStore', () => {
    it('separates the balance sheet value from the insurance only value', async () => {
      api['getValuation'].mockReturnValue(
        envelope({
          currency: 'EUR',
          balance_sheet: { our_stock_at_third_parties_value: 100 },
          insurance_only: { third_party_stock_at_our_premises_value: 50 },
          legal_basis_note_key: 'CONSIGNMENT.LEGAL.valuation',
          lines: [
            { treatment: 'balance_sheet', value: 100 },
            { treatment: 'insurance_only', value: 50 },
          ],
        }),
      );
      const store = TestBed.inject(ConsignmentValuationStore);

      await store.load();

      expect(store.balanceSheetLines()).toHaveLength(1);
      expect(store.insuranceLines()).toHaveLength(1);
    });
  });

  describe('ConsignmentReplenishmentStore', () => {
    const suggestion = (productId: string): ConsignmentReplenishmentSuggestion => ({
      agreement_id: 'a1',
      partner_name: 'Rossi Srl',
      direction: 'outbound_at_customer',
      product_id: productId,
      product_name: productId,
      remaining_qty: 1,
      min_stock_threshold: 5,
      max_stock_threshold: 20,
      suggested_qty: 19,
    });

    it('restocks one suggestion with its suggested quantity and removes the row', async () => {
      api['listReplenishmentSuggestions'].mockReturnValue(
        envelope([suggestion('p1'), suggestion('p2')]),
      );
      api['replenish'].mockReturnValue(
        envelope({ delivery_note_id: 'dn1', purchase_order_id: null }),
      );
      const store = TestBed.inject(ConsignmentReplenishmentStore);
      await store.load();

      const outcome = await store.replenish(suggestion('p1'), 'w1');

      expect(api['replenish']).toHaveBeenCalledWith('a1', {
        origin_warehouse_id: 'w1',
        lines: [{ product_id: 'p1', quantity: 19 }],
      });
      expect(outcome.value?.delivery_note_id).toBe('dn1');
      expect(store.items().map((row) => row.product_id)).toEqual(['p2']);
    });

    it('keeps the row when the restock is refused', async () => {
      api['listReplenishmentSuggestions'].mockReturnValue(envelope([suggestion('p1')]));
      api['replenish'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'No stock' } })),
      );
      const store = TestBed.inject(ConsignmentReplenishmentStore);
      await store.load();

      const outcome = await store.replenish(suggestion('p1'), null);

      expect(outcome.ok).toBe(false);
      expect(store.items()).toHaveLength(1);
    });
  });
});

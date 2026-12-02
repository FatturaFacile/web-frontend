import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PackagingComplianceApiService, PkgEnvelope } from '@core';
import {
  ContainersStore,
  DeclarationsStore,
  ESTIMATE_DEBOUNCE_MS,
  ledgerFiltersOf,
  PackagingDdtStore,
  PackagingInvoiceStore,
  PackagingOptionsStore,
  PackagingProfileStore,
  PackagingSpecStore,
  ReturnablesStore,
  DEFAULT_RETURNABLES_FILTERS,
  TariffsStore,
} from './packaging.stores';
import { tariffFormOf, containerFormOf } from './packaging.util';
import {
  balance,
  container,
  declaration,
  entry,
  OPTIONS,
  paged,
  spec,
  tariff,
  wrapped,
} from './packaging.testing';

const refusal = (detail: string): Observable<never> =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'PKG_ERR', detail } }));

describe('packaging stores', () => {
  const api = {
    getOptions: vi.fn(),
    getSpec: vi.fn(),
    saveSpec: vi.fn(),
    estimate: vi.fn(),
    getProfile: vi.fn(),
    saveProfile: vi.fn(),
    listTariffs: vi.fn(),
    saveTariff: vi.fn(),
    deleteTariff: vi.fn(),
    listContainers: vi.fn(),
    saveContainer: vi.fn(),
    deleteContainer: vi.fn(),
    listBalances: vi.fn(),
    getStatement: vi.fn(),
    recordMovement: vi.fn(),
    reconcile: vi.fn(),
    getDdtPackaging: vi.fn(),
    getDdtSuggestions: vi.fn(),
    getInvoicePackaging: vi.fn(),
    recalculateInvoice: vi.fn(),
    listDeclarations: vi.fn(),
    previewDeclaration: vi.fn(),
    createDeclaration: vi.fn(),
    finalizeDeclaration: vi.fn(),
    exportDeclaration: vi.fn(),
  };

  const estimateAnswer = {
    country: 'IT',
    currency: 'EUR',
    date: '2026-12-01',
    levels: [{ level: 'PRIMARY', material: 'PAPER', packages: 2, weight_kg: 0.5 }],
    contributions: [],
    total_net: 1,
    total_gross: 1,
    total_exempt: 0,
    display_mode: 'ITEMIZED',
    notices: [],
    warnings: [],
  };

  beforeEach(() => {
    vi.resetAllMocks();
    api['getOptions'].mockReturnValue(wrapped(OPTIONS));
    TestBed.configureTestingModule({
      providers: [
        { provide: PackagingComplianceApiService, useValue: api },
        ContainersStore,
        DeclarationsStore,
        PackagingDdtStore,
        PackagingInvoiceStore,
        PackagingProfileStore,
        PackagingSpecStore,
        ReturnablesStore,
        TariffsStore,
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('PackagingOptionsStore', () => {
    it('loads the options once and exposes country, currency and the active containers', async () => {
      const store = TestBed.inject(PackagingOptionsStore);
      await store.load();
      await store.load();

      expect(api['getOptions']).toHaveBeenCalledTimes(1);
      expect(store.country()).toBe('IT');
      expect(store.currency()).toBe('EUR');
      expect(store.activeContainers().map((item) => item.id)).toEqual(['c1']);
      expect(store.options()?.levels).toEqual(['PRIMARY', 'SECONDARY', 'TERTIARY']);
    });

    it('keeps the refusal when the options cannot be loaded', async () => {
      api['getOptions'].mockReturnValue(refusal('no access'));
      const store = TestBed.inject(PackagingOptionsStore);
      await store.load();

      expect(store.options()).toBeNull();
      expect(store.error()?.detail).toBe('no access');
    });

    it('replaces the containers of the options after a container write', async () => {
      const store = TestBed.inject(PackagingOptionsStore);
      await store.load();
      store.syncContainers([container('c9')]);

      expect(store.activeContainers().map((item) => item.id)).toEqual(['c9']);
    });
  });

  describe('PackagingSpecStore', () => {
    const loaded = async () => {
      api['getSpec'].mockReturnValue(
        wrapped({
          product_id: 'p1',
          levels: [spec('PRIMARY', { units_per_package: 6, packaging_unit_weight_kg: 0.25 })],
        }),
      );
      api['estimate'].mockReturnValue(wrapped(estimateAnswer));
      const store = TestBed.inject(PackagingSpecStore);
      await store.load('p1');
      return store;
    };

    it('loads one row per level of the API and the first estimate', async () => {
      const store = await loaded();

      expect(store.rows().map((row) => row.level)).toEqual(['PRIMARY', 'SECONDARY', 'TERTIARY']);
      expect(store.activeRows()).toHaveLength(1);
      expect(store.estimate()?.total_gross).toBe(1);
      expect(store.dirty()).toBe(false);
    });

    it('sends the unsaved levels with the estimate', async () => {
      const store = await loaded();
      store.patchRow('SECONDARY', {
        material: 'STEEL',
        units_per_package: 24,
        packaging_unit_weight_kg: 1,
      });
      await store.runEstimate();

      const payload = api['estimate'].mock.calls.at(-1)?.[0];
      expect(payload.product_id).toBe('p1');
      expect(payload.quantity).toBe(1);
      expect(payload.levels.map((level: { level: string }) => level.level)).toEqual([
        'PRIMARY',
        'SECONDARY',
      ]);
    });

    it('previews the weight locally while the estimate of the API is on its way', async () => {
      const store = await loaded();
      store.setQuantity(13);

      expect(store.preview().levels[0]).toMatchObject({ packages: 3, weight_kg: 0.75 });
      expect(store.preview().total_weight_kg).toBe(0.75);
    });

    it('debounces the live estimate while the user types', async () => {
      const store = await loaded();
      api['estimate'].mockClear();
      vi.useFakeTimers();

      store.setQuantity(2);
      store.setQuantity(3);
      store.setQuantity(4);
      expect(api['estimate']).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(ESTIMATE_DEBOUNCE_MS + 10);
      expect(api['estimate']).toHaveBeenCalledTimes(1);
      expect(api['estimate'].mock.calls[0][0].quantity).toBe(4);
    });

    it('keeps the estimate failure apart from the load error', async () => {
      const store = await loaded();
      api['estimate'].mockReturnValue(refusal('boom'));
      await store.runEstimate();

      expect(store.estimateError()?.detail).toBe('boom');
      expect(store.error()).toBeNull();
      expect(store.estimating()).toBe(false);
    });

    it('saves only the rows with a material and clears the dirty flag', async () => {
      const store = await loaded();
      store.patchRow('PRIMARY', { packaging_unit_weight_kg: 0.3 });
      expect(store.dirty()).toBe(true);
      api['saveSpec'].mockReturnValue(
        wrapped({ product_id: 'p1', levels: [spec('PRIMARY', { packaging_unit_weight_kg: 0.3 })] }),
      );

      const outcome = await store.save();

      expect(outcome.ok).toBe(true);
      expect(api['saveSpec']).toHaveBeenCalledWith('p1', [
        expect.objectContaining({ level: 'PRIMARY', packaging_unit_weight_kg: 0.3 }),
      ]);
      expect(store.dirty()).toBe(false);
      expect(store.saving()).toBe(false);
    });

    it('reports a refused save and keeps the edits', async () => {
      const store = await loaded();
      store.patchRow('PRIMARY', { packaging_unit_weight_kg: 0.3 });
      api['saveSpec'].mockReturnValue(refusal('invalid weight'));

      const outcome = await store.save();

      expect(outcome.ok).toBe(false);
      expect(outcome.problem?.detail).toBe('invalid weight');
      expect(store.dirty()).toBe(true);
      expect(store.rows()[0].packaging_unit_weight_kg).toBe(0.3);
    });
  });

  describe('PackagingProfileStore', () => {
    it('loads the profile, edits the form and saves the exporter data', async () => {
      api['getProfile'].mockReturnValue(
        wrapped({
          conai_status: 'STANDARD_USER',
          exemption_plafond_percentage: null,
          exemption_protocol_reference: null,
          exemption_valid_until: null,
          display_mode: 'ITEMIZED',
        }),
      );
      const store = TestBed.inject(PackagingProfileStore);
      await store.load('c1');
      expect(store.form().conai_status).toBe('STANDARD_USER');

      store.patchForm({ conai_status: 'HABITUAL_EXPORTER_6_5', exemption_plafond_percentage: 80 });
      api['saveProfile'].mockReturnValue(
        wrapped({
          conai_status: 'HABITUAL_EXPORTER_6_5',
          exemption_plafond_percentage: 80,
          exemption_protocol_reference: null,
          exemption_valid_until: null,
          display_mode: 'ITEMIZED',
        }),
      );
      const outcome = await store.save();

      expect(outcome.ok).toBe(true);
      expect(api['saveProfile']).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({
          conai_status: 'HABITUAL_EXPORTER_6_5',
          exemption_plafond_percentage: 80,
        }),
      );
    });
  });

  describe('PackagingDdtStore', () => {
    const panel = (returnables = [entry('e1')]) => ({
      document_id: 'ddt1',
      document_type: 'delivery_note',
      country: 'IT',
      contributions: [],
      display_mode: 'ITEMIZED',
      notices: [],
      returnables,
    });

    it('loads the panel and the suggestions of the packaging specs', async () => {
      api['getDdtPackaging'].mockReturnValue(wrapped(panel()));
      api['getDdtSuggestions'].mockReturnValue(
        wrapped({
          containers: [
            { container_type_id: 'c1', code: 'EPAL', name: 'Pallet', suggested_quantity: 4 },
          ],
        }),
      );
      const store = TestBed.inject(PackagingDdtStore);
      await store.load('ddt1');
      const outcome = await store.loadSuggestions();

      expect(outcome.ok).toBe(true);
      expect(store.panel()?.returnables).toHaveLength(1);
      expect(store.suggestions()[0].suggested_quantity).toBe(4);
    });

    it('records a movement of the delivery note and reloads the panel', async () => {
      api['getDdtPackaging']
        .mockReturnValueOnce(wrapped(panel([])))
        .mockReturnValueOnce(wrapped(panel([entry('e1'), entry('e2')])));
      api['recordMovement'].mockReturnValue(wrapped(entry('e2')));
      const store = TestBed.inject(PackagingDdtStore);
      await store.load('ddt1');

      const outcome = await store.recordMovement({
        partner_id: 'p1',
        partner_role: 'CUSTOMER',
        container_type_id: 'c1',
        movement_type: 'DELIVERY_OUT',
        quantity: 2,
        document_type: 'delivery_note',
        document_id: 'ddt1',
      });

      expect(outcome.ok).toBe(true);
      expect(store.panel()?.returnables).toHaveLength(2);
      expect(store.saving()).toBe(false);
    });

    it('returns the refusal of a movement without reloading', async () => {
      api['getDdtPackaging'].mockReturnValue(wrapped(panel()));
      api['recordMovement'].mockReturnValue(refusal('over the open balance'));
      const store = TestBed.inject(PackagingDdtStore);
      await store.load('ddt1');

      const outcome = await store.recordMovement({
        partner_id: 'p1',
        partner_role: 'CUSTOMER',
        container_type_id: 'c1',
        movement_type: 'RETURN_IN',
        quantity: 99,
      });

      expect(outcome.problem?.detail).toBe('over the open balance');
      expect(api['getDdtPackaging']).toHaveBeenCalledTimes(1);
    });
  });

  describe('PackagingInvoiceStore', () => {
    const invoicePanel = (canRecalculate: boolean) => ({
      document_id: 'i1',
      document_type: 'invoice',
      status: canRecalculate ? 'draft' : 'issued',
      can_recalculate: canRecalculate,
      country: 'IT',
      contributions: [],
      deposit_lines: [],
      notices: [],
      totals: {
        contribution_net: 0,
        contribution_gross: 0,
        contribution_exempt: 0,
        deposit_total: 0,
      },
    });

    it('recalculates a draft invoice and replaces the panel', async () => {
      api['getInvoicePackaging'].mockReturnValue(wrapped(invoicePanel(true)));
      api['recalculateInvoice'].mockReturnValue(
        wrapped({
          ...invoicePanel(true),
          totals: {
            contribution_net: 5,
            contribution_gross: 5,
            contribution_exempt: 0,
            deposit_total: 0,
          },
        }),
      );
      const store = TestBed.inject(PackagingInvoiceStore);
      await store.load('i1');
      expect(store.canRecalculate()).toBe(true);
      expect(store.isEmpty()).toBe(true);

      const outcome = await store.recalculate();

      expect(outcome.ok).toBe(true);
      expect(store.panel()?.totals.contribution_net).toBe(5);
      expect(store.recalculating()).toBe(false);
    });

    it('never calls the API when the invoice cannot be recalculated', async () => {
      api['getInvoicePackaging'].mockReturnValue(wrapped(invoicePanel(false)));
      const store = TestBed.inject(PackagingInvoiceStore);
      await store.load('i1');
      await store.recalculate();

      expect(store.canRecalculate()).toBe(false);
      expect(api['recalculateInvoice']).not.toHaveBeenCalled();
    });
  });

  describe('ReturnablesStore', () => {
    const rows = [
      balance('p1', { partner_name: 'Alpha Srl', open_qty: 8, deposit_held: 100, overdue_qty: 3 }),
      balance('p2', { partner_name: 'Beta AG', open_qty: 2, deposit_held: 40, overdue_qty: 0 }),
      balance('p1', {
        partner_name: 'Alpha Srl',
        container_type_id: 'c2',
        open_qty: 5,
        deposit_held: 60,
        overdue_qty: 2,
      }),
    ];

    const loaded = async () => {
      api['listBalances'].mockReturnValue(
        of({
          success: true,
          message: 'ok',
          data: rows,
          meta: {
            current_page: 1,
            per_page: 500,
            total: 3,
            last_page: 1,
            total_deposit_held: 200,
            overdue_partners: 1,
          },
        } as PkgEnvelope<typeof rows>),
      );
      const store = TestBed.inject(ReturnablesStore);
      await store.load();
      return store;
    };

    it('loads the balances and totals them', async () => {
      const store = await loaded();

      expect(store.rows()).toHaveLength(3);
      expect(store.totals()).toEqual({
        openQty: 15,
        depositHeld: 200,
        overdueQty: 5,
        overduePartners: 1,
      });
    });

    it('searches the partner name in the browser and totals what is left', async () => {
      const store = await loaded();
      store.setFilters({ search: 'beta' });

      expect(store.rows().map((row) => row.partner_name)).toEqual(['Beta AG']);
      expect(store.totals().openQty).toBe(2);
      expect(api['listBalances']).toHaveBeenCalledTimes(1);
    });

    it('sends the role, kind, container and overdue filters to the API but not the text search', () => {
      expect(
        ledgerFiltersOf({
          ...DEFAULT_RETURNABLES_FILTERS,
          partnerRole: 'CARRIER',
          containerKind: 'KEG',
          overdueOnly: true,
          search: 'x',
        }),
      ).toEqual({
        partner_role: 'CARRIER',
        container_kind: 'KEG',
        container_type_id: undefined,
        overdue: 1,
        per_page: 500,
      });
    });

    it('opens the statement of a partner', async () => {
      const store = await loaded();
      api['getStatement'].mockReturnValue(
        wrapped({
          partner: { id: 'p1', name: 'Alpha Srl', country: 'IT' },
          balances: [],
          entries: [entry('e1')],
          totals: { deposit_held: 160, overdue_qty: 5 },
        }),
      );
      await store.openStatement('p1');

      expect(store.statementOpen()).toBe(true);
      expect(store.statement()?.entries).toHaveLength(1);
      store.closeStatement();
      expect(store.statement()).toBeNull();
    });

    it('records a movement, reloads the balances and refreshes the open statement of the partner', async () => {
      const store = await loaded();
      api['getStatement'].mockReturnValue(
        wrapped({
          partner: { id: 'p1', name: 'Alpha Srl', country: 'IT' },
          balances: [],
          entries: [],
          totals: { deposit_held: 0, overdue_qty: 0 },
        }),
      );
      await store.openStatement('p1');
      api['recordMovement'].mockReturnValue(wrapped(entry('e9')));

      const outcome = await store.recordMovement({
        partner_id: 'p1',
        partner_role: 'CUSTOMER',
        container_type_id: 'c1',
        movement_type: 'RETURN_IN',
        quantity: 1,
      });

      expect(outcome.ok).toBe(true);
      expect(api['listBalances']).toHaveBeenCalledTimes(2);
      expect(api['getStatement']).toHaveBeenCalledTimes(2);
    });

    it('reconciles one partner or all of them and keeps the generated invoices', async () => {
      const store = await loaded();
      api['reconcile'].mockReturnValue(
        wrapped({
          reference_date: '2026-12-01',
          partners_billed: 1,
          containers_billed: 3,
          invoices: [
            {
              invoice_id: 'inv1',
              invoice_number: 'FA-1',
              partner_id: 'p1',
              partner_name: 'Alpha Srl',
              status: 'draft',
              total_gross: 450,
              currency: 'EUR',
              containers: [{ container_type_id: 'c1', code: 'EPAL', quantity: 3 }],
            },
          ],
        }),
      );

      const outcome = await store.reconcile({ partner_id: 'p1', emit: true });

      expect(outcome.ok).toBe(true);
      expect(api['reconcile']).toHaveBeenCalledWith({ partner_id: 'p1', emit: true });
      expect(store.reconcileResult()?.invoices[0].invoice_id).toBe('inv1');
      expect(store.reconciling()).toBe(false);
      store.clearReconcileResult();
      expect(store.reconcileResult()).toBeNull();
    });

    it('keeps no result when the reconciliation is refused', async () => {
      const store = await loaded();
      api['reconcile'].mockReturnValue(refusal('nothing to bill'));
      const outcome = await store.reconcile({});

      expect(outcome.ok).toBe(false);
      expect(store.reconcileResult()).toBeNull();
    });
  });

  describe('DeclarationsStore', () => {
    const payload = {
      country_iso: 'IT',
      consortium_or_form_code: 'CONAI_MOD_6_1',
      period_type: 'MONTHLY',
      period_start: '2026-10-01',
      period_end: '2026-10-31',
    };

    it('previews a period without storing it, then saves the draft and reloads the list', async () => {
      api['listDeclarations'].mockReturnValue(paged([declaration('d1')]));
      api['previewDeclaration'].mockReturnValue(wrapped(declaration(null)));
      api['createDeclaration'].mockReturnValue(wrapped(declaration('d2')));
      const store = TestBed.inject(DeclarationsStore);
      await store.load();

      await store.previewDeclaration(payload);
      expect(store.preview()?.id).toBeNull();
      expect(api['createDeclaration']).not.toHaveBeenCalled();

      const outcome = await store.saveDraft(payload);
      expect(outcome.ok).toBe(true);
      expect(api['createDeclaration']).toHaveBeenCalledWith(payload);
      expect(api['listDeclarations']).toHaveBeenCalledTimes(2);
    });

    it('goes back to the first page when a filter changes', async () => {
      api['listDeclarations'].mockReturnValue(paged([]));
      const store = TestBed.inject(DeclarationsStore);
      await store.goToPage(3);
      await store.setFilters({ status: 'DRAFT' });

      expect(api['listDeclarations']).toHaveBeenLastCalledWith({
        per_page: 15,
        page: 1,
        status: 'DRAFT',
      });
    });

    it('finalizes a declaration and reloads the list', async () => {
      api['listDeclarations'].mockReturnValue(paged([declaration('d1')]));
      api['finalizeDeclaration'].mockReturnValue(
        wrapped(declaration('d1', { status: 'FINALIZED' })),
      );
      const store = TestBed.inject(DeclarationsStore);
      await store.load();
      const outcome = await store.finalize('d1');

      expect(outcome.ok).toBe(true);
      expect(api['finalizeDeclaration']).toHaveBeenCalledWith('d1');
      expect(api['listDeclarations']).toHaveBeenCalledTimes(2);
    });

    it('returns the blob of an export and reads the list again because the declaration turns exported', async () => {
      api['listDeclarations'].mockReturnValue(paged([declaration('d1', { status: 'FINALIZED' })]));
      api['exportDeclaration'].mockReturnValue(of(new Blob(['x'])));
      const store = TestBed.inject(DeclarationsStore);
      const { outcome, blob } = await store.exportFile('d1', 'csv');

      expect(outcome.ok).toBe(true);
      expect(blob).toBeInstanceOf(Blob);
      expect(api['exportDeclaration']).toHaveBeenCalledWith('d1', 'csv');
      expect(api['listDeclarations']).toHaveBeenCalledTimes(1);
    });

    it('returns the refusal of an export without a blob', async () => {
      api['exportDeclaration'].mockReturnValue(refusal('not finalized'));
      const store = TestBed.inject(DeclarationsStore);
      const { outcome, blob } = await store.exportFile('d1', 'pdf');

      expect(blob).toBeNull();
      expect(outcome.problem?.detail).toBe('not finalized');
    });
  });

  describe('TariffsStore', () => {
    it('loads the tariffs with the filters and resets the page on a new filter', async () => {
      api['listTariffs'].mockReturnValue(paged([tariff('t1')], 41));
      const store = TestBed.inject(TariffsStore);
      await store.load();
      expect(store.meta()?.total).toBe(41);

      await store.setFilters({ country_iso: 'CH', q: 'glass' });
      expect(api['listTariffs']).toHaveBeenLastCalledWith({
        per_page: 20,
        page: 1,
        country_iso: 'CH',
        q: 'glass',
      });
    });

    it('creates then updates then deletes a company tariff and reloads after each write', async () => {
      api['listTariffs'].mockReturnValue(paged([]));
      api['saveTariff'].mockReturnValue(wrapped(tariff('t9')));
      api['deleteTariff'].mockReturnValue(wrapped(null));
      const store = TestBed.inject(TariffsStore);
      const form = tariffFormOf(tariff('t9'), 'IT', 'EUR');

      expect((await store.save(form, null)).ok).toBe(true);
      expect(api['saveTariff']).toHaveBeenLastCalledWith(
        expect.objectContaining({ tariff_code: 'CONAI_PAPER' }),
        null,
      );
      expect((await store.save(form, 't9')).ok).toBe(true);
      expect(api['saveTariff']).toHaveBeenLastCalledWith(expect.anything(), 't9');
      expect((await store.remove('t9')).ok).toBe(true);
      expect(api['deleteTariff']).toHaveBeenCalledWith('t9');
      expect(api['listTariffs']).toHaveBeenCalledTimes(3);
    });

    it('returns the refusal of a global tariff write', async () => {
      api['saveTariff'].mockReturnValue(refusal('global rows are read only'));
      const store = TestBed.inject(TariffsStore);
      const outcome = await store.save(
        tariffFormOf(tariff('g1', { is_global: true }), 'IT', 'EUR'),
        'g1',
      );

      expect(outcome.problem?.detail).toBe('global rows are read only');
      expect(store.saving()).toBe(false);
    });
  });

  describe('ContainersStore', () => {
    it('loads the container master and keeps the options in step after a write', async () => {
      api['listContainers'].mockReturnValue(wrapped([container('c1'), container('c3')]));
      api['saveContainer'].mockReturnValue(wrapped(container('c3')));
      const options = TestBed.inject(PackagingOptionsStore);
      await options.load();
      const store = TestBed.inject(ContainersStore);
      await store.load();

      expect(store.items()).toHaveLength(2);
      expect(options.activeContainers().map((item) => item.id)).toEqual(['c1', 'c3']);

      const outcome = await store.save(
        {
          ...containerFormOf(null, 'EUR'),
          code: 'K',
          container_type: 'KEG',
          name: 'Keg',
          deposit_unit_value: 30,
        },
        null,
      );
      expect(outcome.ok).toBe(true);
      expect(api['saveContainer']).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'K', deposit_unit_value: 30 }),
        null,
      );
    });

    it('deletes a container and reloads', async () => {
      api['listContainers'].mockReturnValue(wrapped([]));
      api['deleteContainer'].mockReturnValue(wrapped(null));
      const store = TestBed.inject(ContainersStore);
      await TestBed.inject(PackagingOptionsStore).load();

      expect((await store.remove('c1')).ok).toBe(true);
      expect(api['deleteContainer']).toHaveBeenCalledWith('c1');
      expect(api['listContainers']).toHaveBeenCalledTimes(1);
    });
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminApiService,
  InventoryApiService,
  PoolWellnessApiService,
  PwEnvelope,
  PwEvaluation,
} from '@core';
import {
  PoolWellnessCalculatorStore,
  PoolWellnessContractsStore,
  PoolWellnessDashboardStore,
  PoolWellnessInstallationsStore,
  PoolWellnessLookupStore,
  PoolWellnessRegisterStore,
  PoolWellnessVisitsStore,
} from './pool-wellness.stores';
import {
  asset,
  billingGroups,
  campaignPreview,
  chemistryLog,
  contract,
  dashboard,
  dictionary,
  evaluation,
  installation,
  pageMeta,
  registerData,
  rule,
  visit,
  visitReport,
  weeklyRoute,
  wrap,
} from './pool-wellness.testing';

const problem = (code: string, message: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, message } }));

describe('pool wellness stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      getDashboard: vi.fn(() => of(wrap(dashboard()))),
      getWeeklyRoute: vi.fn(() => of(wrap(weeklyRoute()))),
      previewCampaign: vi.fn(() => of(wrap(campaignPreview()))),
      createCampaign: vi.fn(() =>
        of(wrap({ created: 1, skipped: [], zones: [{ zone: 'Lugano Nord', visits: 1 }] })),
      ),
      listInstallations: vi.fn(() =>
        of(wrap([installation('i-1'), installation('i-2', { is_active: false })], pageMeta)),
      ),
      getInstallation: vi.fn(() => of(wrap(installation('i-1')))),
      saveInstallation: vi.fn(() => of(wrap(installation('i-9')))),
      deleteInstallation: vi.fn(() => of(wrap(null))),
      listAssets: vi.fn(() => of(wrap([asset('a-1')]))),
      createAsset: vi.fn(() => of(wrap(asset('a-2')))),
      updateAsset: vi.fn(() => of(wrap(asset('a-1', { name: 'Renamed' })))),
      deleteAsset: vi.fn(() => of(wrap(null))),
      listLogs: vi.fn(() => of(wrap([chemistryLog('l-1')], pageMeta))),
      listContracts: vi.fn(() => of(wrap([contract('c-1')]))),
      saveContract: vi.fn(() => of(wrap(contract('c-2')))),
      listDosingRules: vi.fn(() => of(wrap([rule('r-1'), rule('r-2', { is_global: true })]))),
      saveDosingRule: vi.fn(() => of(wrap(rule('r-3')))),
      evaluate: vi.fn(() => of(wrap(evaluation()))),
      saveLog: vi.fn(() => of(wrap(chemistryLog('l-2')))),
      ingest: vi.fn(() => of(wrap(chemistryLog('l-3', { source: 'PHOTOMETER' })))),
      listVisits: vi.fn(() => of(wrap([visit('v-1'), visit('v-2')], pageMeta))),
      updateVisit: vi.fn(() => of(wrap(visit('v-1', { status: 'CANCELLED' })))),
      completeVisit: vi.fn(() =>
        of(
          wrap({
            visit: visit('v-1', { status: 'COMPLETED' }),
            billable_lines: [],
            stock_movements: 2,
          }),
        ),
      ),
      getVisitReport: vi.fn(() => of(wrap(visitReport()))),
      getPendingBillingLines: vi.fn(() => of(wrap(billingGroups()))),
      getRegister: vi.fn(() => of(wrap(registerData(), pageMeta))),
      addRegisterEntry: vi.fn(() => of(wrap({}))),
    };
    TestBed.configureTestingModule({
      providers: [
        PoolWellnessCalculatorStore,
        PoolWellnessContractsStore,
        PoolWellnessDashboardStore,
        PoolWellnessInstallationsStore,
        PoolWellnessRegisterStore,
        PoolWellnessVisitsStore,
        { provide: PoolWellnessApiService, useValue: api },
        {
          provide: AdminApiService,
          useValue: {
            listUsers: vi.fn(() =>
              of({
                data: [
                  { id: 'u-1', name: 'Luca', email: 'l@x', is_active: true },
                  { id: 'u-2', name: 'Gone', email: 'g@x', is_active: false },
                ],
              }),
            ),
          },
        },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: vi.fn(() => of({ data: [{ id: 'w-1', name: 'Van 1' }] })) },
        },
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary, the installations, the technicians and the vans once', async () => {
      const store = TestBed.inject(PoolWellnessLookupStore);

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.loaded()).toBe(true);
      expect(store.parameters()).toHaveLength(12);
      expect(store.chemicals().map((chemical) => chemical.code)).toContain('PH_MINUS_GRANULES');
      expect(store.activeInstallations().map((item) => item.id)).toEqual(['i-1']);
      expect(store.technicians()).toEqual([{ id: 'u-1', name: 'Luca' }]);
      expect(store.vanWarehouses()).toEqual([{ id: 'w-1', name: 'Van 1' }]);
    });

    it('stays unloaded when the dictionary fails and leaves the selects empty when the helpers are refused', async () => {
      api['getDictionary'].mockReturnValue(problem('X', 'down', 500));
      const store = TestBed.inject(PoolWellnessLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.dictionary()).toBeNull();
      expect(store.technicians()).toEqual([]);
    });
  });

  describe('dashboard', () => {
    it('loads the figures and the route of the current week', async () => {
      const store = TestBed.inject(PoolWellnessDashboardStore);

      await store.load();

      expect(store.dashboard()?.active_contracts).toBe(12);
      expect(store.route()?.totals.planned).toBe(2);
      expect(api['getWeeklyRoute']).toHaveBeenCalledWith(store.weekStart());
    });

    it('moves the board by week', async () => {
      const store = TestBed.inject(PoolWellnessDashboardStore);
      await store.loadRoute('2028-06-05');

      await store.shiftWeek(1);
      expect(store.weekStart()).toBe('2028-06-12');
      await store.shiftWeek(-2);
      expect(store.weekStart()).toBe('2028-05-29');
    });

    it('previews a campaign without creating anything, then creates it and refreshes the board', async () => {
      const store = TestBed.inject(PoolWellnessDashboardStore);
      const payload = { campaign_type: 'OPENING' as const, from: '2028-03-01', to: '2028-03-31' };

      await store.previewCampaign(payload);
      expect(store.preview()?.total).toBe(1);
      expect(api['createCampaign']).not.toHaveBeenCalled();

      const outcome = await store.createCampaign(payload);

      expect(outcome.ok).toBe(true);
      expect(store.result()?.created).toBe(1);
      expect(store.preview()).toBeNull();
      expect(api['getDashboard']).toHaveBeenCalled();
      expect(api['getWeeklyRoute']).toHaveBeenCalled();
    });

    it('keeps the error of a refused preview', async () => {
      api['previewCampaign'].mockReturnValue(problem('INVALID_PERIOD', 'Bad period'));
      const store = TestBed.inject(PoolWellnessDashboardStore);

      await store.previewCampaign({
        campaign_type: 'OPENING',
        from: '2028-03-31',
        to: '2028-03-01',
      });

      expect(store.preview()).toBeNull();
      expect(store.previewError()?.code).toBe('INVALID_PERIOD');
    });
  });

  describe('installations', () => {
    it('lists the installations with their pagination', async () => {
      const store = TestBed.inject(PoolWellnessInstallationsStore);

      await store.load({ search: 'villa' });

      expect(api['listInstallations']).toHaveBeenCalledWith({ per_page: 25, search: 'villa' });
      expect(store.items()).toHaveLength(2);
      expect(store.meta()?.total).toBe(2);
    });

    it('opens the file with the assets, the history and the contracts of the installation', async () => {
      const store = TestBed.inject(PoolWellnessInstallationsStore);

      await store.open('i-1');

      expect(store.detail()?.id).toBe('i-1');
      expect(store.assets()).toHaveLength(1);
      expect(store.logs()).toHaveLength(1);
      expect(store.contracts()).toHaveLength(1);
      expect(api['listLogs']).toHaveBeenCalledWith({ installation_id: 'i-1', per_page: 20 });
      expect(api['listContracts']).toHaveBeenCalledWith({ installation_id: 'i-1' });
    });

    it('creates an installation and answers with its id; a refusal carries the code', async () => {
      const store = TestBed.inject(PoolWellnessInstallationsStore);
      const payload = {
        name: 'Villa',
        installation_type: 'RESIDENTIAL_POOL' as const,
        country: 'CH' as const,
        volume_cubic_meters: 40,
        standard_profile: 'SIA_385_9' as const,
      };

      const created = await store.create(payload);
      expect(created).toMatchObject({ ok: true, id: 'i-9' });
      expect(store.items()[0].id).toBe('i-9');

      api['saveInstallation'].mockReturnValue(problem('DUPLICATE_CODE', 'Duplicate'));
      expect(await store.create(payload)).toMatchObject({
        ok: false,
        code: 'DUPLICATE_CODE',
        id: null,
      });
    });

    it('updates the open installation and removes one from the list', async () => {
      const store = TestBed.inject(PoolWellnessInstallationsStore);
      await store.load();
      await store.open('i-1');
      api['saveInstallation'].mockReturnValue(of(wrap(installation('i-1', { name: 'Renamed' }))));

      const saved = await store.save(
        {
          name: 'Renamed',
          installation_type: 'RESIDENTIAL_POOL',
          country: 'CH',
          volume_cubic_meters: 50,
          standard_profile: 'SIA_385_9',
        },
        'i-1',
      );
      expect(saved.ok).toBe(true);
      expect(store.detail()?.name).toBe('Renamed');

      await store.remove('i-2');
      expect(store.items().map((item) => item.id)).toEqual(['i-1']);
    });

    it('creates, updates and deletes the assets of the technical room', async () => {
      const store = TestBed.inject(PoolWellnessInstallationsStore);
      await store.open('i-1');

      await store.saveAsset('i-1', { asset_type: 'PUMP', name: 'New' });
      expect(api['createAsset']).toHaveBeenCalledWith('i-1', { asset_type: 'PUMP', name: 'New' });
      expect(store.assets()).toHaveLength(2);

      await store.saveAsset('i-1', { asset_type: 'PUMP', name: 'Renamed' }, 'a-1');
      expect(api['updateAsset']).toHaveBeenCalledWith('a-1', {
        asset_type: 'PUMP',
        name: 'Renamed',
      });
      expect(store.assets().find((item) => item.id === 'a-1')?.name).toBe('Renamed');

      await store.removeAsset('a-1');
      expect(store.assets().map((item) => item.id)).toEqual(['a-2']);
    });
  });

  describe('calculator', () => {
    it('evaluates the readings', async () => {
      const store = TestBed.inject(PoolWellnessCalculatorStore);

      await store.evaluate({ volume_cubic_meters: 50, readings: { ph: 7.9 } });

      expect(store.evaluation()?.lsi.state).toBe('SCALE_FORMING');
      expect(store.evaluating()).toBe(false);
    });

    it('keeps only the answer of the latest request', async () => {
      const store = TestBed.inject(PoolWellnessCalculatorStore);
      const first = new Subject<PwEnvelope<PwEvaluation>>();
      api['evaluate']
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(of(wrap(evaluation({ volume_cubic_meters: 2 }))));

      const slow = store.evaluate({ volume_cubic_meters: 1, readings: { ph: 7 } });
      await store.evaluate({ volume_cubic_meters: 2, readings: { ph: 7 } });
      first.next(wrap(evaluation({ volume_cubic_meters: 1 })));
      first.complete();
      await slow;

      expect(store.evaluation()?.volume_cubic_meters).toBe(2);
      expect(store.evaluating()).toBe(false);
    });

    it('shows the refusal of the evaluation and clears it', async () => {
      api['evaluate'].mockReturnValue(problem('VOLUME_REQUIRED', 'Volume required'));
      const store = TestBed.inject(PoolWellnessCalculatorStore);

      await store.evaluate({ readings: { ph: 7 } });
      expect(store.evaluation()).toBeNull();
      expect(store.evaluateError()?.code).toBe('VOLUME_REQUIRED');

      store.clear();
      expect(store.evaluateError()).toBeNull();
    });

    it('logs a reading and imports a photometer payload', async () => {
      const store = TestBed.inject(PoolWellnessCalculatorStore);

      const logged = await store.saveLog({
        installation_id: 'i-1',
        source: 'MANUAL',
        readings: { ph: 7.4 },
      });
      expect(logged.ok).toBe(true);
      expect(store.lastLog()?.id).toBe('l-2');

      const imported = await store.ingest({
        installation_id: 'i-1',
        device: 'POOLLAB',
        payload: { ph: 7.2 },
      });
      expect(imported.ok).toBe(true);
      expect(store.lastLog()?.source).toBe('PHOTOMETER');
      expect(store.saving()).toBe(false);
    });

    it('answers with the refusal when the log is rejected', async () => {
      api['saveLog'].mockReturnValue(problem('INSTALLATION_INACTIVE', 'Inactive'));
      const store = TestBed.inject(PoolWellnessCalculatorStore);

      const outcome = await store.saveLog({
        installation_id: 'i-1',
        source: 'MANUAL',
        readings: { ph: 7 },
      });

      expect(outcome).toMatchObject({ ok: false, code: 'INSTALLATION_INACTIVE' });
      expect(store.saving()).toBe(false);
    });
  });

  describe('contracts and rules', () => {
    it('loads, creates and updates contracts', async () => {
      const store = TestBed.inject(PoolWellnessContractsStore);

      await store.load({ status: 'ACTIVE' });
      expect(store.contracts()).toHaveLength(1);

      const payload = {
        installation_id: 'i-1',
        contract_type: 'FIXED_ALL_INCLUSIVE' as const,
        contract_tier: 'BASIC' as const,
        status: 'DRAFT' as const,
        season_year: 2028,
        starts_on: '2028-01-01',
        ends_on: '2028-12-31',
        price_net: 100,
        vat_rate: 22,
        currency: 'EUR' as const,
        includes_opening: true,
        includes_winterizing: true,
        weekly_visits_count: 1,
        visit_frequency: 'WEEKLY' as const,
        shock_treatments_included: 0,
        chemicals_included: true,
        bills_extra_consumables: false,
        notes: null,
      };
      await store.save(payload);
      expect(store.contracts().map((item) => item.id)).toEqual(['c-2', 'c-1']);

      await store.save(payload, 'c-1');
      expect(api['saveContract']).toHaveBeenLastCalledWith(payload, 'c-1');
    });

    it('reads the rules again after a save so the override shows next to the global rule', async () => {
      const store = TestBed.inject(PoolWellnessContractsStore);
      await store.loadRules();
      expect(store.rules()).toHaveLength(2);
      api['listDosingRules'].mockReturnValue(
        of(wrap([rule('r-1'), rule('r-2', { is_global: true }), rule('r-3')])),
      );

      const outcome = await store.saveRule({
        code: 'R',
        chemical_code: 'PH_MINUS_GRANULES',
        product_id: null,
        product_name: null,
        concentration_percent: null,
        target: 'PH_DOWN',
        calculation_mode: 'PER_DELTA',
        amount_per_m3: 1,
        per_delta: 1,
        unit: 'G',
        is_active: true,
      });

      expect(outcome.ok).toBe(true);
      expect(store.rules()).toHaveLength(3);
    });
  });

  describe('visits', () => {
    it('loads the visits and the pending billing', async () => {
      const store = TestBed.inject(PoolWellnessVisitsStore);

      await store.load({ status: 'PLANNED' });
      await store.loadBilling();

      expect(api['listVisits']).toHaveBeenCalledWith({ per_page: 25, status: 'PLANNED' });
      expect(store.visits()).toHaveLength(2);
      expect(store.billing()[0].total_net).toBe(25);
    });

    it('cancels a visit and keeps the updated row', async () => {
      const store = TestBed.inject(PoolWellnessVisitsStore);
      await store.load();

      const outcome = await store.update('v-1', { status: 'CANCELLED' });

      expect(outcome.ok).toBe(true);
      expect(store.visits().find((item) => item.id === 'v-1')?.status).toBe('CANCELLED');
    });

    it('completes a visit, keeps the lines to invoice and reads the billing again', async () => {
      const store = TestBed.inject(PoolWellnessVisitsStore);
      await store.load();

      const outcome = await store.complete('v-1', { checklist: [], consumables: [] });

      expect(outcome.ok).toBe(true);
      expect(store.result()?.stock_movements).toBe(2);
      expect(store.visits().find((item) => item.id === 'v-1')?.status).toBe('COMPLETED');
      expect(api['getPendingBillingLines']).toHaveBeenCalled();

      store.clearResult();
      expect(store.result()).toBeNull();
    });

    it('answers with the refusal when the completion is rejected', async () => {
      api['completeVisit'].mockReturnValue(problem('VAN_STOCK_INSUFFICIENT', 'No stock'));
      const store = TestBed.inject(PoolWellnessVisitsStore);

      const outcome = await store.complete('v-1', { checklist: [], consumables: [] });

      expect(outcome).toMatchObject({ ok: false, code: 'VAN_STOCK_INSUFFICIENT' });
      expect(store.result()).toBeNull();
    });

    it('loads and closes the report', async () => {
      const store = TestBed.inject(PoolWellnessVisitsStore);

      await store.loadReport('v-1');
      expect(store.report()?.number).toBe('V-1');

      store.closeReport();
      expect(store.report()).toBeNull();
    });
  });

  describe('register', () => {
    it('loads the entries with their summary', async () => {
      const store = TestBed.inject(PoolWellnessRegisterStore);

      await store.load({ out_of_spec_only: 1 });

      expect(api['getRegister']).toHaveBeenCalledWith({ per_page: 25, out_of_spec_only: 1 });
      expect(store.entries()).toHaveLength(2);
      expect(store.summary()?.out_of_spec_total).toBe(1);
      expect(store.meta()?.last_page).toBe(1);
    });

    it('adds an entry and answers with the refusal of the API', async () => {
      const store = TestBed.inject(PoolWellnessRegisterStore);
      const payload = {
        installation_id: 'i-1',
        entry_type: 'FILTER_BACKWASH' as const,
        recorded_at: '2028-06-01T08:00:00Z',
      };

      expect((await store.addEntry(payload)).ok).toBe(true);

      api['addRegisterEntry'].mockReturnValue(problem('ENTRY_TYPE_NOT_ALLOWED', 'Not allowed'));
      expect(await store.addEntry(payload)).toMatchObject({
        ok: false,
        code: 'ENTRY_TYPE_NOT_ALLOWED',
      });
    });
  });
});

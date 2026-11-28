import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DairyCheeseApiService } from '@core';
import { CellarStore } from './cellar.store';
import { CollectionStore } from './collection.store';
import { ComplianceStore } from './compliance.store';
import {
  breeder,
  careLog,
  dashboard,
  delivery,
  lookups,
  page,
  qualityTest,
  rack,
  settlement,
  submission,
  tank,
  traceNode,
  vatBatch,
  wheel,
  wrap,
} from './dairy-cheese.testing';
import { DashboardStore } from './dashboard.store';
import { DairyLookupsStore } from './lookups.store';
import { VatBatchesStore } from './vat-batches.store';

type Api = Record<string, ReturnType<typeof vi.fn>>;

function problem(code: string, status = 422): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { code } });
}

function configure(store: unknown, api: Api): void {
  TestBed.configureTestingModule({
    providers: [store as never, { provide: DairyCheeseApiService, useValue: api }],
  });
}

describe('DairyLookupsStore', () => {
  it('loads the lookups once and exposes the tanks, breeders and racks', async () => {
    const api: Api = { getLookups: vi.fn(() => of(wrap(lookups))) };
    TestBed.configureTestingModule({
      providers: [{ provide: DairyCheeseApiService, useValue: api }],
    });
    const store = TestBed.inject(DairyLookupsStore);

    await store.load();
    await store.load();

    expect(api['getLookups']).toHaveBeenCalledTimes(1);
    expect(store.tanks()).toHaveLength(2);
    expect(store.breeders()).toHaveLength(2);
    expect(store.racks()).toHaveLength(1);

    await store.load(true);
    expect(api['getLookups']).toHaveBeenCalledTimes(2);
  });

  it('keeps the error key when the lookups fail', async () => {
    const api: Api = { getLookups: vi.fn(() => throwError(() => problem('forbidden', 403))) };
    TestBed.configureTestingModule({
      providers: [{ provide: DairyCheeseApiService, useValue: api }],
    });
    const store = TestBed.inject(DairyLookupsStore);

    await store.load();

    expect(store.error()).toBe('DAIRY.ERROR.FORBIDDEN');
    expect(store.lookups()).toBeNull();
  });
});

describe('DashboardStore', () => {
  it('loads the dashboard of a day and derives the largest daily volume', async () => {
    const api: Api = { getDashboard: vi.fn(() => of(wrap(dashboard))) };
    configure(DashboardStore, api);
    const store = TestBed.inject(DashboardStore);

    await store.load('2026-11-28');

    expect(api['getDashboard']).toHaveBeenCalledWith('2026-11-28');
    expect(store.kpis()?.deliveries_today).toBe(14);
    expect(store.trends()).toHaveLength(2);
    expect(store.maxLiters()).toBe(12000);
    expect(store.deadlines()[0].authority).toBe('dbmilch');
    expect(store.error()).toBeNull();
  });

  it('shows the error of a failed load', async () => {
    const api: Api = { getDashboard: vi.fn(() => throwError(() => problem('forbidden', 403))) };
    configure(DashboardStore, api);
    const store = TestBed.inject(DashboardStore);

    await store.load();

    expect(store.error()).toBe('DAIRY.ERROR.FORBIDDEN');
    expect(store.loading()).toBe(false);
  });
});

describe('CollectionStore', () => {
  let api: Api;
  let store: InstanceType<typeof CollectionStore>;

  beforeEach(() => {
    api = {
      listDeliveries: vi.fn(() =>
        of(page([delivery('1'), delivery('2', { liters: '500.000', kg: '516.000' })])),
      ),
      createDeliveriesBulk: vi.fn(() =>
        of(wrap({ created: 1, rejected: [{ index: 1, errors: ['x'] }] })),
      ),
      deleteDelivery: vi.fn(() => of(wrap(null))),
      listQualityTests: vi.fn(() => of(wrap([qualityTest('q-1')]))),
      importQualityTests: vi.fn(() =>
        of(
          wrap({
            rows: [],
            summary: { total: 3, valid: 2, anomalous: 1, rejected: 1 },
            committed: false,
          }),
        ),
      ),
      listPricingGrids: vi.fn(() => of(wrap([]))),
      listSettlements: vi.fn(() =>
        of(
          wrap([
            settlement('s-1'),
            settlement('s-2', {
              net_amount: '100.00',
              gross_amount: '100.00',
              total_kg: '200.000',
            }),
          ]),
        ),
      ),
      generateSettlements: vi.fn(() => of(wrap({ settlements: [settlement('s-3')] }))),
      approveSettlement: vi.fn(() => of(wrap(settlement('s-1', { status: 'approved' })))),
      listBreeders: vi.fn(() => of(wrap([breeder('1')]))),
      listTanks: vi.fn(() => of(wrap([tank('1')]))),
      createBreeder: vi.fn(() => of(wrap(breeder('2')))),
      updateBreeder: vi.fn(() => of(wrap(breeder('1')))),
    };
    configure(CollectionStore, api);
    store = TestBed.inject(CollectionStore);
  });

  it('loads the ledger with its filters and totals the liters and kilos', async () => {
    await store.setDeliveryFilters({ filterBreeder: 'b-1', filterFrom: '2026-11-01' });

    expect(api['listDeliveries'].mock.calls[0][0]).toMatchObject({
      breeder_id: 'b-1',
      date_from: '2026-11-01',
      page: 1,
    });
    expect(store.deliveries()).toHaveLength(2);
    expect(store.deliveryTotals()).toEqual({ liters: 1500, kg: 1548 });
  });

  it('saves the rows of the grid, keeps the rejected ones and reloads the ledger', async () => {
    const outcome = await store.saveBulk([
      {
        breeder_id: 'b-1',
        tank_id: '1',
        collection_date: '2026-11-20',
        session: 'morning',
        liters: 100,
      },
    ]);

    expect(outcome.ok).toBe(true);
    expect(store.bulkResult()?.rejected).toHaveLength(1);
    expect(api['listDeliveries']).toHaveBeenCalled();
    store.clearBulkResult();
    expect(store.bulkResult()).toBeNull();
  });

  it('answers the translated error of a refused delete and does not reload', async () => {
    api['deleteDelivery'].mockReturnValueOnce(throwError(() => problem('delivery_settled')));

    const outcome = await store.removeDelivery('1');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('DAIRY.ERROR.DELIVERY_SETTLED');
    expect(store.error()).toBe('DAIRY.ERROR.DELIVERY_SETTLED');
    expect(api['listDeliveries']).not.toHaveBeenCalled();
  });

  it('previews a laboratory file and keeps the summary of the anomalies', async () => {
    const file = new File(['x'], 'lab.csv');

    await store.importTests(file, 'suisselab', false);

    expect(api['importQualityTests']).toHaveBeenCalledWith(file, 'suisselab', false);
    expect(store.importResult()?.summary.anomalous).toBe(1);
    expect(store.hasImportErrors()).toBe(true);
    expect(api['listQualityTests']).not.toHaveBeenCalled();
    store.clearImport();
    expect(store.importResult()).toBeNull();
  });

  it('generates the settlements of a period and totals their payout', async () => {
    await store.generateSettlements({ period: '2026-10', grid_id: 'g-1' });

    expect(store.settlementPeriod()).toBe('2026-10');
    expect(store.settlements()).toHaveLength(1);

    await store.loadSettlements();
    expect(store.settlementTotals()).toEqual({ kg: 10520, gross: 5480, net: 5480 });
  });

  it('creates or updates a breeder by its id and reloads the registry', async () => {
    const payload = { ...breeder('x'), id: undefined } as never;

    await store.saveBreeder(null, payload);
    await store.saveBreeder('1', payload);

    expect(api['createBreeder']).toHaveBeenCalledTimes(1);
    expect(api['updateBreeder']).toHaveBeenCalledWith('1', payload);
    expect(store.breeders()).toHaveLength(1);
    expect(store.tanks()).toHaveLength(1);
  });
});

describe('VatBatchesStore', () => {
  let api: Api;
  let store: InstanceType<typeof VatBatchesStore>;

  beforeEach(() => {
    api = {
      listVatBatches: vi.fn(() =>
        of(wrap([vatBatch('1', { status: 'completed' }), vatBatch('2', { status: 'aging' })])),
      ),
      createVatBatch: vi.fn(() => of(wrap(vatBatch('3')))),
      processVatBatch: vi.fn(() => of(wrap(vatBatch('3', { status: 'in_production' })))),
      completeVatBatch: vi.fn(() =>
        of(wrap(vatBatch('3', { status: 'completed', wheels_count: 10 }))),
      ),
      getVatBatch: vi.fn(() => of(wrap(vatBatch('3')))),
    };
    configure(VatBatchesStore, api);
    store = TestBed.inject(VatBatchesStore);
  });

  it('walks the wizard: the answered batch becomes current and joins the list', async () => {
    await store.load();
    store.startWizard(null);

    const created = await store.create({
      cheese_type: 'gruyere_aop',
      production_date: '2026-11-20',
      vat_number: 'V1',
      tank_usages: [{ tank_id: '1', liters: 1000 }],
    });
    expect(created.ok).toBe(true);
    expect(store.current()?.id).toBe('3');
    expect(store.batches()[0].id).toBe('3');

    await store.process('3', {
      starter_culture: null,
      starter_amount: null,
      rennet_type: null,
      rennet_ml: null,
      ph_log: [],
      curd_yield_kg: null,
    });
    expect(store.current()?.status).toBe('in_production');

    await store.complete('3', {
      fresh_yield_24h_kg: 100,
      plaque_prefix: 'GR',
      plaque_from: 1,
      plaque_to: 10,
      wheels_count: 10,
      initial_weight_kg: 35,
    });
    expect(store.current()?.wheels_count).toBe(10);
    expect(store.batches().filter((batch) => batch.id === '3')).toHaveLength(1);
    expect(store.active().map((batch) => batch.id)).toEqual(['3', '1']);
  });

  it('keeps the current batch and the error when a step is refused', async () => {
    api['completeVatBatch'].mockReturnValueOnce(throwError(() => problem('plaque_range_invalid')));
    store.startWizard(vatBatch('3', { status: 'in_production' }));

    const outcome = await store.complete('3', {
      fresh_yield_24h_kg: 100,
      plaque_prefix: 'GR',
      plaque_from: 1,
      plaque_to: 10,
      wheels_count: 10,
      initial_weight_kg: 35,
    });

    expect(outcome.errorKey).toBe('DAIRY.ERROR.PLAQUE_RANGE_INVALID');
    expect(store.current()?.status).toBe('in_production');
    expect(store.saving()).toBe(false);
  });
});

describe('CellarStore', () => {
  let api: Api;
  let store: InstanceType<typeof CellarStore>;

  beforeEach(() => {
    api = {
      getRackMap: vi.fn(() =>
        of(
          wrap({
            racks: [
              rack('r-1', { capacity_wheels: 10, occupied_wheels: 4 }),
              rack('r-2', { room: 'Cellar 2', capacity_wheels: 10, occupied_wheels: 6 }),
            ],
            cells: [{ rack_id: 'r-1', wheels: [] }],
          }),
        ),
      ),
      listWheels: vi.fn(() =>
        of(
          page([wheel('1'), wheel('2')], {
            totals: {
              wheels: 2,
              initial_kg: '70.000',
              current_kg: '67.200',
              theoretical_kg: '67.400',
              loss_pct: '4.000',
            },
          }),
        ),
      ),
      listCareLogs: vi.fn(() => of(wrap([careLog('c-1', { is_overdue: true }), careLog('c-2')]))),
      listCurves: vi.fn(() => of(wrap([]))),
      weighWheel: vi.fn(() => of(wrap(wheel('1')))),
      gradeWheel: vi.fn(() => of(wrap(wheel('1', { grade: 'first_category', branded: true })))),
      sellWheels: vi.fn(() =>
        of(
          wrap({
            sold: [wheel('1', { status: 'sold' })],
            total_kg: '33.400',
            total_variance_kg: '-0.200',
          }),
        ),
      ),
      executeCareBatch: vi.fn(() => of(wrap(careLog('c-3', { status: 'done' })))),
      createCurve: vi.fn(() =>
        of(wrap({ id: 'cv', cheese_type: 'generic', name: 'x', points: [] })),
      ),
    };
    configure(CellarStore, api);
    store = TestBed.inject(CellarStore);
  });

  it('loads the rack map and derives the rooms, the occupancy and the cells by rack', async () => {
    await store.loadRacks();

    expect(store.rooms()).toEqual(['Cellar 1', 'Cellar 2']);
    expect(store.occupancy()).toEqual({ capacity: 20, occupied: 10 });
    expect(store.cellsByRack().get('r-1')).toEqual([]);
  });

  it('loads the wheels with the filters and the dual-unit totals', async () => {
    await store.setWheelFilters({ ageMin: 12, ageMax: 23, search: ' GR ' });

    expect(api['listWheels'].mock.calls[0][0]).toMatchObject({
      age_min: 12,
      age_max: 23,
      search: 'GR',
      page: 1,
    });
    expect(store.wheels()).toHaveLength(2);
    expect(store.totals()?.current_kg).toBe('67.200');
  });

  it('counts the overdue care tasks', async () => {
    await store.setCareFilters({ onlyOverdue: true });

    expect(api['listCareLogs'].mock.calls[0][0]).toMatchObject({ overdue: true });
    expect(store.overdueCount()).toBe(1);
  });

  it('refreshes the map, the wheels and the care after a grading', async () => {
    const outcome = await store.gradeWheel('1', { grade: 'first_category', branded: true });

    expect(outcome.ok).toBe(true);
    expect(api['getRackMap']).toHaveBeenCalled();
    expect(api['listWheels']).toHaveBeenCalled();
    expect(api['listCareLogs']).toHaveBeenCalled();
  });

  it('keeps the result of a sale and refreshes the cellar', async () => {
    await store.sellWheels({ wheel_ids: ['1'], customer_name: 'Rossi', weights: { '1': 33.4 } });

    expect(store.lastSale()?.total_variance_kg).toBe('-0.200');
    expect(api['listWheels']).toHaveBeenCalled();
    store.clearSale();
    expect(store.lastSale()).toBeNull();
  });

  it('reloads the curves and the wheels after saving a curve', async () => {
    await store.saveCurve(null, { cheese_type: 'generic', name: 'x', points: [] });

    expect(api['createCurve']).toHaveBeenCalled();
    expect(api['listCurves']).toHaveBeenCalled();
    expect(api['listWheels']).toHaveBeenCalled();
  });
});

describe('ComplianceStore', () => {
  let api: Api;
  let store: InstanceType<typeof ComplianceStore>;

  beforeEach(() => {
    api = {
      listSubmissions: vi.fn(() =>
        of(wrap([submission('1'), submission('2', { authority: 'sian' })])),
      ),
      previewFiling: vi.fn((payload: { authority: string }) =>
        of(
          wrap({
            authority: payload.authority,
            period: '2026-10',
            valid: true,
            errors: [],
            warnings: [],
            movements: [],
            totals: {},
          }),
        ),
      ),
      generateFiling: vi.fn(() => of(wrap(submission('3')))),
      trace: vi.fn(() =>
        of(
          wrap({
            root: traceNode('wheel', 'w-1'),
            summary: {
              farmers: 1,
              deliveries: 1,
              tanks: 1,
              batches: 1,
              wheels: 1,
              customers: 1,
              wheels_kg: '33.600',
            },
          }),
        ),
      ),
      recallReport: vi.fn(() =>
        of(
          wrap({
            report_id: 'rr-1',
            generated_at: 'now',
            summary: {},
            affected_wheels: [],
            affected_batches: [],
            customers: [],
          }),
        ),
      ),
    };
    configure(ComplianceStore, api);
    store = TestBed.inject(ComplianceStore);
  });

  it('keeps one preview per authority and clears them when the period changes', async () => {
    await store.preview('dbmilch');
    await store.preview('sian');

    expect(store.previews().dbmilch?.valid).toBe(true);
    expect(store.previews().sian?.authority).toBe('sian');

    store.setPeriod('2026-09');
    expect(store.previews()).toEqual({});
  });

  it('groups the generated filings by authority and reloads them after generating', async () => {
    await store.loadSubmissions();
    expect(store.byAuthority()('sian')).toHaveLength(1);

    await store.generate('dbmilch', 'xml');
    expect(api['generateFiling']).toHaveBeenCalledWith(
      expect.objectContaining({ authority: 'dbmilch', format: 'xml' }),
    );
    expect(api['listSubmissions']).toHaveBeenCalledTimes(2);
  });

  it('traces a casein plaque serial by serial and a record by id', async () => {
    store.setTraceInput({ traceType: 'wheel', traceQuery: 'GR000042' });
    await store.runTrace();
    expect(api['trace'].mock.calls[0][0]).toMatchObject({ type: 'wheel', serial: 'GR000042' });

    store.setTraceInput({
      traceType: 'delivery',
      traceQuery: '3f1c0a9e-1111-4444-8888-123456789abc',
      traceDirection: 'forward',
    });
    await store.runTrace();
    expect(api['trace'].mock.calls[1][0]).toMatchObject({
      type: 'delivery',
      direction: 'forward',
      id: '3f1c0a9e-1111-4444-8888-123456789abc',
    });
    expect(store.trace()?.summary.wheels).toBe(1);
  });

  it('builds the recall report of the traced root and refuses it without a trace', async () => {
    const refused = await store.recallReport('antibiotics', false);
    expect(refused.errorKey).toBe('DAIRY.ERROR.NOT_FOUND');

    store.setTraceInput({ traceQuery: 'GR000042' });
    await store.runTrace();
    const outcome = await store.recallReport('antibiotics', true);

    expect(outcome.ok).toBe(true);
    expect(api['recallReport']).toHaveBeenCalledWith({
      type: 'wheel',
      id: 'w-1',
      reason: 'antibiotics',
      apply: true,
    });
    expect(store.recall()?.report_id).toBe('rr-1');
  });
});

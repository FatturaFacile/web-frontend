import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ManufacturingApiService,
  ManufacturingCostingApiService,
  MfcNode,
  MfcOrderLedger,
  MfcSettlementPlan,
  MfcVersion,
} from '@core';
import { GENERIC_ERROR_KEY, ManufacturingCostingStore } from './manufacturing-costing.store';

const version = (over: Partial<MfcVersion> = {}): MfcVersion => ({
  id: 'v1',
  code: 'STD-2027',
  name: 'Standard 2027',
  fiscal_year: 2027,
  effective_from: '2027-01-01',
  effective_to: null,
  status: 'simulated',
  valuation_standard: 'italian_oic13_tuir',
  currency_code: 'EUR',
  notes: null,
  root_item_ids: [],
  items_count: 1,
  nodes_count: 2,
  total_standard_value: 100,
  calculated_at: null,
  frozen_at: null,
  frozen_by: null,
  created_at: null,
  ...over,
});

const node = (id: string, parent: string | null, level: number): MfcNode =>
  ({
    id,
    root_item_id: 'root',
    parent_node_id: parent,
    node_type: 'item',
    level,
    sequence: 0,
    label: id,
    total_standard_unit_cost: 10,
  }) as MfcNode;

const ledger = (id: string, method: MfcOrderLedger['valuation_method']): MfcOrderLedger =>
  ({
    id,
    production_order_id: id,
    valuation_method: method,
    status: 'wip_active',
  }) as MfcOrderLedger;

const plan = (method: 'actual_cost' | 'standard_cost'): MfcSettlementPlan =>
  ({
    valuation_method: method,
    finished_goods_value: '100',
    identity_holds: true,
  }) as MfcSettlementPlan;

describe('ManufacturingCostingStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let lookups: Record<string, ReturnType<typeof vi.fn>>;

  const store = () => TestBed.inject(ManufacturingCostingStore);

  beforeEach(() => {
    api = {
      listVersions: vi.fn(() =>
        of({
          data: [
            version({ id: 'v1', status: 'simulated' }),
            version({ id: 'v2', code: 'STD-2026', fiscal_year: 2026, status: 'frozen_active' }),
          ],
          meta: { total: 2 },
        }),
      ),
      getTree: vi.fn(() => of({ data: [node('bike', null, 0), node('frame', 'bike', 1)] })),
      runRollup: vi.fn(() => of({ data: version({ id: 'v3', code: 'NEW' }) })),
      recalculateRollup: vi.fn(() => of({ data: version({ id: 'v1', name: 'Changed' }) })),
      freezeVersion: vi.fn(() => of({ data: version({ id: 'v1', status: 'frozen_active' }) })),
      archiveVersion: vi.fn(() => of({ data: version({ id: 'v2', status: 'archived' }) })),
      deleteVersion: vi.fn(() => of({ data: null })),
      listOrders: vi.fn(() =>
        of({
          data: [ledger('o1', 'actual_cost'), ledger('o2', 'standard_cost')],
          meta: { total: 40, current_page: 2 },
        }),
      ),
      getCostSheet: vi.fn(() =>
        of({ data: { order: { id: 'o1' }, buckets: [], is_settled: false } }),
      ),
      listEntries: vi.fn(() => of({ data: [{ id: 'e1' }] })),
      listVariances: vi.fn(() => of({ data: [{ id: 'x1' }] })),
      postEntry: vi.fn(() => of({ data: { id: 'e2' } })),
      updateLedger: vi.fn(() => of({ data: ledger('o1', 'standard_cost') })),
      previewSettlement: vi.fn(
        (_id: string, request: { valuation_method: 'actual_cost' | 'standard_cost' }) =>
          of({ data: plan(request.valuation_method) }),
      ),
      settle: vi.fn(() => of({ data: plan('actual_cost') })),
      listRules: vi.fn(() => of({ data: [{ id: 'r1' }, { id: 'r2' }] })),
      saveRule: vi.fn(() => of({ data: { id: 'r1' } })),
      deleteRule: vi.fn(() => of({ data: null })),
      getVarianceReport: vi.fn(() =>
        of({ data: { kpis: {}, pareto: {}, waterfall: [], orders: [] } }),
      ),
      getWipValuation: vi.fn(() =>
        of({
          data: {
            standard: 'italian_oic13_tuir',
            legal_basis: 'Art. 2426',
            rows: [
              {
                production_order_id: 'a',
                department_code: 'ASM',
                valuation: '10',
                direct_production_cost: '10',
              },
              {
                production_order_id: 'b',
                department_code: 'PNT',
                valuation: '5',
                direct_production_cost: '5',
              },
            ],
            totals: {},
          },
        }),
      ),
      exportReport: vi.fn(() => of(new Blob(['x']))),
    };
    lookups = {
      getMfgItems: vi.fn(() => of({ data: [{ id: 'i1', item_code: 'BIKE', name: 'Bike' }] })),
      getWorkCenters: vi.fn(() =>
        of({
          data: [{ id: 'w1', work_center_code: 'WC1', name: 'Assembly', department_code: 'ASM' }],
        }),
      ),
      getBoms: vi.fn(() => of({ data: [{ id: 'b1', bom_number: 'BOM-1', name: 'Bike BOM' }] })),
    };
    TestBed.configureTestingModule({
      providers: [
        ManufacturingCostingStore,
        { provide: ManufacturingCostingApiService, useValue: api },
        { provide: ManufacturingApiService, useValue: lookups },
      ],
    });
  });

  it('loads the versions and selects the frozen active one', async () => {
    const s = store();

    await s.loadVersions();

    expect(s.versions()).toHaveLength(2);
    expect(s.selectedVersionId()).toBe('v2');
    expect(s.selectedVersion()?.status).toBe('frozen_active');
  });

  it('keeps the selected version when the list is reloaded', async () => {
    const s = store();

    await s.loadVersions();
    await s.selectVersion('v1');
    await s.loadVersions();

    expect(s.selectedVersionId()).toBe('v1');
  });

  it('loads the tree of the selected version and exposes the hierarchy and the roots', async () => {
    const s = store();

    await s.loadVersions();
    await s.selectVersion('v1');

    expect(api['getTree']).toHaveBeenCalledWith('v1');
    expect(s.tree()).toHaveLength(2);
    expect(s.treeNodes()).toHaveLength(1);
    expect(s.treeNodes()[0]?.children).toHaveLength(1);
    expect(s.roots()).toEqual([{ itemId: 'root', label: 'bike', total: 10 }]);
  });

  it('clears the tree when no version is selected', async () => {
    const s = store();

    await s.selectVersion(null);

    expect(api['getTree']).not.toHaveBeenCalled();
    expect(s.tree()).toEqual([]);
  });

  it('runs a rollup, adds the version to the list and selects it', async () => {
    const s = store();
    await s.loadVersions();

    const created = await s.runRollup({
      code: 'NEW',
      name: 'New',
      fiscal_year: 2027,
      effective_from: '2027-01-01',
      effective_to: null,
      valuation_standard: 'swiss_co_fer17',
      item_ids: [],
      notes: null,
    });

    expect(created?.id).toBe('v3');
    expect(s.versions().map((v) => v.id)).toContain('v3');
    expect(s.selectedVersionId()).toBe('v3');
    expect(api['getTree']).toHaveBeenCalledWith('v3');
  });

  it('shows the circular BOM path the API reports', async () => {
    api['runRollup'] = vi.fn(() =>
      throwError(() => ({
        error: {
          detail: 'Circular BOM: A → B → A',
          code: 'circular_bom',
          context: { path: 'A → B → A' },
        },
      })),
    );
    const s = store();

    const result = await s.runRollup({
      code: 'X',
      name: 'X',
      fiscal_year: 2027,
      effective_from: '2027-01-01',
      effective_to: null,
      valuation_standard: 'swiss_co_fer17',
      item_ids: [],
      notes: null,
    });

    expect(result).toBeNull();
    expect(s.error()).toBe('Circular BOM: A → B → A');
    expect(s.errorCode()).toBe('circular_bom');
    expect(s.errorPath()).toBe('A → B → A');
    expect(s.loading()).toBe(false);

    s.clearError();
    expect(s.error()).toBeNull();
    expect(s.errorPath()).toBeNull();
  });

  it('uses the generic error key when the API gives no detail', async () => {
    api['freezeVersion'] = vi.fn(() => throwError(() => new Error('network')));
    const s = store();

    expect(await s.freeze('v1')).toBe(false);
    expect(s.error()).toBe(GENERIC_ERROR_KEY);
  });

  it('freezes and archives a version in the list', async () => {
    const s = store();
    await s.loadVersions();

    expect(await s.freeze('v1')).toBe(true);
    expect(s.versions().find((v) => v.id === 'v1')?.status).toBe('frozen_active');

    expect(await s.archive('v2')).toBe(true);
    expect(s.versions().find((v) => v.id === 'v2')?.status).toBe('archived');
  });

  it('removes a deleted version and moves the selection to another one', async () => {
    const s = store();
    await s.loadVersions();
    await s.selectVersion('v1');

    expect(await s.deleteVersion('v1')).toBe(true);

    expect(s.versions().map((v) => v.id)).toEqual(['v2']);
    expect(s.selectedVersionId()).toBe('v2');
  });

  it('recalculates a simulated version', async () => {
    const s = store();
    await s.loadVersions();

    const result = await s.recalculate('v1', {
      name: 'Changed',
      fiscal_year: 2027,
      effective_from: '2027-01-01',
      effective_to: null,
      valuation_standard: 'swiss_co_fer17',
      item_ids: [],
      notes: null,
    });

    expect(result?.name).toBe('Changed');
    expect(s.versions().find((v) => v.id === 'v1')?.name).toBe('Changed');
  });

  it('loads the orders with the status filter and filters the valuation method in the page', async () => {
    const s = store();

    s.setOrderFilters({ status: 'wip_active', search: 'PO' });
    await s.loadOrders(2);

    expect(api['listOrders']).toHaveBeenCalledWith({
      page: 2,
      per_page: 25,
      status: 'wip_active',
      search: 'PO',
    });
    expect(s.ordersTotal()).toBe(40);
    expect(s.ordersPage()).toBe(2);
    expect(s.visibleOrders()).toHaveLength(2);

    s.setOrderFilters({ valuation: 'standard_cost' });
    expect(s.visibleOrders().map((o) => o.id)).toEqual(['o2']);
  });

  it('loads the cost sheet, the entries and the variances of an order', async () => {
    const s = store();

    await s.loadOrderDetail('o1');

    expect(s.sheet()?.order.id).toBe('o1');
    expect(s.entries()).toHaveLength(1);
    expect(s.variances()).toHaveLength(1);
  });

  it('posts an entry and reloads the order', async () => {
    const s = store();

    expect(await s.postEntry('o1', { entry_type: 'labor_time', amount: 50 })).toBe(true);

    expect(api['postEntry']).toHaveBeenCalledWith('o1', { entry_type: 'labor_time', amount: 50 });
    expect(api['getCostSheet']).toHaveBeenCalledTimes(1);
  });

  it('changes the valuation method of the ledger and reloads the order', async () => {
    const s = store();

    expect(await s.updateValuation('o1', 'standard_cost')).toBe(true);

    expect(api['updateLedger']).toHaveBeenCalledWith('o1', 'standard_cost');
    expect(api['getCostSheet']).toHaveBeenCalledTimes(1);
  });

  it('previews the settlement under both valuation methods', async () => {
    const s = store();

    expect(await s.previewSettlement('o1', '2027-03-31')).toBe(true);

    expect(api['previewSettlement']).toHaveBeenCalledTimes(2);
    expect(api['previewSettlement']).toHaveBeenCalledWith('o1', {
      valuation_method: 'actual_cost',
      posting_date: '2027-03-31',
    });
    expect(api['previewSettlement']).toHaveBeenCalledWith('o1', {
      valuation_method: 'standard_cost',
      posting_date: '2027-03-31',
    });
    expect(s.actualPlan()?.valuation_method).toBe('actual_cost');
    expect(s.standardPlan()?.valuation_method).toBe('standard_cost');

    s.clearPreview();
    expect(s.actualPlan()).toBeNull();
  });

  it('keeps no preview when the order cannot be settled yet', async () => {
    api['previewSettlement'] = vi.fn(() =>
      throwError(() => ({
        error: { detail: 'The order is not completed.', code: 'order_not_completed' },
      })),
    );
    const s = store();

    expect(await s.previewSettlement('o1', null)).toBe(false);

    expect(s.error()).toBe('The order is not completed.');
    expect(s.actualPlan()).toBeNull();
    expect(s.standardPlan()).toBeNull();
  });

  it('settles an order with the chosen method, clears the preview and reloads the order', async () => {
    const s = store();
    await s.previewSettlement('o1', null);

    const result = await s.settle('o1', 'actual_cost', null);

    expect(result?.valuation_method).toBe('actual_cost');
    expect(api['settle']).toHaveBeenCalledWith('o1', { valuation_method: 'actual_cost' });
    expect(s.actualPlan()).toBeNull();
    expect(api['getCostSheet']).toHaveBeenCalledTimes(1);
  });

  it('reports a failed settlement and keeps the preview', async () => {
    api['settle'] = vi.fn(() =>
      throwError(() => ({ error: { detail: 'Already settled.', code: 'order_already_settled' } })),
    );
    const s = store();
    await s.previewSettlement('o1', null);

    expect(await s.settle('o1', 'actual_cost', '2027-03-31')).toBeNull();

    expect(s.error()).toBe('Already settled.');
    expect(s.actualPlan()).not.toBeNull();
  });

  it('maintains the allocation rules', async () => {
    const s = store();

    await s.loadRules();
    expect(s.rules()).toHaveLength(2);

    expect(
      await s.saveRule({
        bom_id: 'b1',
        product_item_id: 'i2',
        product_type: 'co_product',
        allocation_method: 'physical_quantity',
        output_ratio_qty: 1,
        unit_sales_price: 0,
        further_processing_cost_unit: 0,
        selling_cost_unit: 0,
        physical_basis_unit: 2,
        fixed_percentage: null,
        is_active: true,
      }),
    ).toBe(true);
    expect(api['listRules']).toHaveBeenCalledTimes(2);

    expect(await s.deleteRule('r1')).toBe(true);
    expect(s.rules().map((r) => r.id)).toEqual(['r2']);
  });

  it('loads the variance report with the non-empty filters', async () => {
    const s = store();

    s.setFilters({ from: '2027-01-01', category: 'material', work_center_id: null });
    await s.loadVarianceReport();

    const filters = api['getVarianceReport']?.mock.calls[0]?.[0] as Record<string, unknown>;

    expect(filters).toMatchObject({ from: '2027-01-01', category: 'material' });
    expect(filters).not.toHaveProperty('work_center_id');
    expect(s.report()).not.toBeNull();
  });

  it('loads the WIP schedule with the year, the period end and the standard, and filters a department', async () => {
    const s = store();

    s.setFilters({
      standard: 'swiss_co_fer17',
      fiscal_year: 2027,
      to: '2027-12-31',
      item_id: 'ignored',
    });
    await s.loadWip();

    expect(api['getWipValuation']).toHaveBeenCalledWith({
      standard: 'swiss_co_fer17',
      fiscal_year: 2027,
      to: '2027-12-31',
    });
    expect(s.wipRows()).toHaveLength(2);
    expect(s.wipDepartments()).toEqual(['ASM', 'PNT']);

    s.setWipDepartment('PNT');
    expect(s.wipRows().map((r) => r.production_order_id)).toEqual(['b']);
    expect(s.wipTotals().valuation).toBe('5.0000');
  });

  it('exports a dataset with the filters of the page', async () => {
    const s = store();

    s.setFilters({ fiscal_year: 2027 });
    const blob = await s.exportReport('wip', 'csv');

    expect(blob).toBeInstanceOf(Blob);
    expect(api['exportReport']).toHaveBeenCalledWith(
      'wip',
      'csv',
      expect.objectContaining({ fiscal_year: 2027 }),
    );
  });

  it('loads the lookups and labels the items', async () => {
    const s = store();

    await s.loadLookups();

    expect(s.items()).toEqual([{ id: 'i1', code: 'BIKE', name: 'Bike' }]);
    expect(s.workCenters()[0]).toMatchObject({ id: 'w1', department: 'ASM' });
    expect(s.boms()[0]).toMatchObject({ id: 'b1', code: 'BOM-1' });
    expect(s.itemLabels()['i1']).toBe('BIKE · Bike');
  });

  it('leaves the lookups empty when they cannot be read', async () => {
    lookups['getMfgItems'] = vi.fn(() => throwError(() => new Error('x')));
    const s = store();

    await s.loadLookups();

    expect(s.items()).toEqual([]);
    expect(s.error()).toBeNull();
  });
});

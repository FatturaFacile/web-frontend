import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ManufacturingApiService,
  ManufacturingCostingApiService,
  MfcCostSheet,
  MfcNode,
  MfcSettlementPlan,
  MfcVarianceReport,
  MfcVersion,
  MfcWipSchedule,
  PermissionsService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { MfcOrderSheetComponent } from './mfc-order-sheet.component';
import { MfcRollupComponent } from './mfc-rollup.component';
import { MfcSettlementDrawerComponent } from './mfc-settlement-drawer.component';
import { MfcVarianceAnalysisComponent } from './mfc-variance-analysis.component';
import { MfcWipValuationComponent } from './mfc-wip-valuation.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};
const messageSpy = { success: vi.fn(), error: vi.fn() };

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
  items_count: 2,
  nodes_count: 4,
  total_standard_value: 250,
  calculated_at: null,
  frozen_at: null,
  frozen_by: null,
  created_at: null,
  ...over,
});

const node = (over: Partial<MfcNode> & { id: string }): MfcNode => ({
  root_item_id: 'root',
  parent_node_id: null,
  node_type: 'item',
  level: 0,
  sequence: 0,
  item_id: null,
  bom_id: null,
  routing_id: null,
  subcontracting_phase_id: null,
  cost_center_id: null,
  label: over.id,
  quantity_per_parent: 1,
  scrap_factor: 0,
  component_material_cost: 0,
  direct_labor_cost: 0,
  machine_run_and_setup_cost: 0,
  subcontracting_cost: 0,
  manufacturing_overhead_surcharge: 0,
  co_product_by_product_credit: 0,
  total_standard_unit_cost: 0,
  extended_cost: 0,
  ...over,
});

const tree: MfcNode[] = [
  node({
    id: 'bike',
    component_material_cost: 60,
    direct_labor_cost: 20,
    manufacturing_overhead_surcharge: 20,
    total_standard_unit_cost: 100,
  }),
  node({ id: 'wheel', parent_node_id: 'bike', level: 1, sequence: 1 }),
  node({ id: 'frame', parent_node_id: 'bike', level: 1, sequence: 2 }),
  node({ id: 'weld', parent_node_id: 'frame', level: 2, node_type: 'operation' }),
];

const sheet = (over: Partial<MfcCostSheet> = {}): MfcCostSheet => ({
  order: {
    id: 'o1',
    order_number: 'PO-1',
    status: 'completed',
    item_id: 'i1',
    item_code: 'BIKE',
    item_name: 'Bike',
    target_quantity: 10,
    completed_quantity: 10,
    scrapped_quantity: 0,
    uom: 'PCS',
  },
  ledger: {
    id: 'l1',
    status: 'wip_active',
    valuation_method: 'actual_cost',
    post_to_gl: true,
    standard_cost_rollup_version_id: null,
    settled_at: null,
    settled_finished_goods_value: 0,
    total_variance_amount: 0,
    co_product_allocated_cost: 5,
    by_product_scrap_credit: 2,
  },
  buckets: [
    { key: 'material', planned: 600, actual: 640, variance: 40 },
    { key: 'labor', planned: 200, actual: 190, variance: -10 },
    { key: 'machine', planned: 0, actual: 0, variance: 0 },
    { key: 'subcontracting', planned: 0, actual: 0, variance: 0 },
    { key: 'overhead', planned: 200, actual: 200, variance: 0 },
  ],
  wip_balance: 1030,
  planned_unit_cost: 100,
  actual_unit_cost: 103,
  waterfall: [
    { key: 'standard_cost', type: 'total', value: 1000 },
    { key: 'material_price_variance', type: 'delta', value: 40 },
    { key: 'labor_rate_variance', type: 'delta', value: -10 },
    { key: 'actual_cost', type: 'total', value: 1030 },
  ],
  settlement: {
    valuation_method: 'actual_cost',
    output_quantity: 10,
    wip_before: 1030,
    actual: {},
    standard_for_output: 1000,
    actual_unit_cost: 103,
    standard_unit_cost: 100,
    finished_goods_value: 1030,
    total_variance: 30,
    identity_holds: true,
    co_products: [
      { item_id: 'i2', quantity: 5, share_percentage: 20, allocated_cost: 200, unit_cost: 40 },
    ],
  },
  is_settled: false,
  ...over,
});

const plan = (method: 'actual_cost' | 'standard_cost', fg: string): MfcSettlementPlan => ({
  production_order_id: 'o1',
  order_number: 'PO-1',
  valuation_method: method,
  requested_method: method,
  output_quantity: '10',
  target_quantity: '10',
  actual: {},
  standard_for_output: '1000.0000',
  received_value: '0',
  wip_before: '1030.0000',
  residual_after_co_products: '830.0000',
  actual_unit_cost: '103.000000',
  standard_unit_cost: '100.000000',
  finished_goods_value: fg,
  total_variance: '30.0000',
  co_products: [],
  variance_lines: [],
  variance_totals: {},
  identity_holds: true,
  ledger_id: 'l1',
  journal_entry_id: null,
  preview: true,
});

const wip: MfcWipSchedule = {
  standard: 'italian_oic13_tuir',
  legal_basis: 'OIC 13 par. 18',
  rows: [
    {
      production_order_id: 'a',
      order_number: 'PO-A',
      item_code: 'BIKE',
      item_name: 'Bike',
      department_code: 'ASM',
      status: 'in_progress',
      wip_balance: '800.0000',
      direct_production_cost: '600.0000',
      absorbed_industrial_overhead: '150.0000',
      excluded_non_production_cost: '60.0000',
      production_cost: '750.0000',
      write_down: '10.0000',
      valuation: '740.0000',
    },
    {
      production_order_id: 'b',
      order_number: 'PO-B',
      item_code: 'WHL',
      item_name: 'Wheel',
      department_code: 'PNT',
      status: 'in_progress',
      wip_balance: '100.0000',
      direct_production_cost: '80.0000',
      absorbed_industrial_overhead: '10.0000',
      excluded_non_production_cost: '5.0000',
      production_cost: '90.0000',
      write_down: '0.0000',
      valuation: '90.0000',
    },
  ],
  totals: {
    direct_production_cost: '680.0000',
    absorbed_industrial_overhead: '160.0000',
    excluded_non_production_cost: '65.0000',
    production_cost: '840.0000',
    write_down: '10.0000',
    valuation: '830.0000',
    wip_balance: '900.0000',
  },
};

const report: MfcVarianceReport = {
  filters: {},
  kpis: {
    orders_count: '2',
    standard_cost: '1000.0000',
    actual_cost: '1030.0000',
    total_variance: '30.0000',
    unfavorable_variance: '40.0000',
    favorable_variance: '-10.0000',
    material_variance: '40.0000',
    conversion_variance: '-10.0000',
    wip_balance: '900.0000',
  },
  pareto: {
    category: [
      {
        key: 'material_price_variance',
        label: 'material_price_variance',
        value: '40.0000',
        cumulative_percentage: '80.00',
      },
      {
        key: 'labor_rate_variance',
        label: 'labor_rate_variance',
        value: '-10.0000',
        cumulative_percentage: '100.00',
      },
    ],
    work_center: [
      { key: 'w1', label: 'Assembly', value: '30.0000', cumulative_percentage: '100.00' },
    ],
    department: [],
    item: [],
  },
  waterfall: [
    { key: 'standard_cost', type: 'total', value: '1000.0000' },
    { key: 'material_price_variance', type: 'delta', value: '40.0000' },
    { key: 'actual_cost', type: 'total', value: '1030.0000' },
  ],
  orders: [
    {
      production_order_id: 'o1',
      order_number: 'PO-1',
      mfg_item_id: 'i1',
      department_code: 'ASM',
      settled_on: '2027-03-31',
      standard_cost_for_output: '1000.0000',
      actual_cost: '1030.0000',
      total_variance: '30.0000',
    },
  ],
  wip_schedule: wip,
};

describe('manufacturing costing pages', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let lookups: Record<string, ReturnType<typeof vi.fn>>;
  let modal: { confirm: ReturnType<typeof vi.fn> };
  let abilities: Record<string, boolean>;
  let currentSheet: MfcCostSheet;
  let currentVersions: MfcVersion[];

  beforeEach(() => {
    vi.clearAllMocks();
    abilities = {
      manufacturing_costing: true,
      manufacturing_costing_freeze: true,
      manufacturing_costing_settle: true,
    };
    currentSheet = sheet();
    currentVersions = [version()];
    modal = { confirm: vi.fn((options: { nzOnOk?: () => unknown }) => options.nzOnOk?.()) };
    api = {
      listVersions: vi.fn(() => of({ data: currentVersions, meta: { total: 1 } })),
      getTree: vi.fn(() => of({ data: tree })),
      runRollup: vi.fn(() => of({ data: version({ id: 'v9' }) })),
      freezeVersion: vi.fn(() => of({ data: version({ status: 'frozen_active' }) })),
      archiveVersion: vi.fn(() => of({ data: version({ status: 'archived' }) })),
      deleteVersion: vi.fn(() => of({ data: null })),
      getCostSheet: vi.fn(() => of({ data: currentSheet })),
      listEntries: vi.fn(() =>
        of({
          data: [
            {
              id: 'e1',
              entry_type: 'labor_time',
              posting_date: '2027-03-01',
              description: 'Assembly',
              standard_amount: 100,
              actual_amount: 95,
              wip_delta: 95,
              wip_balance_after: 95,
            },
          ],
        }),
      ),
      listVariances: vi.fn(() =>
        of({
          data: [
            {
              id: 'x1',
              scope: 'order',
              label: 'PO-1',
              line_reference: null,
              standard_cost_for_output: 1000,
              actual_cost: 1030,
              material_usage_variance: 0,
              material_price_variance: 40,
              scrap_yield_variance: 0,
              labor_efficiency_variance: 0,
              labor_rate_variance: -10,
              machine_efficiency_variance: 0,
              machine_rate_variance: 0,
              subcontracting_variance: 0,
              overhead_absorption_variance: 0,
              total_variance: 30,
            },
          ],
        }),
      ),
      listRules: vi.fn(() => of({ data: [] })),
      updateLedger: vi.fn(() => of({ data: {} })),
      postEntry: vi.fn(() => of({ data: {} })),
      previewSettlement: vi.fn(
        (_id: string, request: { valuation_method: 'actual_cost' | 'standard_cost' }) =>
          of({
            data: plan(
              request.valuation_method,
              request.valuation_method === 'actual_cost' ? '1030.0000' : '1000.0000',
            ),
          }),
      ),
      settle: vi.fn(() => of({ data: plan('actual_cost', '1030.0000') })),
      getWipValuation: vi.fn(() => of({ data: wip })),
      getVarianceReport: vi.fn(() => of({ data: report })),
      exportReport: vi.fn(() => of(new Blob(['x']))),
    };
    lookups = {
      getMfgItems: vi.fn(() =>
        of({ data: [{ id: 'i2', item_code: 'SCRAP', name: 'Scrap metal' }] }),
      ),
      getWorkCenters: vi.fn(() => of({ data: [] })),
      getBoms: vi.fn(() => of({ data: [] })),
    };
    URL.createObjectURL = vi.fn(() => 'blob:mfc');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'rollup', component: MfcRollupComponent },
          { path: 'wip', component: MfcWipValuationComponent },
          { path: 'variances', component: MfcVarianceAnalysisComponent },
          { path: 'orders/:orderId', component: MfcOrderSheetComponent },
          { path: 'orders', component: MfcOrderSheetComponent },
        ]),
        ManufacturingCostingStore,
        { provide: ManufacturingCostingApiService, useValue: api },
        { provide: ManufacturingApiService, useValue: lookups },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: NzModalService, useValue: modal },
        { provide: TranslateService, useValue: translateSpy },
        {
          provide: PermissionsService,
          useValue: { canWrite: (module: string) => abilities[module] ?? false },
        },
        provideNzIcons(icons),
      ],
    });
    TestBed.overrideComponent(MfcRollupComponent, {
      add: { providers: [{ provide: NzModalService, useValue: modal }] },
    });
    TestBed.overrideComponent(MfcSettlementDrawerComponent, {
      add: { providers: [{ provide: NzModalService, useValue: modal }] },
    });
  });

  afterEach(() => {
    document.body.querySelectorAll('.cdk-overlay-container').forEach((el) => el.replaceChildren());
  });

  describe('rollup explorer', () => {
    it('shows the version, its status and the cost tree with the first level open', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(api['listVersions']).toHaveBeenCalledTimes(1);
      expect(api['getTree']).toHaveBeenCalledWith('v1');
      expect(html.querySelector('[data-testid="mfc-version-status"]')?.textContent).toContain(
        'manufacturing.costing.enum.version_status.simulated',
      );
      expect(html.querySelectorAll('[data-testid^="mfc-node-"]').length).toBe(3);
      expect(html.querySelector('[data-testid="mfc-node-weld"]')).toBeNull();
    });

    it('expands the whole tree, with the operation nodes, and collapses it again', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      html.querySelector<HTMLButtonElement>('[data-testid="mfc-expand-all"]')?.click();
      harness.detectChanges();

      expect(html.querySelectorAll('[data-testid^="mfc-node-"]').length).toBe(4);
      expect(html.querySelector('[data-testid="mfc-node-weld"]')?.className).toContain('operation');

      html.querySelector<HTMLButtonElement>('[data-testid="mfc-collapse-all"]')?.click();
      harness.detectChanges();

      expect(html.querySelectorAll('[data-testid^="mfc-node-"]').length).toBe(1);
    });

    it('expands a single node from its toggle', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      html
        .querySelector('[data-testid="mfc-node-frame"]')
        ?.querySelector<HTMLButtonElement>('[data-testid="mfc-toggle"]')
        ?.click();
      harness.detectChanges();

      expect(html.querySelector('[data-testid="mfc-node-weld"]')).not.toBeNull();
    });

    it('shows the stacked cost composition of the root item', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-composition"]')).not.toBeNull();
      expect(html.querySelector('[data-testid="mfc-segment-material"]')).not.toBeNull();
      expect(html.querySelector('[data-testid="mfc-segment-subcontracting"]')).toBeNull();
    });

    it('offers the freeze action only for a simulated version and only to who has the ability', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-freeze"]')).not.toBeNull();
      expect(html.querySelector('[data-testid="mfc-archive"]')).toBeNull();

      html.querySelector<HTMLButtonElement>('[data-testid="mfc-freeze"]')?.click();

      await vi.waitFor(() =>
        expect(messageSpy.success).toHaveBeenCalledWith('manufacturing.costing.message.frozen'),
      );
      expect(modal.confirm).toHaveBeenCalledTimes(1);
      expect(api['freezeVersion']).toHaveBeenCalledWith('v1');
    });

    it('hides the freeze and archive actions from a user without the ability', async () => {
      abilities['manufacturing_costing_freeze'] = false;
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-freeze"]')).toBeNull();
      expect(html.querySelector('[data-testid="mfc-archive"]')).toBeNull();
      expect(html.querySelector('[data-testid="mfc-run"]')).not.toBeNull();
    });

    it('offers the archive action for a frozen version and no freeze', async () => {
      currentVersions = [version({ status: 'frozen_active' })];
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-freeze"]')).toBeNull();
      expect(html.querySelector('[data-testid="mfc-archive"]')).not.toBeNull();
      expect(html.querySelector('[data-testid="mfc-recalculate"]')).toBeNull();
    });

    it('hides the rollup form from a read-only user', async () => {
      abilities['manufacturing_costing'] = false;
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-rollup-form"]')).toBeNull();
      expect(html.querySelector('[data-testid="mfc-tree"]')).not.toBeNull();
    });

    it('shows the item path of a circular bill of materials when the rollup is refused', async () => {
      currentVersions = [];
      api['runRollup'] = vi.fn(() =>
        throwError(() => ({
          error: {
            detail: 'The bill of materials contains itself.',
            code: 'circular_bom',
            context: { path: 'BIKE → FRAME → BIKE' },
          },
        })),
      );
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/rollup', MfcRollupComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-no-version"]')).not.toBeNull();

      const type = (testId: string, value: string): void => {
        const input = html.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`);

        if (input !== null) {
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      };

      type('mfc-code', 'STD-1');
      type('mfc-name', 'Standard');
      harness.detectChanges();
      html.querySelector<HTMLButtonElement>('[data-testid="mfc-run"]')?.click();

      await vi.waitFor(() => {
        harness.detectChanges();
        expect(html.querySelector('[data-testid="mfc-error"]')).not.toBeNull();
      });

      expect(html.querySelector('[data-testid="mfc-error-path"]')?.textContent).toContain(
        'BIKE → FRAME → BIKE',
      );
    });
  });

  describe('order cost sheet', () => {
    it('shows planned against actual per bucket with the variance colored', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(api['getCostSheet']).toHaveBeenCalledWith('o1');
      expect(html.querySelectorAll('[data-testid="mfc-buckets"] tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])').length).toBe(5);
      expect(html.querySelector('[data-testid="mfc-bucket-material"] .unfavorable')).not.toBeNull();
      expect(html.querySelector('[data-testid="mfc-bucket-labor"] .favorable')).not.toBeNull();
      expect(
        html.querySelector('[data-testid="mfc-stats"]')?.querySelectorAll('nz-card').length,
      ).toBe(4);
      expect(html.querySelector('[data-testid="mfc-wip"]')?.textContent).toContain('1,030');
    });

    it('draws the waterfall from the standard cost to the actual cost', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelectorAll('[data-testid="mfc-waterfall"] g[data-tone]').length).toBe(4);
      expect(
        html
          .querySelector('[data-testid="mfc-wf-material_price_variance"]')
          ?.getAttribute('data-tone'),
      ).toBe('unfavorable');
      expect(
        html.querySelector('[data-testid="mfc-wf-labor_rate_variance"]')?.getAttribute('data-tone'),
      ).toBe('favorable');
    });

    it('lists the WIP ledger entries, the variance decomposition and the co-product allocation', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelectorAll('[data-testid="mfc-entry-row"]').length).toBe(1);
      // The variances and the allocation have their own tabs, rendered once opened.
      html.querySelectorAll<HTMLElement>('.ant-tabs-tab')[1]?.click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
      html.querySelectorAll<HTMLElement>('.ant-tabs-tab')[2]?.click();
      harness.detectChanges();
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();
      expect(html.querySelector('[data-testid="mfc-variance-order"]')).not.toBeNull();
      expect(html.querySelectorAll('[data-testid="mfc-co-row"]').length).toBe(1);
      expect(html.querySelector('[data-testid="mfc-co-row"]')?.textContent).toContain(
        'SCRAP · Scrap metal',
      );
    });

    it('offers the settlement of a completed order that is not settled', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      expect(
        (harness.routeNativeElement as HTMLElement).querySelector(
          '[data-testid="mfc-open-settlement"]',
        ),
      ).not.toBeNull();
    });

    it('offers no settlement for an order in progress or an order already settled', async () => {
      currentSheet = sheet({ order: { ...sheet().order, status: 'in_progress' } });
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelector('[data-testid="mfc-open-settlement"]')).toBeNull();

      currentSheet = sheet({ is_settled: true });
      await TestBed.inject(ManufacturingCostingStore).loadOrderDetail('o1');
      harness.detectChanges();

      expect(html.querySelector('[data-testid="mfc-open-settlement"]')).toBeNull();
      expect(html.querySelector('[data-testid="mfc-entry-form"]')).toBeNull();
    });

    it('lets a writer post a manual entry', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      expect(
        (harness.routeNativeElement as HTMLElement).querySelector('[data-testid="mfc-entry-form"]'),
      ).not.toBeNull();
    });

    it('hides the manual entry form from a read-only user', async () => {
      abilities['manufacturing_costing'] = false;
      const readOnly = await RouterTestingHarness.create();
      await readOnly.navigateByUrl('/orders/o1', MfcOrderSheetComponent);
      await readOnly.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      readOnly.detectChanges();

      expect(
        (readOnly.routeNativeElement as HTMLElement).querySelector(
          '[data-testid="mfc-entry-form"]',
        ),
      ).toBeNull();
    });
  });

  describe('settlement drawer', () => {
    const open = async () => {
      const fixture = TestBed.createComponent(MfcSettlementDrawerComponent);

      fixture.componentRef.setInput('orderId', 'o1');
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      fixture.detectChanges();

      return fixture;
    };

    const query = (selector: string): HTMLElement | null =>
      document.body.querySelector<HTMLElement>(selector);

    const preview = async (fixture: Awaited<ReturnType<typeof open>>): Promise<void> => {
      query('[data-testid="mfc-preview"]')?.click();

      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(query('[data-testid="mfc-comparison"]')).not.toBeNull();
      });
    };

    it('previews the settlement with actual and standard valuation side by side', async () => {
      const fixture = await open();

      await preview(fixture);

      expect(api['previewSettlement']).toHaveBeenCalledTimes(2);
      expect(query('[data-testid="mfc-compare-finished_goods_value"]')?.textContent).toContain(
        '1,030',
      );
      expect(query('[data-testid="mfc-compare-finished_goods_value"]')?.textContent).toContain(
        '1,000',
      );
      expect(document.body.querySelectorAll('[data-testid^="mfc-compare-"]').length).toBe(6);
    });

    it('settles the order after the confirmation when the user has the settle ability', async () => {
      const fixture = await open();
      const settled = vi.fn();

      fixture.componentInstance.settled.subscribe(settled);
      await preview(fixture);

      query('[data-testid="mfc-settle"]')?.click();

      await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1));
      expect(modal.confirm).toHaveBeenCalledTimes(1);
      expect(api['settle']).toHaveBeenCalledWith('o1', { valuation_method: 'actual_cost' });
      expect(messageSpy.success).toHaveBeenCalledWith('manufacturing.costing.message.settled');
    });

    it('has no settle button for a user without the settle ability', async () => {
      abilities['manufacturing_costing_settle'] = false;
      const fixture = await open();

      await preview(fixture);

      expect(query('[data-testid="mfc-comparison"]')).not.toBeNull();
      expect(query('[data-testid="mfc-settle"]')).toBeNull();
    });

    it('warns when the standard cost plus the variances is not the actual cost', async () => {
      api['previewSettlement'] = vi.fn(
        (_id: string, request: { valuation_method: 'actual_cost' | 'standard_cost' }) =>
          of({ data: { ...plan(request.valuation_method, '1000.0000'), identity_holds: false } }),
      );
      const fixture = await open();

      await preview(fixture);

      expect(query('[data-testid="mfc-identity-warning"]')).not.toBeNull();
    });
  });

  describe('WIP valuation', () => {
    it('shows the statutory schedule with the excluded non-production cost in its own column', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/wip', MfcWipValuationComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(api['getWipValuation']).toHaveBeenCalledTimes(1);
      expect(html.querySelectorAll('[data-testid="mfc-wip-row"]').length).toBe(2);
      expect(html.querySelectorAll('[data-testid="mfc-wip-table"] th.excluded').length).toBe(1);
      expect(html.querySelectorAll('[data-testid="mfc-wip-row"] td.excluded').length).toBe(2);
      expect(html.querySelector('[data-testid="mfc-wip-basis"]')?.textContent).toContain(
        'OIC 13 par. 18',
      );
      expect(html.querySelector('[data-testid="mfc-wip-valuation"]')?.textContent).toContain(
        '830.00',
      );
    });

    it('reloads the schedule when the standard changes and filters a department in the page', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/wip', MfcWipValuationComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const store = TestBed.inject(ManufacturingCostingStore);
      store.setWipDepartment('PNT');
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(html.querySelectorAll('[data-testid="mfc-wip-row"]').length).toBe(1);
      expect(html.querySelector('[data-testid="mfc-wip-valuation"]')?.textContent).toContain(
        '90.00',
      );
    });

    it('exports the schedule in the four formats', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/wip', MfcWipValuationComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      for (const format of ['csv', 'xlsx', 'pdf', 'json']) {
        expect(html.querySelector(`[data-testid="mfc-export-${format}"]`)).not.toBeNull();
      }

      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      html.querySelector<HTMLButtonElement>('[data-testid="mfc-export-xlsx"]')?.click();

      await vi.waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
      expect(api['exportReport']).toHaveBeenCalledWith('wip', 'xlsx', expect.any(Object));
      clickSpy.mockRestore();
    });
  });

  describe('variance analysis', () => {
    it('shows the four KPI cards, the Pareto chart and the settled orders', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/variances', MfcVarianceAnalysisComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      expect(api['getVarianceReport']).toHaveBeenCalledTimes(1);
      expect(html.querySelectorAll('[data-testid="mfc-kpis"] nz-card').length).toBe(4);
      expect(html.querySelectorAll('[data-testid^="mfc-pareto-bar-"]').length).toBe(2);
      expect(html.querySelectorAll('[data-testid="mfc-va-order-row"]').length).toBe(1);
      expect(html.querySelector('[data-testid="mfc-waterfall"]')).not.toBeNull();
    });

    it('picks a Pareto bar and shows its figures', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/variances', MfcVarianceAnalysisComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      const html = harness.routeNativeElement as HTMLElement;
      html
        .querySelector('[data-testid="mfc-pareto-bar-material_price_variance"]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      harness.detectChanges();

      expect(html.querySelector('[data-testid="mfc-pareto-picked"]')?.textContent).toContain('80');
    });

    it('reloads the report with the filters when they are applied', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/variances', MfcVarianceAnalysisComponent);
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
      harness.detectChanges();

      TestBed.inject(ManufacturingCostingStore).setFilters({ category: 'material' });
      (harness.routeNativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="mfc-va-apply"]')
        ?.click();

      await vi.waitFor(() => expect(api['getVarianceReport']).toHaveBeenCalledTimes(2));
      expect(api['getVarianceReport']?.mock.calls[1]?.[0]).toMatchObject({ category: 'material' });
    });
  });
});

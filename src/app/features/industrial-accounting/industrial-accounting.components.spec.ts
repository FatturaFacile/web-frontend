import { Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IaBabMatrix,
  IaRun,
  IaVariances,
  IndustrialAccountingApiService,
  PermissionsService,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import { IaAbcCostingComponent } from './ia-abc-costing.component';
import { IaBabMatrixComponent } from './ia-bab-matrix.component';
import { IaChartComponent } from './ia-chart.component';
import { IaVariancesComponent } from './ia-variances.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';

@Component({ selector: 'app-ia-chart', template: '<div data-testid="ia-chart-stub"></div>' })
class ChartStubComponent {
  readonly option = input<unknown>(null);
  readonly label = input<string>('');
}

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};
const messageSpy = { success: vi.fn(), error: vi.fn() };

const run: IaRun = {
  id: 'run-1',
  period_year: 2027,
  period_month: 1,
  accounting_standard: 'IT_OIC13',
  allocation_method: 'STEP_DOWN',
  status: 'SIMULATED',
  step_down_allocations: { transfers: [], unallocated: 0 },
  kalkulatorische_adjustments: null,
  analytical_journal_entries_count: 3,
  closed_at: null,
};

const matrix: IaBabMatrix = {
  run,
  columns: [
    { cost_center_id: 'm', code: 'M', name: 'Maintenance', category: 'AuxiliaryService' },
    { cost_center_id: 'p', code: 'P1', name: 'Press 1', category: 'ProductionDirect' },
  ],
  rows: [
    { key: 'primary_fixed', values: { m: 1000, p: 2000 } },
    { key: 'secondary_ceded', values: { m: -1000, p: 0 } },
    { key: 'total', values: { m: 0, p: 2750 } },
  ],
  transfers: [],
};

const variances: IaVariances = {
  run_id: 'run-1',
  period_year: 2027,
  period_month: 1,
  accounting_standard: 'IT_OIC13',
  totals: { price: -1250, efficiency: 100, volume: 400, total: -750 },
  centers: [
    {
      cost_center_id: 'p',
      code: 'P1',
      name: 'Press 1',
      actual_hours: 800,
      standard_hours_allowed: 780,
      capacity_normal_hours: 1000,
      actual_hourly_rate: 3.4375,
      standard_hourly_rate: 5,
      price_variance: -1250,
      efficiency_variance: 100,
      volume_absorption_variance: 400,
      total_variance: -750,
      favorable: true,
    },
  ],
};

describe('industrial accounting pages', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let canWrite: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    canWrite = true;
    api = {
      listCostCenters: vi.fn(() => of({ data: [] })),
      listRuns: vi.fn(() => of({ data: [run] })),
      getMatrix: vi.fn(() => of({ data: matrix })),
      simulate: vi.fn(() => of({ data: run })),
      closePeriod: vi.fn(() => of({ data: { ...run, status: 'CLOSED' } })),
      getJournal: vi.fn(() => of({ data: [] })),
      getVariances: vi.fn(() => of({ data: variances })),
      listPools: vi.fn(() =>
        of({
          data: [
            {
              id: 'p1',
              code: 'SETUP',
              name: 'Set-ups',
              activity_type: 'MachineSetup',
              total_activity_cost: 500,
              total_driver_volume: 5,
              calculated_rate_per_driver_unit: 100,
            },
          ],
        }),
      ),
      listCalculations: vi.fn(() => of({ data: [] })),
      computeAbc: vi.fn(() =>
        of({
          data: [
            {
              calculation: {
                id: 'c1',
                lot_number: 'LOT-B',
                traditional_unit_cost: 23,
                unit_industrial_cost: 63,
                unit_full_cost: 68,
                contribution_margin_1: 150,
                contribution_margin_2: 130,
                contribution_margin_3: -330,
                is_low_volume_margin_erosion: true,
              },
              detail: {},
            },
          ],
        }),
      ),
      getContributionMargin: vi.fn(() => of({ data: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'bab', component: IaBabMatrixComponent },
          { path: 'variances', component: IaVariancesComponent },
          { path: 'abc', component: IaAbcCostingComponent },
        ]),
        IndustrialAccountingStore,
        { provide: IndustrialAccountingApiService, useValue: api },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: NzModalService, useValue: { confirm: vi.fn() } },
        { provide: TranslateService, useValue: translateSpy },
        { provide: PermissionsService, useValue: { canWrite: () => canWrite } },
        provideNzIcons(icons),
      ],
    });
    TestBed.overrideComponent(IaVariancesComponent, {
      remove: { imports: [IaChartComponent] },
      add: { imports: [ChartStubComponent] },
    });
  });

  it('shows the BAB sheet with a column per cost center and the outflows of the service center negative', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bab', IaBabMatrixComponent);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    const html = harness.routeNativeElement as HTMLElement;
    expect(api['listRuns']).toHaveBeenCalledTimes(1);
    expect(html.querySelector('[data-testid="ia-bab-table"]')).not.toBeNull();
    expect(html.querySelectorAll('[data-testid^="ia-row-"]').length).toBe(11);
    expect(html.querySelector('[data-testid="ia-row-secondary_ceded"] .neg')).not.toBeNull();
    expect(html.querySelector('[data-testid="ia-run"]')?.textContent).toContain(
      'ica.status.SIMULATED',
    );
  });

  it('simulates a BAB run from the toolbar', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bab', IaBabMatrixComponent);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    (harness.routeNativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="ia-simulate"]')
      ?.click();
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(api['simulate']).toHaveBeenCalledTimes(1);
    expect(messageSpy.success).toHaveBeenCalledWith('ica.message.simulated');
  });

  it('hides the simulate and close actions from a read-only user', async () => {
    canWrite = false;
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bab', IaBabMatrixComponent);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    const html = harness.routeNativeElement as HTMLElement;
    expect(html.querySelector('[data-testid="ia-simulate"]')).toBeNull();
    expect(html.querySelector('[data-testid="ia-close"]')).toBeNull();
    expect(html.querySelector('[data-testid="ia-journal"]')).not.toBeNull();
  });

  it('shows the three variances as KPI cards and one table row per production center', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/variances', IaVariancesComponent);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    const html = harness.routeNativeElement as HTMLElement;
    expect(api['getVariances']).toHaveBeenCalledTimes(1);
    expect(html.querySelectorAll('[data-testid="ia-kpis"] nz-card').length).toBe(4);
    expect(html.querySelectorAll('[data-testid="ia-var-row"]').length).toBe(1);
    expect(html.querySelector('[data-testid="ia-chart-stub"]')).not.toBeNull();
    expect(html.querySelector('[data-testid="ia-var-row"] .favorable')).not.toBeNull();
  });

  it('computes the ABC cost of a batch and flags the margin eroding one', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/abc', IaAbcCostingComponent);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    const html = harness.routeNativeElement as HTMLElement;
    expect(html.querySelectorAll('[data-testid="ia-pool-row"]').length).toBe(1);

    // The costing form lives in the second tab, rendered only once the tab is opened.
    html.querySelectorAll<HTMLElement>('.ant-tabs-tab')[1]?.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    html.querySelector<HTMLButtonElement>('[data-testid="ia-compute-sim"]')?.click();
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    harness.detectChanges();

    expect(api['computeAbc']).toHaveBeenCalledTimes(1);
    expect(api['computeAbc']?.mock.calls[0]?.[2]).toBe(false);
    expect(html.querySelectorAll('[data-testid="ia-abc-row"]').length).toBe(1);
    expect(html.querySelector('[data-testid="ia-erosion"]')).not.toBeNull();
  });
});

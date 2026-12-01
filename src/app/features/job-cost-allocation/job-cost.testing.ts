import {
  JobCostEnvelope,
  JobCostLineFigures,
  JobCostPool,
  JobCostPreview,
  JobCostPreviewJob,
  JobCostPreviewPool,
  JobCostRun,
  JobCostSankey,
  JobCostStatementLines,
} from '@core';
import { Observable, of } from 'rxjs';

/** Test fixtures of the job cost allocation specs. */
export const envelope = <T>(data: T): Observable<JobCostEnvelope<T>> =>
  of({ success: true, message: 'ok', data });

export const figures = (
  standard: string,
  actual: string,
  variance: string,
  variancePct: string | null = null,
): JobCostLineFigures => ({ standard, actual, variance, variance_pct: variancePct });

export function statementLines(
  overrides: Partial<JobCostStatementLines> = {},
): JobCostStatementLines {
  return {
    revenue: figures('1000.00', '1100.00', '100.00', '10.00'),
    direct_materials: figures('200.00', '250.00', '50.00', '25.00'),
    direct_labor: figures('300.00', '280.00', '-20.00', '-6.67'),
    subcontracting: figures('100.00', '100.00', '0.00', '0.00'),
    indirect_labor: figures('50.00', '60.00', '10.00', '20.00'),
    industrial_overhead: figures('50.00', '40.00', '-10.00', '-20.00'),
    general_admin: figures('100.00', '110.00', '10.00', '10.00'),
    first_margin: figures('400.00', '470.00', '70.00', '17.50'),
    second_margin: figures('300.00', '370.00', '70.00', '23.33'),
    third_margin: figures('200.00', '260.00', '60.00', '30.00'),
    margin_pct: {
      first_margin: { standard: '40.00', actual: '42.73' },
      second_margin: { standard: '30.00', actual: '33.64' },
      third_margin: { standard: '20.00', actual: '23.64' },
    },
    ...overrides,
  };
}

export const previewJob = (id: string, number = `J-${id}`): JobCostPreviewJob => ({
  id,
  number,
  name: `Job ${id}`,
  customer_id: null,
  project_manager_id: null,
  status: 'active',
  type: null,
  progress_percentage: '50.0000',
  allocated: { indirect_labor: '0.00', industrial_overhead: '0.00', general_admin: '0.00' },
  standard: null,
  actual: null,
});

export const previewPool = (overrides: Partial<JobCostPreviewPool> = {}): JobCostPreviewPool => ({
  pool_id: 'p1',
  code: 'WORKSHOP',
  name: 'Workshop overhead',
  cost_tier: 'industrial_overhead',
  posting_type: 'industrial_overhead',
  driver_type: 'direct_labor_hours',
  used_fallback_driver: false,
  manual_bases: false,
  pool_amount: '1000.00',
  allocated_amount: '1000.00',
  bases: { j1: '60', j2: '40' },
  weights: { j1: '60.000000', j2: '40.000000' },
  amounts: { j1: '600.00', j2: '400.00' },
  warnings: [],
  ...overrides,
});

export const sankeyFixture = (): JobCostSankey => ({
  nodes: [
    {
      id: 'pool:p1',
      type: 'pool',
      label: 'Workshop',
      label_key: null,
      tier: 'industrial_overhead',
    },
    {
      id: 'pool:ind',
      type: 'pool',
      label: null,
      label_key: 'JOBCOST.V.POOL.INDIRECT_LABOR',
      tier: null,
    },
    {
      id: 'driver:hours',
      type: 'driver',
      label: null,
      label_key: 'JOBCOST.V.DRIVER.direct_labor_hours',
      tier: null,
    },
    { id: 'job:j1', type: 'job', label: 'J-1 Alpha', label_key: null, tier: null },
    { id: 'job:j2', type: 'job', label: 'J-2 Beta', label_key: null, tier: null },
    { id: 'job:j3', type: 'job', label: 'J-3 Gamma', label_key: null, tier: null },
  ],
  links: [
    { source: 'pool:p1', target: 'driver:hours', value: '100.00' },
    { source: 'pool:ind', target: 'driver:hours', value: '50.00' },
    { source: 'driver:hours', target: 'job:j1', value: '90.00' },
    { source: 'driver:hours', target: 'job:j2', value: '60.00' },
    { source: 'driver:hours', target: 'job:j3', value: '0.00' },
  ],
});

export function previewFixture(overrides: Partial<JobCostPreview> = {}): JobCostPreview {
  return {
    period: { year: 2026, month: 3 },
    totals: {
      pool_amount: '1000.00',
      indirect_labor_amount: '500.00',
      allocated_amount: '1500.00',
      indirect_hours: '40.00',
      jobs: 2,
    },
    warnings: ['no_eligible_jobs'],
    jobs: [previewJob('j1'), previewJob('j2')],
    pools: [
      previewPool(),
      previewPool({
        pool_id: null,
        code: 'INDIRECT_LABOR',
        name: null,
        cost_tier: null,
        posting_type: 'indirect_labor',
        pool_amount: '500.00',
        allocated_amount: '500.00',
        warnings: ['overbooked_hours'],
      }),
    ],
    reconciliation: [
      {
        employee_id: 'e1',
        department_id: null,
        payroll_hours: '160.00',
        direct_hours: '120.00',
        indirect_hours: '40.00',
        overbooked_hours: '0.00',
        hourly_cost_rate: '25.00',
        indirect_cost: '1000.00',
      },
    ],
    sankey: sankeyFixture(),
    ...overrides,
  };
}

export function runFixture(overrides: Partial<JobCostRun> = {}): JobCostRun {
  return {
    id: 'r1',
    period_year: 2026,
    period_month: 3,
    status: 'draft_simulation',
    total_pool_amount: '1000.00',
    total_indirect_labor_amount: '500.00',
    total_allocated_amount: '1500.00',
    total_indirect_hours: '40.00',
    jobs_count: 2,
    journal_reference: null,
    reversal_reference: null,
    reversal_reason: null,
    notes: null,
    simulated_at: '2026-03-31T10:00:00+00:00',
    consolidated_at: null,
    reversed_at: null,
    preview: previewFixture(),
    ...overrides,
  };
}

export function poolFixture(overrides: Partial<JobCostPool> = {}): JobCostPool {
  return {
    id: 'pool-1',
    code: 'WORKSHOP',
    name: 'Workshop overhead',
    description: null,
    cost_tier: 'industrial_overhead',
    driver_type: 'machine_hours',
    driver_is_manual: true,
    fallback_driver_type: 'direct_labor_hours',
    source_account_codes: ['6100*', '6200'],
    source_cost_center_ids: [],
    eligibility_filters: {},
    is_active: true,
    ...overrides,
  };
}

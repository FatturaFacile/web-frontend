/**
 * Job cost allocation and three level full costing (Mod 204): contract of the `/api/v1/job-cost-allocation` endpoints. Money and hour values are decimal
 * STRINGS ("1234.50") computed by the API; the client only formats them for display. Every label comes from the API dictionary (`JOBCOST.*` keys).
 */

// --- Enumerations (string values of the API) ---

/** `industrial_overhead`: technical / industrial overhead (2nd margin); `general_admin`: general and administrative overhead (3rd margin). */
export const JOBCOST_COST_TIERS = ['industrial_overhead', 'general_admin'] as const;
export type JobCostTier = (typeof JOBCOST_COST_TIERS)[number];

export const JOBCOST_DRIVER_TYPES = [
  'direct_labor_hours',
  'machine_hours',
  'direct_material_cost',
  'accrued_job_revenue',
  'production_value',
  'workshop_square_meters',
  'custom_weight_percentage',
] as const;
export type JobCostDriverType = (typeof JOBCOST_DRIVER_TYPES)[number];

/** Allocation keys whose bases are typed in by the controller for every period (the others are derived from the ledgers). */
export const JOBCOST_MANUAL_DRIVERS: readonly JobCostDriverType[] = [
  'machine_hours',
  'workshop_square_meters',
  'custom_weight_percentage',
];

export const JOBCOST_RUN_STATUSES = ['draft_simulation', 'consolidated', 'reversed'] as const;
export type JobCostRunStatus = (typeof JOBCOST_RUN_STATUSES)[number];

export const JOBCOST_WIP_FORMATS = ['csv', 'xlsx', 'json'] as const;
export type JobCostWipFormat = (typeof JOBCOST_WIP_FORMATS)[number];

export type JobCostWipFramework = 'oic_23' | 'swiss_gaap_fer_22';

export type JobCostSankeyNodeType = 'pool' | 'driver' | 'job';

// --- Envelope ---

export interface JobCostPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface JobCostEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: JobCostPageMeta;
}

// --- Lookups and jobs ---

export interface JobCostCostCenter {
  id: string;
  code: string;
  name: string;
}

export interface JobCostDriverOption {
  value: JobCostDriverType;
  is_manual: boolean;
}

export interface JobCostLookups {
  cost_centers: JobCostCostCenter[];
  drivers: JobCostDriverOption[];
  cost_tiers: JobCostTier[];
}

export interface JobCostJob {
  id: string;
  number: string;
  name: string;
  customer_id: string | null;
  project_manager_id: string | null;
  status: string | null;
  type: string | null;
}

// --- Pools ---

export interface JobCostEligibilityFilters {
  project_types?: string[];
  statuses?: string[];
  excluded_project_ids?: string[];
}

export interface JobCostPool {
  id: string;
  code: string;
  name: string;
  description: string | null;
  cost_tier: JobCostTier;
  driver_type: JobCostDriverType;
  driver_is_manual: boolean;
  fallback_driver_type: JobCostDriverType | null;
  source_account_codes: string[];
  source_cost_center_ids: string[];
  eligibility_filters: JobCostEligibilityFilters;
  is_active: boolean;
}

export interface JobCostPoolPayload {
  code: string;
  name: string;
  description: string | null;
  cost_tier: JobCostTier;
  driver_type: JobCostDriverType;
  fallback_driver_type: JobCostDriverType | null;
  source_account_codes: string[];
  source_cost_center_ids: string[];
  eligibility_filters: JobCostEligibilityFilters;
  is_active: boolean;
}

export interface JobCostPoolFilters {
  cost_tier?: JobCostTier;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface JobCostDriverWeight {
  project_id: string;
  raw_base_value: string;
  weight_percentage: string;
}

export interface JobCostDriverBasePayload {
  project_id: string;
  raw_base_value: string;
}

export interface JobCostWeightsPayload {
  year: number;
  month: number;
  bases: JobCostDriverBasePayload[];
}

export interface JobCostWeightsResult {
  weights: JobCostDriverWeight[];
  total_percentage: string;
  is_normalised: boolean;
}

// --- Runs ---

export interface JobCostMargins {
  revenue: string | null;
  direct_materials: string | null;
  direct_labor: string | null;
  subcontracting: string | null;
  direct_costs: string | null;
  first_margin: string | null;
  indirect_labor: string | null;
  industrial_overhead: string | null;
  second_margin: string | null;
  general_admin: string | null;
  third_margin: string | null;
  first_margin_pct: string | null;
  second_margin_pct: string | null;
  third_margin_pct: string | null;
}

export interface JobCostPreviewJob extends JobCostJob {
  progress_percentage: string;
  allocated: {
    indirect_labor: string;
    industrial_overhead: string;
    general_admin: string;
  };
  standard: JobCostMargins | null;
  actual: JobCostMargins | null;
}

export interface JobCostPreviewPool {
  /** `null` for the indirect labour entry (code `INDIRECT_LABOR`). */
  pool_id: string | null;
  code: string;
  name: string | null;
  cost_tier: JobCostTier | null;
  posting_type: string;
  driver_type: JobCostDriverType;
  used_fallback_driver: boolean;
  manual_bases: boolean;
  pool_amount: string;
  allocated_amount: string;
  bases: Record<string, string>;
  weights: Record<string, string>;
  amounts: Record<string, string>;
  warnings: string[];
}

export interface JobCostReconciliationLine {
  employee_id: string;
  department_id: string | null;
  payroll_hours: string;
  direct_hours: string;
  indirect_hours: string;
  overbooked_hours: string;
  hourly_cost_rate: string;
  indirect_cost: string;
}

export interface JobCostSankeyNode {
  id: string;
  type: JobCostSankeyNodeType;
  label: string | null;
  label_key: string | null;
  tier: JobCostTier | null;
}

export interface JobCostSankeyLink {
  source: string;
  target: string;
  value: string;
}

export interface JobCostSankey {
  nodes: JobCostSankeyNode[];
  links: JobCostSankeyLink[];
}

export interface JobCostPreview {
  period: { year: number; month: number };
  totals: {
    pool_amount: string;
    indirect_labor_amount: string;
    allocated_amount: string;
    indirect_hours: string;
    jobs: number;
  };
  warnings: string[];
  jobs: JobCostPreviewJob[];
  pools: JobCostPreviewPool[];
  reconciliation: JobCostReconciliationLine[];
  sankey: JobCostSankey;
}

export interface JobCostRun {
  id: string;
  period_year: number;
  period_month: number;
  status: JobCostRunStatus;
  total_pool_amount: string;
  total_indirect_labor_amount: string;
  total_allocated_amount: string;
  total_indirect_hours: string;
  jobs_count: number;
  journal_reference: string | null;
  reversal_reference: string | null;
  reversal_reason: string | null;
  notes: string | null;
  simulated_at: string | null;
  consolidated_at: string | null;
  reversed_at: string | null;
  preview?: JobCostPreview | null;
}

export interface JobCostRunFilters {
  run_status?: JobCostRunStatus;
  year?: number;
  month?: number;
  page?: number;
  per_page?: number;
}

export interface JobCostSimulatePayload {
  year: number;
  month: number;
  notes?: string | null;
}

export interface JobCostRunPreviewResponse {
  run_id: string;
  status: JobCostRunStatus;
  preview: JobCostPreview;
}

// --- Three level income statement ---

export const JOBCOST_STATEMENT_LINES = [
  'revenue',
  'direct_materials',
  'direct_labor',
  'subcontracting',
  'indirect_labor',
  'industrial_overhead',
  'general_admin',
  'first_margin',
  'second_margin',
  'third_margin',
] as const;
export type JobCostStatementLine = (typeof JOBCOST_STATEMENT_LINES)[number];

export interface JobCostLineFigures {
  standard: string;
  actual: string;
  variance: string;
  variance_pct: string | null;
}

export interface JobCostMarginPctFigures {
  standard: string | null;
  actual: string | null;
}

export type JobCostStatementLines = Record<JobCostStatementLine, JobCostLineFigures> & {
  margin_pct: Record<'first_margin' | 'second_margin' | 'third_margin', JobCostMarginPctFigures>;
};

export interface JobCostStatementRow {
  project_id: string;
  project_number: string;
  project_name: string;
  customer_id: string | null;
  project_manager_id: string | null;
  status: string | null;
  lines: JobCostStatementLines;
}

export interface JobCostStatement {
  period: { from: string; to: string };
  rows: JobCostStatementRow[];
  totals: JobCostStatementLines;
}

export interface JobCostStatementFilters {
  period_from?: string;
  period_to?: string;
  project_id?: string;
  customer_id?: string;
  project_manager_id?: string;
  status?: string;
}

export interface JobCostWipRow {
  project_number: string | null;
  project_name: string | null;
  status: string | null;
  progress_percentage: string | null;
  revenue: string | null;
  direct_materials: string | null;
  direct_labor: string | null;
  subcontracting: string | null;
  indirect_labor: string | null;
  industrial_overhead: string | null;
  general_admin: string | null;
  wip_valuation: string | null;
}

export interface JobCostWipValuation {
  year: number;
  framework: JobCostWipFramework | null;
  rows: JobCostWipRow[];
  totals: { wip_valuation: string; general_admin: string };
}

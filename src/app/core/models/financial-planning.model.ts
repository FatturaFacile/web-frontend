/**
 * Strategic financial planning (Mod 228, issue #474): multi-year three statement plans, scenarios, CFO drivers, liquidity stress tests and
 * DSCR / Art. 725 CO / Art. 2086 c.c. monitoring: `/api/v1/financial-plans`. Amounts are JSON numbers with two decimals, months `YYYY-MM`.
 */

export type SfpJurisdiction = 'IT_OIC' | 'CH_FER';
export type SfpOpeningSource = 'ledger' | 'manual';
export type SfpScenarioKind = 'base' | 'optimistic' | 'stress' | 'custom';
export type SfpStatus = 'green' | 'amber' | 'red';
export type SfpDriverUnit = 'amount' | 'pct' | 'days' | 'months' | 'bps' | 'flag';
export type SfpAmortization = 'french' | 'italian' | 'bullet';
export type SfpBenchmark = 'fixed' | 'euribor' | 'saron';
export type SfpComparator = 'min' | 'max';
export type SfpStatementKind = 'income' | 'balance' | 'cashflow' | 'debt';
export type SfpTornadoMetric = 'ending_cash' | 'min_dscr_12m' | 'total_ebitda';
export type SfpPlanStatus = 'draft' | 'active' | 'archived';
export type SfpExportKind = 'excel' | 'pdf';

export const SFP_OPENING_FIELDS = [
  'cash',
  'receivables',
  'inventory',
  'vat_credit',
  'fixed_assets_net',
  'overdraft',
  'payables',
  'vat_payable',
  'tax_payable',
  'provision',
  'term_debt',
  'share_capital',
  'legal_reserves',
  'current_result',
  'ltm_revenue',
  'ltm_cogs',
  'ltm_personnel',
  'ltm_opex',
  'overdue_fiscal_social_debt',
  'credit_line_limit',
  'legal_minimum_capital',
  'nol_opening',
] as const;
export type SfpOpeningField = (typeof SFP_OPENING_FIELDS)[number];

export const SFP_TORNADO_METRICS: readonly SfpTornadoMetric[] = ['ending_cash', 'min_dscr_12m', 'total_ebitda'];

export interface SfpEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface SfpPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface SfpPage<T> extends SfpEnvelope<T[], SfpPageMeta> {
  meta: SfpPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `sfp.error.<code>` when the text exists. */
export interface SfpProblem {
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

// --- Meta ---

export interface SfpDriverDefinition {
  group: string;
  unit: SfpDriverUnit;
  min: number;
  max: number;
  step: number;
  time_varying: boolean;
}

export interface SfpMeta {
  drivers: Record<string, SfpDriverDefinition>;
  jurisdictions: SfpJurisdiction[];
  amortization_types: SfpAmortization[];
  benchmarks: SfpBenchmark[];
  covenant_codes: string[];
  default_covenants: SfpCovenantThreshold[];
  sensitivity_shocks: Record<string, number>;
  horizon_months: { min: number; max: number; default: number };
  monte_carlo: { min_iterations: number; max_iterations: number; default_iterations: number };
}

// --- Plan ---

export interface SfpRevenueMix {
  category: string;
  share_pct: number;
  volume_growth_delta_pct: number;
  price_index_delta_pct: number;
}

export interface SfpOverride {
  driver_key: string;
  value: number;
  month_from?: number | null;
  month_to?: number | null;
}

export interface SfpScenario {
  id: string;
  plan_id: string;
  kind: SfpScenarioKind;
  name: string | null;
  sort_order: number;
  revenue_mix: SfpRevenueMix[];
  drivers: Record<string, number>;
  overrides: SfpOverride[];
}

export interface SfpHeadcountLine {
  id?: string;
  role: string;
  headcount: number;
  gross_annual_salary: number;
  start_month: number;
  end_month?: number | null;
}

export interface SfpCapexItem {
  id?: string;
  category: string;
  amount: number;
  month: number;
  useful_life_months: number;
  depreciation_start_month?: number | null;
}

export interface SfpDebtFacility {
  id?: string;
  name: string;
  principal: number;
  start_month: number;
  duration_months: number;
  amortization: SfpAmortization;
  benchmark: SfpBenchmark;
  fixed_rate_pct?: number | null;
  spread_bps?: number | null;
}

export interface SfpCovenantThreshold {
  id?: string;
  code: string;
  comparator: SfpComparator;
  threshold: number;
  warning_margin: number;
  is_active: boolean;
}

export type SfpOpening = Partial<Record<SfpOpeningField, number | null>>;

export interface SfpPlanSummary {
  id: string;
  name: string;
  description: string | null;
  jurisdiction: SfpJurisdiction;
  currency: string;
  fx_chf_eur: number | null;
  horizon_months: number;
  start_month: string;
  status: SfpPlanStatus;
  opening_source: SfpOpeningSource;
  opening_as_of: string | null;
  scenarios_count?: number;
  created_at: string | null;
}

export interface SfpPlan extends SfpPlanSummary {
  opening: SfpOpening;
  scenarios: SfpScenario[];
  headcount: SfpHeadcountLine[];
  capex: SfpCapexItem[];
  debts: SfpDebtFacility[];
  covenants: SfpCovenantThreshold[];
}

export interface SfpPlanPayload {
  name: string;
  description?: string | null;
  jurisdiction?: SfpJurisdiction | null;
  currency?: string | null;
  fx_chf_eur?: number | null;
  horizon_months?: number | null;
  start_month?: string | null;
  opening_source: SfpOpeningSource;
  opening_as_of?: string | null;
  opening?: SfpOpening;
}

export type SfpPlanUpdatePayload = Partial<Omit<SfpPlanPayload, 'opening_source' | 'opening'>>;

export interface SfpOpeningPayload {
  opening_source: SfpOpeningSource;
  opening_as_of?: string | null;
  opening?: SfpOpening;
}

export interface SfpScenarioCreatePayload {
  name: string;
  copy_from?: string | null;
}

export interface SfpScenarioUpdatePayload {
  name?: string;
  revenue_mix?: SfpRevenueMix[];
  drivers?: Record<string, number>;
  overrides?: SfpOverride[];
}

export type SfpItemsKind = 'headcount' | 'capex' | 'debts' | 'covenants';

// --- Statements ---

export type SfpLines = Record<string, number>;

export interface SfpMonth {
  index: number;
  period: string;
  iterations: number;
  income: SfpLines;
  balance: SfpLines;
  cashflow: SfpLines;
  debt: SfpLines;
}

export interface SfpAnnual {
  index: number;
  label: string;
  from: string;
  to: string;
  months: number;
  income: SfpLines;
  balance: SfpLines;
  cashflow: SfpLines;
  debt: SfpLines;
}

export interface SfpAssessment {
  code: string;
  group: 'covenant' | 'governance';
  status: SfpStatus;
  comparator: SfpComparator;
  threshold: number;
  margin: number;
  worst_value: number | null;
  unbounded: boolean;
  worst_month: number | null;
  first_warning_month: number | null;
  first_warning_period: string | null;
  first_breach_month: number | null;
  first_breach_period: string | null;
  breach_months: number;
}

export interface SfpGovernance {
  code: string;
  status: SfpStatus;
  checks: SfpAssessment[];
}

export interface SfpSeries {
  dscr_6m: (number | null)[];
  dscr_12m: (number | null)[];
  pfn_ebitda: (number | null)[];
  pfn_equity: (number | null)[];
  min_liquidity: (number | null)[];
  equity: (number | null)[];
  total_assets: (number | null)[];
}

export interface SfpSolver {
  max_iterations: number;
  tolerance: number;
  horizon_months: number;
  all_balanced: boolean;
}

export interface SfpSensitivitySnapshot {
  ending_cash: number;
  min_dscr_12m: number | null;
  total_ebitda: number;
}

export interface SfpSensitivityDriver {
  driver: string;
  shock: number;
  low: SfpSensitivitySnapshot;
  high: SfpSensitivitySnapshot;
  delta_low: SfpSensitivitySnapshot;
  delta_high: SfpSensitivitySnapshot;
  swing_ending_cash: number;
}

export interface SfpSensitivity {
  baseline: SfpSensitivitySnapshot;
  drivers: SfpSensitivityDriver[];
}

export interface SfpSimulation {
  plan: { id: string; name: string; jurisdiction: SfpJurisdiction; currency: string; horizon_months: number; start_month: string };
  scenario: { id: string; kind: SfpScenarioKind; name: string | null };
  drivers: { values: Record<string, number>; overrides: SfpOverride[] };
  opening: SfpOpening;
  months: SfpMonth[];
  annual: SfpAnnual[];
  kpis: Record<string, number | string | null>;
  overall: SfpStatus;
  assessments: SfpAssessment[];
  governance: SfpGovernance;
  series: SfpSeries;
  solver: SfpSolver;
  sensitivity: SfpSensitivity | null;
  persisted: boolean;
}

export interface SfpSimulatePayload {
  drivers?: Record<string, number>;
  overrides?: SfpOverride[];
  persist?: boolean;
  with_sensitivity?: boolean;
}

// --- Monte Carlo ---

export interface SfpPercentiles {
  p10: number;
  p50: number;
  p90: number;
}

export interface SfpMonteCarloMonth {
  index: number;
  cash: SfpPercentiles;
  dscr: SfpPercentiles | null;
}

export interface SfpMonteCarlo {
  iterations: number;
  seed: number;
  months: SfpMonteCarloMonth[];
  ending_cash: SfpPercentiles;
  min_dscr: SfpPercentiles | null;
  probability_liquidity_shortfall: number;
  probability_dscr_below_one: number;
}

export interface SfpMonteCarloResult {
  plan: SfpSimulation['plan'];
  scenario: SfpSimulation['scenario'];
  monte_carlo: SfpMonteCarlo;
}

export interface SfpMonteCarloPayload {
  iterations?: number | null;
  seed?: number | null;
  drivers?: Record<string, number>;
}

// --- Compare ---

export interface SfpCompareScenario {
  scenario: { id: string; kind: SfpScenarioKind; name: string | null };
  kpis: Record<string, number | string | null>;
  overall: SfpStatus;
  assessments: { code: string; group: 'covenant' | 'governance'; status: SfpStatus; worst_value: number | null; first_breach_month: number | null }[];
  annual: { label: string; revenue: number; ebitda: number; net_income: number; closing_cash: number; total_equity: number }[];
  series: {
    periods: string[];
    closing_cash: number[];
    dscr_6m: (number | null)[];
    dscr_12m: (number | null)[];
    liquidity: number[];
  };
}

export interface SfpCompare {
  plan: SfpSimulation['plan'];
  scenarios: SfpCompareScenario[];
}

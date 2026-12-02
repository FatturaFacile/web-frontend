/** Industrial cost accounting (Mod 148): BAB cost center allocation, activity based costing, variances and WIP valuation. */

export type IaCostCenterCategory = 'ProductionDirect' | 'AuxiliaryService' | 'StructureOverhead';
export type IaAccountingStandard = 'CH_BAB_FER' | 'IT_OIC13';
export type IaAllocationMethod = 'STEP_DOWN' | 'RECIPROCAL_MATRIX';
export type IaRunStatus = 'DRAFT' | 'SIMULATED' | 'CLOSED' | 'EXPORTED';
export type IaDriverSource =
  'MANUAL' | 'MES_MOD061' | 'WMS_MOD051' | 'PAYROLL_MOD075' | 'GL_ACCOUNTS';
export type IaDriverType = 'FIXED' | 'VARIABLE' | 'STATISTICAL';
export type IaActivityType =
  | 'MachineSetup'
  | 'QualityInspection'
  | 'PurchaseOrderProcessing'
  | 'PalletPicking'
  | 'EngineeringChange'
  | 'Custom';
export type IaWipItemType = 'WIP_SEMILAVORATO' | 'FINISHED_GOOD';
export type IaMarginGroupBy = 'product' | 'family' | 'customer';
export type IaExportFormat = 'csv' | 'xlsx' | 'pdf' | 'json';

export interface IaEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface IaCostCenter {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  description: string | null;
  category: IaCostCenterCategory;
  sub_category: string | null;
  allocation_order: number;
  capacity_normal_hours: number;
  capacity_practical_hours: number;
  fixed_cost_pool: number;
  variable_cost_pool: number;
  kalkulatorische_depreciation_delta: number;
  kalkulatorische_interest_rate: number;
  invested_capital_base: number;
  standard_hourly_rate: number;
  mes_machine_center_id: string | null;
  gl_account_prefix: string | null;
  is_active: boolean;
}

export type IaCostCenterPayload = Partial<Omit<IaCostCenter, 'id'>> &
  Pick<IaCostCenter, 'code' | 'name' | 'category'>;

export interface IaDriver {
  id: string;
  code: string;
  name: string;
  unit_of_measure: string;
  source_module: IaDriverSource;
  driver_type: IaDriverType;
  is_global: boolean;
}

export interface IaMatrixCell {
  id?: string;
  source_cost_center_id: string;
  target_cost_center_id: string;
  driver_id: string | null;
  driver_quantity: number;
  allocation_percentage: number | null;
  is_override?: boolean;
}

export interface IaPeriodResult {
  id: string;
  cost_center_id: string;
  primary_fixed_costs: number;
  primary_variable_costs: number;
  kalkulatorische_costs: number;
  secondary_received_costs: number;
  secondary_ceded_costs: number;
  total_allocated_cost: number;
  actual_hours: number;
  standard_hours_allowed: number;
  capacity_normal_hours: number;
  actual_hourly_rate: number;
  standard_hourly_rate: number;
  price_variance: number;
  efficiency_variance: number;
  volume_absorption_variance: number;
  cost_center: { code: string; name: string; category: IaCostCenterCategory } | null;
}

export interface IaTransfer {
  from: string;
  to: string;
  amount: number;
  share: number;
  step: number;
}

export interface IaRun {
  id: string;
  period_year: number;
  period_month: number;
  accounting_standard: IaAccountingStandard;
  allocation_method: IaAllocationMethod;
  status: IaRunStatus;
  step_down_allocations: { transfers: IaTransfer[]; unallocated: number } | null;
  kalkulatorische_adjustments: Record<string, unknown>[] | null;
  analytical_journal_entries_count: number;
  closed_at: string | null;
  results?: IaPeriodResult[];
}

export interface IaRunRequest {
  period_year: number;
  period_month: number;
  accounting_standard: IaAccountingStandard;
  allocation_method: IaAllocationMethod;
  collect_from_erp?: boolean;
  hours?: {
    cost_center_id: string;
    actual_hours?: number | null;
    standard_hours_allowed?: number | null;
  }[];
}

export interface IaBabColumn {
  cost_center_id: string;
  code: string;
  name: string;
  category: IaCostCenterCategory;
}

export interface IaBabRow {
  key: string;
  values: Record<string, number>;
}

export interface IaBabMatrix {
  run: IaRun;
  columns: IaBabColumn[];
  rows: IaBabRow[];
  transfers: IaTransfer[];
}

export interface IaJournalEntry {
  sequence: number;
  date: string;
  kind: 'primary' | 'imputed' | 'secondary' | 'absorption';
  debit: { type: string; code: string };
  credit: { type: string; code: string };
  amount: number;
  description: string;
}

export interface IaSankeyNode {
  id: string;
  kind: 'primary' | 'center' | 'pool' | 'product' | 'margin';
  label: string;
}

export interface IaSankey {
  run_id: string;
  nodes: IaSankeyNode[];
  links: { source: string; target: string; value: number }[];
}

export interface IaVarianceCenter {
  cost_center_id: string;
  code: string;
  name: string;
  actual_hours: number;
  standard_hours_allowed: number;
  capacity_normal_hours: number;
  actual_hourly_rate: number;
  standard_hourly_rate: number;
  price_variance: number;
  efficiency_variance: number;
  volume_absorption_variance: number;
  total_variance: number;
  favorable: boolean;
}

export interface IaVariances {
  run_id: string;
  period_year: number;
  period_month: number;
  accounting_standard: IaAccountingStandard;
  totals: { price: number; efficiency: number; volume: number; total: number };
  centers: IaVarianceCenter[];
}

export interface IaActivityPool {
  id: string;
  cost_center_id: string | null;
  code: string;
  name: string;
  activity_type: IaActivityType;
  driver_id: string | null;
  total_activity_cost: number;
  total_driver_volume: number;
  calculated_rate_per_driver_unit: number;
  standard_rate_per_driver_unit: number;
}

export interface IaAbcItem {
  quantity: number;
  selling_price?: number;
  direct_material?: number;
  direct_labor?: number;
  direct_machine?: number;
  sub_activity_cost?: number;
  product_id?: string | null;
  product_family?: string | null;
  customer_id?: string | null;
  lot_number?: string | null;
  consumption?: { pool_code: string; driver_volume: number }[];
}

export interface IaProductCalculation {
  id: string;
  product_id: string | null;
  lot_number: string | null;
  product_family: string | null;
  customer_id: string | null;
  valuation_strategy: IaAccountingStandard;
  batch_quantity: number;
  total_industrial_cost: number;
  commercial_admin_overhead_cost: number;
  full_commercial_cost: number;
  unit_industrial_cost: number;
  unit_full_cost: number;
  traditional_unit_cost: number;
  selling_price: number;
  contribution_margin_1: number;
  contribution_margin_2: number;
  contribution_margin_3: number;
  is_low_volume_margin_erosion: boolean;
}

export interface IaAbcResult {
  calculation: IaProductCalculation;
  detail: {
    abc_overhead: number;
    traditional_overhead: number;
    revenue: number;
    abc_margin_pct: number;
    traditional_margin_pct: number;
    excluded_sub_activity: number;
  };
}

export interface IaMarginRow {
  group: string | null;
  batches: number;
  quantity: number;
  revenue: number;
  cm1: number;
  cm2: number;
  cm3: number;
  cm1_pct: number;
  cm2_pct: number;
  cm3_pct: number;
  eroding_batches: number;
}

export interface IaWipLine {
  item_type: IaWipItemType;
  quantity: number;
  completion_percentage?: number;
  direct_cost_unit?: number;
  fixed_overhead_unit?: number;
  variable_overhead_unit?: number;
  capacity_utilization?: number;
  admin_commercial_unit?: number;
  product_label?: string | null;
}

export interface IaWipValuation {
  id: string;
  fiscal_year: number;
  period_month: number;
  accounting_standard: IaAccountingStandard;
  product_label: string | null;
  item_type: IaWipItemType;
  quantity: number;
  completion_percentage: number;
  direct_cost_component: number;
  indirect_industrial_overhead_component: number;
  excluded_sub_activity_cost: number;
  excluded_admin_commercial_cost: number;
  unit_valuation: number;
  total_valuation: number;
}

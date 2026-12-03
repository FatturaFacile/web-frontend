/** Wire models of the manufacturing costing module (Mod 067): standard cost rollup, production order cost sheet, WIP valuation and variance analysis. */

export type MfcVersionStatus = 'simulated' | 'frozen_active' | 'archived';
export type MfcValuationStandard = 'swiss_co_fer17' | 'italian_oic13_tuir';
export type MfcValuationMethod = 'actual_cost' | 'standard_cost';
export type MfcLedgerStatus = 'open' | 'wip_active' | 'settled_closed';
export type MfcEntryType =
  | 'material_issue'
  | 'material_return'
  | 'labor_time'
  | 'machine_time'
  | 'subcontracting_receipt'
  | 'overhead_absorption'
  | 'by_product_recovery'
  | 'wip_settlement'
  | 'variance_posting';
/** The entry types a user can post by hand (the others are posted by the production events). */
export type MfcManualEntryType =
  'labor_time' | 'machine_time' | 'overhead_absorption' | 'by_product_recovery';
export type MfcAllocationMethod =
  'relative_sales_value' | 'net_realizable_value' | 'physical_quantity' | 'fixed_percentage';
export type MfcProductType = 'main_product' | 'co_product' | 'by_product';
export type MfcVarianceColumn =
  | 'material_usage_variance'
  | 'material_price_variance'
  | 'scrap_yield_variance'
  | 'labor_efficiency_variance'
  | 'labor_rate_variance'
  | 'machine_efficiency_variance'
  | 'machine_rate_variance'
  | 'subcontracting_variance'
  | 'overhead_absorption_variance';
export type MfcBucketKey = 'material' | 'labor' | 'machine' | 'subcontracting' | 'overhead';
export type MfcParetoDimension = 'category' | 'work_center' | 'department' | 'item';
export type MfcExportDataset = 'variance' | 'wip';
export type MfcExportFormat = 'csv' | 'xlsx' | 'pdf' | 'json';

export interface MfcEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface MfcPaged<T> extends MfcEnvelope<T[]> {
  meta: { current_page: number; per_page: number; total: number; last_page: number };
}

export interface MfcVersion {
  id: string;
  code: string;
  name: string;
  fiscal_year: number;
  effective_from: string;
  effective_to: string | null;
  status: MfcVersionStatus;
  valuation_standard: MfcValuationStandard;
  currency_code: string | null;
  notes: string | null;
  root_item_ids: string[];
  items_count: number;
  nodes_count: number;
  total_standard_value: number;
  calculated_at: string | null;
  frozen_at: string | null;
  frozen_by: string | null;
  created_at: string | null;
}

export interface MfcRunPayload {
  code: string;
  name: string;
  fiscal_year: number;
  effective_from: string;
  effective_to: string | null;
  valuation_standard: MfcValuationStandard;
  item_ids: string[];
  notes: string | null;
}

/** Recalculation of a simulated version: the code never changes. */
export type MfcRecalculatePayload = Omit<MfcRunPayload, 'code'>;

export interface MfcBreakdown {
  id: string;
  rollup_version_id: string;
  mfg_item_id: string;
  item_code: string | null;
  item_name: string | null;
  bom_id: string | null;
  routing_id: string | null;
  low_level: number;
  is_manufactured: boolean;
  base_quantity: number;
  component_material_cost: number;
  direct_labor_cost: number;
  machine_run_and_setup_cost: number;
  subcontracting_cost: number;
  manufacturing_overhead_surcharge: number;
  co_product_by_product_credit: number;
  total_standard_unit_cost: number;
  excluded_non_production_cost: number;
}

/** A flat node of the rollup tree: an item (bill of materials level) or an operation (routing step). */
export interface MfcNode {
  id: string;
  root_item_id: string;
  parent_node_id: string | null;
  node_type: string;
  level: number;
  sequence: number;
  item_id: string | null;
  bom_id: string | null;
  routing_id: string | null;
  subcontracting_phase_id: string | null;
  cost_center_id: string | null;
  label: string | null;
  quantity_per_parent: number;
  scrap_factor: number;
  component_material_cost: number;
  direct_labor_cost: number;
  machine_run_and_setup_cost: number;
  subcontracting_cost: number;
  manufacturing_overhead_surcharge: number;
  co_product_by_product_credit: number;
  total_standard_unit_cost: number;
  extended_cost: number;
}

export interface MfcOrderLedger {
  id: string;
  production_order_id: string;
  order_number: string | null;
  order_status: string | null;
  item_code: string | null;
  item_name: string | null;
  standard_cost_rollup_version_id: string | null;
  valuation_method: MfcValuationMethod;
  status: MfcLedgerStatus;
  currency_code: string | null;
  post_to_gl: boolean;
  settled_at: string | null;
  settled_by: string | null;
  settlement_journal_entry_id: string | null;
  planned_material_cost: number;
  actual_material_cost: number;
  planned_labor_cost: number;
  actual_labor_cost: number;
  planned_machine_cost: number;
  actual_machine_cost: number;
  planned_subcontracting_cost: number;
  actual_subcontracting_cost: number;
  planned_overhead_cost: number;
  applied_overhead_cost: number;
  co_product_allocated_cost: number;
  by_product_scrap_credit: number;
  current_wip_balance: number;
  settled_finished_goods_value: number;
  total_variance_amount: number;
  actual_unit_cost: number;
  standard_unit_cost: number;
  target_quantity: number;
  completed_quantity: number;
  scrapped_quantity: number;
}

export interface MfcEntry {
  id: string;
  entry_type: MfcEntryType;
  posting_date: string;
  source_type: string | null;
  source_id: string | null;
  mfg_item_id: string | null;
  work_center_id: string | null;
  quantity: number;
  standard_rate: number;
  actual_rate: number;
  standard_amount: number;
  actual_amount: number;
  wip_delta: number;
  wip_balance_after: number;
  journal_entry_id: string | null;
  description: string | null;
  created_at: string | null;
}

export interface MfcPostEntryPayload {
  entry_type: MfcManualEntryType;
  amount: number;
  quantity?: number | null;
  minutes?: number | null;
  standard_rate?: number | null;
  posting_date?: string | null;
  mfg_item_id?: string | null;
  work_center_id?: string | null;
  description?: string | null;
}

/** A variance row of an order: the `order` row sums its `line` rows (one per material, operation or cost block). */
export interface MfcVarianceRow {
  id: string;
  production_order_id: string;
  scope: 'order' | 'line' | string;
  line_reference: string | null;
  label: string | null;
  mfg_item_id: string | null;
  work_center_id: string | null;
  department_code: string | null;
  settled_on: string;
  standard_cost_for_output: number;
  actual_cost: number;
  material_usage_variance: number;
  material_price_variance: number;
  scrap_yield_variance: number;
  labor_efficiency_variance: number;
  labor_rate_variance: number;
  machine_efficiency_variance: number;
  machine_rate_variance: number;
  subcontracting_variance: number;
  overhead_absorption_variance: number;
  total_variance: number;
}

export interface MfcRule {
  id: string;
  bom_id: string;
  product_item_id: string;
  product_type: MfcProductType;
  allocation_method: MfcAllocationMethod;
  output_ratio_qty: number;
  unit_sales_price: number;
  further_processing_cost_unit: number;
  selling_cost_unit: number;
  physical_basis_unit: number;
  fixed_percentage: number | null;
  is_active: boolean;
}

export interface MfcRulePayload {
  bom_id: string;
  product_item_id: string;
  product_type: MfcProductType;
  allocation_method: MfcAllocationMethod;
  output_ratio_qty: number;
  unit_sales_price: number;
  further_processing_cost_unit: number;
  selling_cost_unit: number;
  physical_basis_unit: number;
  fixed_percentage: number | null;
  is_active: boolean;
}

export interface MfcBucket {
  key: MfcBucketKey;
  planned: number;
  actual: number;
  variance: number;
}

export interface MfcWaterfallStep {
  key: string;
  type: 'total' | 'delta';
  value: number;
}

/** A waterfall of a report: the amounts arrive as decimal strings. */
export interface MfcReportWaterfallStep {
  key: string;
  type: 'total' | 'delta';
  value: string;
}

export interface MfcCoProductShare {
  item_id: string;
  quantity: number;
  share_percentage: number;
  allocated_cost: number;
  unit_cost: number;
}

export interface MfcSheetSettlement {
  valuation_method: MfcValuationMethod;
  output_quantity: number;
  wip_before: number;
  actual: Record<string, number>;
  standard_for_output: number;
  actual_unit_cost: number;
  standard_unit_cost: number;
  finished_goods_value: number;
  total_variance: number;
  identity_holds: boolean;
  co_products: MfcCoProductShare[];
}

export interface MfcSheetOrder {
  id: string;
  order_number: string;
  status: string;
  item_id: string;
  item_code: string | null;
  item_name: string | null;
  target_quantity: number;
  completed_quantity: number;
  scrapped_quantity: number;
  uom: string | null;
}

export interface MfcSheetLedger {
  id: string;
  status: MfcLedgerStatus;
  valuation_method: MfcValuationMethod;
  post_to_gl: boolean;
  standard_cost_rollup_version_id: string | null;
  settled_at: string | null;
  settled_finished_goods_value: number;
  total_variance_amount: number;
  co_product_allocated_cost: number;
  by_product_scrap_credit: number;
}

export interface MfcCostSheet {
  order: MfcSheetOrder;
  ledger: MfcSheetLedger | null;
  buckets: MfcBucket[];
  wip_balance: number;
  planned_unit_cost: number;
  actual_unit_cost: number;
  waterfall: MfcWaterfallStep[];
  settlement: MfcSheetSettlement | null;
  is_settled: boolean;
}

/** A co-product row of a settlement plan (amounts are decimal strings). */
export interface MfcPlanCoProduct {
  item_id: string;
  quantity: string;
  share_percentage: string;
  allocated_cost: string;
  unit_cost: string;
}

export interface MfcPlanVarianceLine {
  key: string;
  kind: string;
  label: string | null;
  item_id: string | null;
  work_center_id: string | null;
  department_code: string | null;
  standard_cost: string;
  actual_cost: string;
  total_variance: string;
  [column: string]: string | null;
}

/** The settlement plan of an order: the preview of a valuation method, or the result of the settlement (amounts are decimal strings). */
export interface MfcSettlementPlan {
  production_order_id: string;
  order_number: string | null;
  valuation_method: MfcValuationMethod;
  requested_method: MfcValuationMethod;
  output_quantity: string;
  target_quantity: string;
  actual: Record<string, string>;
  standard_for_output: string;
  received_value: string;
  wip_before: string;
  residual_after_co_products: string;
  actual_unit_cost: string;
  standard_unit_cost: string;
  finished_goods_value: string;
  total_variance: string;
  co_products: MfcPlanCoProduct[];
  variance_lines: MfcPlanVarianceLine[];
  variance_totals: Record<string, string>;
  identity_holds: boolean;
  ledger_id: string | null;
  journal_entry_id: string | null;
  preview: boolean;
}

export interface MfcSettleRequest {
  valuation_method?: MfcValuationMethod;
  posting_date?: string | null;
}

export interface MfcReportFilters {
  from?: string | null;
  to?: string | null;
  department_code?: string | null;
  work_center_id?: string | null;
  item_id?: string | null;
  category?: string | null;
  standard?: MfcValuationStandard | null;
  fiscal_year?: number | null;
}

export interface MfcKpis {
  orders_count: string;
  standard_cost: string;
  actual_cost: string;
  total_variance: string;
  unfavorable_variance: string;
  favorable_variance: string;
  material_variance: string;
  conversion_variance: string;
  wip_balance: string;
}

export interface MfcParetoEntry {
  key: string;
  label: string;
  value: string;
  cumulative_percentage: string;
}

export interface MfcReportOrder {
  production_order_id: string;
  order_number: string | null;
  mfg_item_id: string | null;
  department_code: string | null;
  settled_on: string;
  standard_cost_for_output: string;
  actual_cost: string;
  total_variance: string;
  [column: string]: string | null;
}

export interface MfcWipRow {
  production_order_id: string;
  order_number: string | null;
  item_code: string | null;
  item_name: string | null;
  department_code: string | null;
  status: string;
  wip_balance: string;
  direct_production_cost: string;
  absorbed_industrial_overhead: string;
  excluded_non_production_cost: string;
  production_cost: string;
  write_down: string;
  valuation: string;
}

export interface MfcWipTotals {
  direct_production_cost: string;
  absorbed_industrial_overhead: string;
  excluded_non_production_cost: string;
  production_cost: string;
  write_down: string;
  valuation: string;
  wip_balance: string;
}

export interface MfcWipSchedule {
  standard: MfcValuationStandard;
  legal_basis: string;
  rows: MfcWipRow[];
  totals: MfcWipTotals;
}

export interface MfcVarianceReport {
  filters: Record<string, string | null>;
  kpis: MfcKpis;
  pareto: Record<MfcParetoDimension, MfcParetoEntry[]>;
  waterfall: MfcReportWaterfallStep[];
  orders: MfcReportOrder[];
  wip_schedule: MfcWipSchedule;
}

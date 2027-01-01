/** Wire types of the multi-echelon inventory optimization API (Mod 235, `/inventory-optimization`). */

export type IoAbcCriterion = 'revenue' | 'contribution_margin' | 'pick_frequency';
export type IoSuggestedAction = 'OK' | 'INTERNAL_TRANSFER' | 'EXTERNAL_PO';
export type IoTransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED';
export type IoReorderStatus = 'below_rop' | 'ok';
export type IoLeadTimeSource = 'history' | 'catalog' | 'policy';

export const IO_ABC_CLASSES = ['A', 'B', 'C'] as const;
export const IO_XYZ_CLASSES = ['X', 'Y', 'Z'] as const;
export const IO_QUADRANTS = ['AX', 'AY', 'AZ', 'BX', 'BY', 'BZ', 'CX', 'CY', 'CZ'] as const;
export type IoQuadrant = (typeof IO_QUADRANTS)[number];
export const IO_CRITERIA: readonly IoAbcCriterion[] = [
  'revenue',
  'contribution_margin',
  'pick_frequency',
];
export const IO_TRANSFER_STATUSES: readonly IoTransferStatus[] = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXECUTED',
];
export const IO_SUGGESTED_ACTIONS: readonly IoSuggestedAction[] = [
  'OK',
  'INTERNAL_TRANSFER',
  'EXTERNAL_PO',
];

export type IoServiceLevels = Record<IoQuadrant, number>;

export interface IoEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface IoPageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface IoPage<T> {
  data: T[];
  meta: IoPageMeta;
}

export interface IoPolicy {
  id: string | null;
  warehouse_id: string | null;
  abc_criterion: IoAbcCriterion;
  abc_a_pct: number;
  abc_b_pct: number;
  abc_c_pct: number;
  lookback_months: number;
  xyz_x_max_cv: number;
  xyz_y_max_cv: number;
  intermittent_zero_ratio: number;
  croston_alpha: number;
  service_levels: IoServiceLevels;
  excess_stock_days: number;
  ordering_cost: number;
  holding_cost_rate_pct: number;
  review_period_days: number;
  default_lead_time_days: number;
  is_active: boolean;
}

export type IoPolicyPayload = Omit<IoPolicy, 'id'>;

export interface IoPolicies {
  default: IoPolicy;
  warehouses: IoPolicy[];
}

export interface IoRecalculationResult {
  period_year: number;
  period_month: number;
  classified: number;
  calculated: number;
  transfer_suggestions: number;
}

export interface IoMatrixQuadrant {
  quadrant: IoQuadrant;
  abc_class: string;
  xyz_class: string;
  item_count: number;
  stock_value: number;
  share_pct: number;
  service_level_pct: number;
  z_score: number;
  intermittent_count: number;
}

export interface IoMatrix {
  period_year: number;
  period_month: number;
  calculated_at: string | null;
  quadrants: IoMatrixQuadrant[];
  totals: { items: number; stock_value: number; intermittent_count: number };
}

/** The matrix as the API sends it: the totals are fields of the matrix itself. */
export type IoMatrixWire = Omit<IoMatrix, 'totals'> & IoMatrix['totals'];

export interface IoClassification {
  id: string;
  stock_item_id: string;
  sku: string;
  name: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  abc_class: string;
  xyz_class: string;
  quadrant: IoQuadrant;
  metric_value: number;
  cumulative_share_pct: number;
  mean_demand: number;
  std_dev_demand: number;
  coefficient_of_variation: number;
  is_intermittent_croston: boolean;
  croston_demand_rate: number | null;
  target_service_level_pct: number;
  z_score: number;
  stock_value: number;
}

export interface IoSeasonalIndex {
  stock_item_id: string;
  warehouse_id: string | null;
  month: number;
  seasonality_index: number;
  historical_avg_demand: number;
  de_seasonalized_demand: number;
  calculated_at: string;
}

export interface IoParameter {
  id: string;
  stock_item_id: string;
  sku: string;
  name: string;
  warehouse_id: string;
  warehouse_name: string;
  quadrant: IoQuadrant | null;
  calculation_date: string;
  avg_daily_demand: number;
  seasonal_daily_demand: number;
  demand_std_dev: number;
  avg_lead_time_days: number;
  lead_time_std_dev_days: number;
  target_service_level_pct: number;
  z_score: number;
  safety_stock_qty: number;
  reorder_point_qty: number;
  economic_order_quantity: number;
  annual_demand: number;
  ordering_cost: number;
  unit_holding_cost: number;
  current_stock_qty: number;
  suggested_po_qty?: number;
  suggested_action: IoSuggestedAction;
  below_rop: boolean;
}

export interface IoLeadTimeSample {
  supplier_name: string | null;
  po_number: string | null;
  ordered_on: string;
  received_on: string;
  days: number;
}

export interface IoSeasonalityPoint {
  month: number;
  seasonality_index: number;
  historical_avg_demand: number;
  de_seasonalized_demand: number;
}

export interface IoParameterDetail extends IoParameter {
  seasonality: IoSeasonalityPoint[];
  lead_time: {
    mean_days: number;
    std_dev_days: number;
    sample_size: number;
    source: IoLeadTimeSource;
    samples: IoLeadTimeSample[];
  };
}

/** The detail as the API sends it: the calculation is nested; the gateway flattens it to `IoParameterDetail`. */
export interface IoParameterDetailWire extends Pick<
  IoParameterDetail,
  'seasonality' | 'lead_time'
> {
  calculation: IoParameter;
}

export interface IoTransfer {
  id: string;
  stock_item_id: string;
  sku: string;
  name: string;
  source_warehouse_id: string;
  source_warehouse_name: string;
  destination_warehouse_id: string;
  destination_warehouse_name: string;
  suggested_qty: number;
  source_available_qty: number;
  source_excess_qty: number;
  destination_current_qty: number;
  destination_rop: number;
  estimated_transfer_cost: number;
  estimated_po_savings: number;
  status: IoTransferStatus;
  generated_transfer_order_id: string | null;
  generated_transfer_number: string | null;
  rejection_reason: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface IoBulkApproveResult {
  approved: number;
  failed: { id: string; reason: string }[];
}

export interface IoSlobBucket {
  key: '90' | '180' | '365';
  min_days: number;
  value: number;
  item_count: number;
}

export interface IoAnalytics {
  currency: string;
  immobilized_capital: number;
  inventory_turnover_ratio: number;
  days_sales_of_inventory: number;
  cogs_annual: number;
  average_inventory_value: number;
  slob: {
    total_value: number;
    share_pct: number;
    dead_stock_z_value: number;
    buckets: IoSlobBucket[];
  };
  safety_stock_value: number;
}

export interface IoSimulationQuadrant {
  quadrant: IoQuadrant;
  current_service_level_pct: number;
  new_service_level_pct: number;
  current_safety_stock_value: number;
  projected_safety_stock_value: number;
  delta: number;
}

export interface IoSimulation {
  currency: string;
  current: { safety_stock_value: number; average_inventory_value: number };
  projected: { safety_stock_value: number; average_inventory_value: number };
  delta_working_capital: number;
  quadrants: IoSimulationQuadrant[];
}

export interface IoSimulationRequest {
  warehouse_id?: string | null;
  service_levels: IoServiceLevels;
}

export interface IoParameterFilters {
  warehouse_id?: string | null;
  quadrant?: IoQuadrant | null;
  reorder_status?: IoReorderStatus | null;
  suggested_action?: IoSuggestedAction | null;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface IoTransferFilters {
  status?: IoTransferStatus | null;
  warehouse_id?: string | null;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface IoMatrixItemFilters {
  quadrant?: IoQuadrant | null;
  warehouse_id?: string | null;
  search?: string;
  page?: number;
  per_page?: number;
}

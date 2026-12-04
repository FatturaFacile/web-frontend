/** Wire models of `/api/v1/mps` (Mod 062: Master Production Schedule). Quantities travel as numbers, dates as `YYYY-MM-DD`. */

export type MpsGranularity = 'Daily' | 'Weekly' | 'Monthly';
export type MpsZone = 'Frozen' | 'Slushy' | 'Liquid';
export type MpsRule =
  'MaxOfForecastOrActual' | 'ForecastPlusActual' | 'BackwardForwardForecastConsumption';
export type MpsLotPolicy =
  'LotForLot' | 'FixedOrderQty' | 'EconomicOrderQty_EOQ' | 'PeriodOrderQty';
export type MpsScheduleStatus = 'Draft' | 'Validated' | 'ReleasedToMrp';
export type MpsForecastSource = 'Auto' | 'AiForecast' | 'SalesQuota';
export type MpsCellField =
  'confirmed_mps_receipt_qty' | 'forecast_demand_qty' | 'is_manually_locked';

export interface MpsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface MpsHorizon {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  horizon_start: string;
  horizon_end: string;
  anchor_date: string;
  bucket_granularity: MpsGranularity;
  frozen_time_fence_days: number;
  slushy_time_fence_days: number;
  liquid_time_fence_days: number;
  net_demand_consumption_rule: MpsRule;
  consumption_backward_buckets: number;
  consumption_forward_buckets: number;
  working_calendar_id: string | null;
  last_import_at: string | null;
  last_recalculated_at: string | null;
  released_at: string | null;
  schedules_count?: number;
}

export interface MpsColumn {
  index: number;
  period_start: string;
  period_end: string;
  working_days: number;
  time_fence_zone: MpsZone;
}

export interface MpsBucket {
  id: string;
  schedule_id: string;
  bucket_index: number;
  period_start: string;
  period_end: string;
  working_days_count: number;
  time_fence_zone: MpsZone;
  is_frozen: boolean;
  is_manually_locked: boolean;
  forecast_demand_qty: number;
  forecast_is_manual: boolean;
  firm_sales_order_qty: number;
  consumed_forecast_qty: number;
  net_demand_qty: number;
  suggested_mps_receipt_qty: number;
  confirmed_mps_receipt_qty: number | null;
  confirmed_is_manual: boolean;
  projected_available_balance_pab: number;
  available_to_promise_atp: number | null;
  override_reason: string | null;
  released_at: string | null;
}

export interface MpsSchedule {
  id: string;
  horizon_id: string;
  mfg_item_id: string;
  product_id: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  lot_sizing_policy: MpsLotPolicy;
  fixed_order_qty: number;
  eoq_qty: number;
  period_order_buckets: number;
  minimum_order_qty: number;
  order_multiple_qty: number;
  lead_time_days: number;
  safety_stock_qty: number;
  initial_on_hand_qty: number;
  net_demand_consumption_rule: MpsRule | null;
  sales_quota_share_pct: number;
  status: MpsScheduleStatus;
  item_code: string | null;
  item_name: string | null;
  uom: string | null;
}

export interface MpsMatrixRow {
  schedule: MpsSchedule;
  cells: MpsBucket[];
}

export interface MpsRccpBucket {
  period_start: string;
  period_end: string;
  available_hours: number;
  required_hours: number;
  load_pct: number;
  is_overloaded: boolean;
}

export interface MpsRccpWorkCenter {
  work_center_id: string;
  work_center_name: string;
  peak_load_pct: number;
  overloaded_buckets: number;
  buckets: MpsRccpBucket[];
}

export interface MpsRccp {
  work_centers: MpsRccpWorkCenter[];
  overloaded_buckets: number;
  generated_at: string | null;
}

export interface MpsMatrix {
  horizon: MpsHorizon;
  columns: MpsColumn[];
  rows: MpsMatrixRow[];
  rccp: MpsRccp;
}

export interface MpsHorizonPayload {
  code: string;
  name: string;
  is_active: boolean;
  horizon_start: string;
  horizon_end: string | null;
  anchor_date: string;
  bucket_granularity: MpsGranularity;
  frozen_time_fence_days: number;
  slushy_time_fence_days: number;
  liquid_time_fence_days: number;
  net_demand_consumption_rule: MpsRule;
  consumption_backward_buckets: number;
  consumption_forward_buckets: number;
  working_calendar_id: string | null;
}

export interface MpsSchedulePayload {
  mfg_item_id: string;
  warehouse_id: string | null;
  lot_sizing_policy: MpsLotPolicy;
  fixed_order_qty: number;
  eoq_qty: number;
  period_order_buckets: number;
  minimum_order_qty: number;
  order_multiple_qty: number;
  lead_time_days: number;
  safety_stock_qty: number;
  initial_on_hand_qty: number | null;
  sales_quota_share_pct: number;
}

export interface MpsCellEdit {
  field: MpsCellField;
  value: number | null;
  locked?: boolean;
  note?: string | null;
}

export interface MpsCellResult {
  bucket: MpsBucket;
  warnings: string[];
  summary: MpsRecalculationSummary;
}

export interface MpsRecalculationSummary {
  schedules: number;
  buckets: number;
  negative_pab_buckets: number;
  below_safety_buckets: number;
  overloaded_buckets: number;
}

export interface MpsImportResult {
  import: {
    schedules: number;
    forecast_buckets: number;
    order_buckets: number;
    skipped_frozen_buckets: number;
    quota_fallback_buckets: number;
  };
  recalculation: MpsRecalculationSummary | null;
}

export interface MpsValidationFinding {
  schedule_id: string;
  item_code: string;
  period_start: string;
  pab: number;
  safety_stock?: number;
}

export interface MpsValidationOverload {
  work_center_id: string;
  work_center_name: string;
  period_start: string;
  load_pct: number;
}

export type MpsBlockingCode = 'plan_not_calculated' | 'nothing_to_release';

export interface MpsValidation {
  can_release: boolean;
  requires_acknowledgement: boolean;
  blocking: MpsBlockingCode[];
  receipts: { buckets: number; quantity: number; items: number };
  negative_pab: MpsValidationFinding[];
  below_safety_stock: MpsValidationFinding[];
  rccp_overloads: MpsValidationOverload[];
}

export interface MpsReleaseResult {
  released_buckets: number;
  released_quantity: number;
  released_items: number;
  validation: MpsValidation;
}

/** Filters of the matrix: the warehouse and the item search are applied by the server. */
export interface MpsFilters {
  warehouseId: string | null;
  search: string;
}

/** An edit the user started: the cell, the field and the value typed so far. */
export interface MpsDraft {
  bucketId: string;
  field: MpsCellField;
  value: number | null;
}

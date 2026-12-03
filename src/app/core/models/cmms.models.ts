/**
 * CMMS — computerized maintenance management (issue #202): contract of the `/api/v1/cmms` endpoints. Decimal values are JSON numbers; dates are ISO strings.
 * Every label comes from the API dictionary (`CMMS.*` keys); the enumeration values below are the keys of `CMMS.V.<ENUM>.<value>`.
 */

// --- Enumerations (string values of the API) ---

export const CMMS_ASSET_LEVELS = [
  'plant',
  'production_line',
  'machine',
  'sub_assembly',
  'component',
] as const;
export type CmmsAssetLevel = (typeof CMMS_ASSET_LEVELS)[number];

export const CMMS_CRITICALITIES = ['low', 'medium', 'high', 'critical'] as const;
export type CmmsCriticality = (typeof CMMS_CRITICALITIES)[number];

export const CMMS_OPERATIONAL_STATUSES = [
  'active',
  'in_maintenance',
  'standby',
  'decommissioned',
] as const;
export type CmmsOperationalStatus = (typeof CMMS_OPERATIONAL_STATUSES)[number];

export const CMMS_METER_TYPES = ['operating_hours', 'cycles', 'kilometers', 'custom'] as const;
export type CmmsMeterType = (typeof CMMS_METER_TYPES)[number];

export const CMMS_READING_SOURCES = ['manual', 'iot', 'mes'] as const;
export type CmmsReadingSource = (typeof CMMS_READING_SOURCES)[number];

export const CMMS_TRIGGER_TYPES = ['time', 'usage', 'hybrid'] as const;
export type CmmsTriggerType = (typeof CMMS_TRIGGER_TYPES)[number];

export const CMMS_TIME_UNITS = ['days', 'weeks', 'months', 'years'] as const;
export type CmmsTimeUnit = (typeof CMMS_TIME_UNITS)[number];

export const CMMS_TASK_TYPES = ['measurement', 'boolean', 'text'] as const;
export type CmmsTaskType = (typeof CMMS_TASK_TYPES)[number];

export const CMMS_WO_TYPES = ['preventive', 'predictive', 'corrective'] as const;
export type CmmsWorkOrderType = (typeof CMMS_WO_TYPES)[number];

export const CMMS_WO_STATUSES = [
  'draft',
  'open',
  'scheduled',
  'in_progress',
  'waiting_parts',
  'completed',
  'closed',
  'cancelled',
] as const;
export type CmmsWorkOrderStatus = (typeof CMMS_WO_STATUSES)[number];

export const CMMS_PRIORITIES = ['low', 'normal', 'high', 'emergency'] as const;
export type CmmsPriority = (typeof CMMS_PRIORITIES)[number];

export const CMMS_REORDER_STATUSES = ['pending', 'approved', 'converted', 'rejected'] as const;
export type CmmsReorderStatus = (typeof CMMS_REORDER_STATUSES)[number];

export const CMMS_REORDER_TRIGGERS = ['work_order', 'threshold', 'manual'] as const;
export type CmmsReorderTrigger = (typeof CMMS_REORDER_TRIGGERS)[number];

export const CMMS_STOCK_HEALTHS = ['ok', 'low', 'critical'] as const;
export type CmmsStockHealth = (typeof CMMS_STOCK_HEALTHS)[number];

export const CMMS_CALENDAR_STATES = ['upcoming', 'due', 'overdue', 'generated'] as const;
export type CmmsCalendarState = (typeof CMMS_CALENDAR_STATES)[number];

export const CMMS_PARETO_MODES = ['asset', 'cause'] as const;
export type CmmsParetoMode = (typeof CMMS_PARETO_MODES)[number];

// --- Envelope ---

export interface CmmsPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface CmmsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: CmmsPageMeta;
}

// --- Assets ---

export interface CmmsAsset {
  id: string;
  parent_id: string | null;
  path: string;
  depth: number;
  asset_level: CmmsAssetLevel;
  code: string;
  name: string;
  description: string | null;
  serial_number: string | null;
  manufacturer: string | null;
  model: string | null;
  manufacture_year: number | null;
  installation_date: string | null;
  warranty_expires_at: string | null;
  criticality: CmmsCriticality;
  operational_status: CmmsOperationalStatus;
  location: string | null;
  department: string | null;
  specs: Record<string, string> | null;
  barcode: string | null;
  meter_type: CmmsMeterType | null;
  meter_unit: string | null;
  current_reading: number | null;
  last_reading_at: string | null;
  operating_hours_per_day: number | null;
  created_at: string;
  updated_at: string;
}

export interface CmmsAssetFilters {
  search?: string;
  asset_level?: CmmsAssetLevel;
  operational_status?: CmmsOperationalStatus;
  criticality?: CmmsCriticality;
  parent_id?: string;
  page?: number;
  per_page?: number;
}

export type CmmsAssetPayload = Partial<
  Pick<
    CmmsAsset,
    | 'parent_id'
    | 'asset_level'
    | 'code'
    | 'name'
    | 'description'
    | 'serial_number'
    | 'manufacturer'
    | 'model'
    | 'manufacture_year'
    | 'installation_date'
    | 'warranty_expires_at'
    | 'criticality'
    | 'operational_status'
    | 'location'
    | 'department'
    | 'specs'
    | 'barcode'
    | 'meter_type'
    | 'meter_unit'
    | 'operating_hours_per_day'
  >
>;

export interface CmmsAssetTreeNode {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  asset_level: CmmsAssetLevel;
  operational_status: CmmsOperationalStatus;
  criticality: CmmsCriticality;
  depth: number;
  open_work_orders: number;
  children: CmmsAssetTreeNode[];
}

export interface CmmsBreadcrumbItem {
  id: string;
  code: string;
  name: string;
  asset_level: CmmsAssetLevel;
}

export interface CmmsAssetSummary {
  open_work_orders: number;
  total_maintenance_cost: number;
  availability_percentage: number | null;
  mtbf_hours: number | null;
  mttr_hours: number | null;
  failures_count: number;
  downtime_minutes: number;
  children_count: number;
  breadcrumb: CmmsBreadcrumbItem[];
}

export interface CmmsMeterReading {
  id: string;
  asset_id: string;
  reading_value: number;
  delta: number | null;
  source: CmmsReadingSource;
  recorded_at: string;
  recorded_by: string | null;
  external_ref: string | null;
  notes: string | null;
}

export interface CmmsMeterReadingPayload {
  reading_value: number;
  recorded_at?: string | null;
  notes?: string | null;
}

export interface CmmsTelemetryPayload {
  asset_id?: string;
  asset_code?: string;
  barcode?: string;
  reading_value: number;
  recorded_at?: string | null;
  source: Exclude<CmmsReadingSource, 'manual'>;
  external_ref?: string | null;
}

export interface CmmsTelemetryBatchResult {
  accepted: number;
  rejected: number;
  results: { index: number; status: string; reading?: CmmsMeterReading; error?: string }[];
}

// --- Maintenance plans ---

export interface CmmsPlanTask {
  id?: string;
  sequence: number;
  title: string;
  description: string | null;
  task_type: CmmsTaskType;
  unit: string | null;
  min_value: number | null;
  max_value: number | null;
  is_required: boolean;
}

export interface CmmsPlanPart {
  id?: string;
  product_id: string;
  quantity: number;
  product?: { id: string; sku: string; name: string } | null;
}

export interface CmmsPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  asset_id: string;
  asset?: { id: string; code: string; name: string } | null;
  trigger_type: CmmsTriggerType;
  time_interval: number | null;
  time_unit: CmmsTimeUnit | null;
  usage_interval: number | null;
  advance_notice_days: number;
  tolerance_days: number;
  estimated_duration_minutes: number | null;
  required_skills: string[];
  safety_instructions: string | null;
  loto_procedure: string | null;
  priority: CmmsPriority;
  is_active: boolean;
  next_due_date: string | null;
  next_due_reading: number | null;
  last_completed_at: string | null;
  last_completed_reading: number | null;
  tasks: CmmsPlanTask[];
  parts: CmmsPlanPart[];
}

export interface CmmsPlanFilters {
  asset_id?: string;
  trigger_type?: CmmsTriggerType;
  is_active?: boolean;
  search?: string;
  page?: number;
  per_page?: number;
}

export type CmmsPlanPayload = Partial<
  Omit<
    CmmsPlan,
    | 'id'
    | 'asset'
    | 'next_due_date'
    | 'next_due_reading'
    | 'last_completed_at'
    | 'last_completed_reading'
  >
>;

export interface CmmsCalendarEntry {
  plan_id: string;
  plan_code: string;
  plan_name: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  due_date: string;
  trigger_type: CmmsTriggerType;
  priority: CmmsPriority;
  work_order_id: string | null;
  state: CmmsCalendarState;
}

export interface CmmsEvaluateResult {
  generated: CmmsWorkOrder[];
  count: number;
}

// --- Work orders ---

export interface CmmsWorkOrderTask {
  id: string;
  sequence: number;
  title: string;
  description: string | null;
  task_type: CmmsTaskType;
  unit: string | null;
  min_value: number | null;
  max_value: number | null;
  is_required: boolean;
  result_boolean: boolean | null;
  result_value: number | null;
  result_text: string | null;
  is_ok: boolean | null;
  completed_at: string | null;
}

export interface CmmsTimeLog {
  id: string;
  user_id: string | null;
  started_at: string;
  ended_at: string | null;
  minutes: number | null;
  notes: string | null;
}

export interface CmmsWorkOrderPart {
  id: string;
  product_id: string;
  product?: { id?: string; sku: string; name: string } | null;
  warehouse_id: string | null;
  quantity_planned: number;
  quantity_consumed: number;
  unit_cost: number | null;
  consumed_at: string | null;
}

export interface CmmsWorkOrder {
  id: string;
  number: string;
  type: CmmsWorkOrderType;
  status: CmmsWorkOrderStatus;
  priority: CmmsPriority;
  asset_id: string;
  asset?: { id: string; code: string; name: string } | null;
  plan_id: string | null;
  title: string;
  description: string | null;
  failure_mode: string | null;
  symptom: string | null;
  root_cause: string | null;
  resolution_notes: string | null;
  failed_at: string | null;
  scheduled_for: string | null;
  due_date: string | null;
  started_at: string | null;
  completed_at: string | null;
  restored_at: string | null;
  closed_at: string | null;
  downtime_minutes: number | null;
  labor_minutes: number | null;
  labor_cost: number | null;
  parts_cost: number | null;
  total_cost: number | null;
  assigned_to_user_id: string | null;
  technician_id: string | null;
  requested_by: string | null;
  created_at: string;
  tasks?: CmmsWorkOrderTask[];
  time_logs?: CmmsTimeLog[];
  parts?: CmmsWorkOrderPart[];
  allowed_transitions?: CmmsWorkOrderStatus[];
}

export interface CmmsWorkOrderFilters {
  type?: CmmsWorkOrderType;
  status?: CmmsWorkOrderStatus;
  priority?: CmmsPriority;
  asset_id?: string;
  assigned_to_user_id?: string;
  search?: string;
  from?: string;
  to?: string;
  overdue?: boolean;
  page?: number;
  per_page?: number;
}

export interface CmmsWorkOrderPayload {
  type?: CmmsWorkOrderType;
  priority?: CmmsPriority;
  asset_id?: string;
  title?: string;
  description?: string | null;
  failure_mode?: string | null;
  symptom?: string | null;
  root_cause?: string | null;
  resolution_notes?: string | null;
  scheduled_for?: string | null;
  due_date?: string | null;
  assigned_to_user_id?: string | null;
  technician_id?: string | null;
}

export interface CmmsBreakdownPayload {
  asset_id: string;
  title: string;
  symptom?: string | null;
  failure_mode?: string | null;
  description?: string | null;
  priority?: CmmsPriority;
  failed_at?: string | null;
}

export interface CmmsTransitionPayload {
  to: CmmsWorkOrderStatus;
  notes?: string | null;
  root_cause?: string | null;
  resolution_notes?: string | null;
  failure_mode?: string | null;
  restored_at?: string | null;
}

export interface CmmsAssignPayload {
  assigned_to_user_id?: string | null;
  technician_id?: string | null;
  scheduled_for?: string | null;
}

export interface CmmsTaskResultPayload {
  result_boolean?: boolean | null;
  result_value?: number | null;
  result_text?: string | null;
  notes?: string | null;
}

export interface CmmsTimeLogPayload {
  started_at: string;
  ended_at: string;
  notes?: string | null;
}

export interface CmmsWorkOrderPartPayload {
  product_id: string;
  warehouse_id: string;
  quantity: number;
}

// --- Spare parts and reorders ---

export interface CmmsSparePart {
  id: string;
  asset_id: string;
  asset?: { id: string; code: string; name: string } | null;
  product_id: string;
  product?: { id: string; sku: string; name: string } | null;
  warehouse_id: string | null;
  is_critical: boolean;
  recommended_quantity: number;
  lead_time_days: number | null;
  reorder_point: number | null;
  min_stock: number | null;
  safety_stock: number | null;
  reorder_quantity: number | null;
  on_hand: number;
  health: CmmsStockHealth;
}

export interface CmmsSparePartFilters {
  health?: CmmsStockHealth;
  asset_id?: string;
  is_critical?: boolean;
  search?: string;
  page?: number;
  per_page?: number;
}

export type CmmsSparePartPayload = Partial<
  Pick<
    CmmsSparePart,
    | 'asset_id'
    | 'product_id'
    | 'warehouse_id'
    | 'is_critical'
    | 'recommended_quantity'
    | 'lead_time_days'
    | 'reorder_point'
    | 'min_stock'
    | 'safety_stock'
    | 'reorder_quantity'
  >
>;

export interface CmmsReorderRequest {
  id: string;
  number: string;
  spare_part_id: string | null;
  product_id: string;
  product?: { sku: string; name: string } | null;
  warehouse_id: string | null;
  quantity: number;
  status: CmmsReorderStatus;
  trigger: CmmsReorderTrigger;
  work_order_id: string | null;
  purchase_requisition_id: string | null;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  notes: string | null;
}

export interface CmmsReorderFilters {
  status?: CmmsReorderStatus;
  page?: number;
  per_page?: number;
}

// --- Reports ---

export interface CmmsDashboard {
  mtbf_hours: number | null;
  mttr_hours: number | null;
  availability_percentage: number | null;
  failures_count: number;
  downtime_minutes: number;
  open_work_orders: number;
  overdue_work_orders: number;
  preventive_ratio: number | null;
  maintenance_cost: { labor: number; parts: number; total: number };
  work_orders_by_status: Partial<Record<CmmsWorkOrderStatus, number>>;
  work_orders_by_type: Partial<Record<CmmsWorkOrderType, number>>;
}

export interface CmmsReportFilters {
  from?: string;
  to?: string;
  asset_id?: string;
  asset_level?: CmmsAssetLevel;
}

export interface CmmsReliabilityRow {
  asset_id: string;
  code: string;
  name: string;
  asset_level: CmmsAssetLevel;
  parent_id: string | null;
  failures_count: number;
  downtime_minutes: number;
  mttr_hours: number | null;
  mtbf_hours: number | null;
  availability_percentage: number | null;
  operating_hours: number;
}

export interface CmmsParetoRow {
  id: string | null;
  label: string;
  count: number;
  downtime_minutes: number;
  cumulative_percentage: number;
}

export interface CmmsCosts {
  by_asset: {
    asset_id: string;
    code: string;
    name: string;
    labor: number;
    parts: number;
    total: number;
  }[];
  by_month: { month: string; labor: number; parts: number; total: number }[];
}

// Contracts of the Industrial EAM / CMMS module (Mod 149, issue #395). Base URL `/api/v1/eam`, envelope `{ success, message, data, meta }`.

// --- Enumerations (string values exactly as the API sends them; the labels come from `GET /eam/catalogs`) ---

export const EAM_ASSET_STATUSES = [
  'operational',
  'under_maintenance',
  'breakdown_stopped',
  'decommissioned',
] as const;
export type EamAssetStatus = (typeof EAM_ASSET_STATUSES)[number];

export const EAM_CRITICALITIES = ['A_CriticalBottleneck', 'B_Important', 'C_Standard'] as const;
export type EamCriticality = (typeof EAM_CRITICALITIES)[number];

export const EAM_HIERARCHY_LEVELS = [
  'plant',
  'department',
  'line',
  'machine',
  'subassembly',
] as const;
export type EamHierarchyLevel = (typeof EAM_HIERARCHY_LEVELS)[number];

export const EAM_TRIGGER_TYPES = [
  'CalendarDays',
  'RunningHoursInterval',
  'ProductionStrokesInterval',
  'IoTThreshold_Mod163',
] as const;
export type EamTriggerType = (typeof EAM_TRIGGER_TYPES)[number];

export const EAM_MAINTENANCE_TYPES = [
  'Preventive',
  'Predictive',
  'CorrectiveBreakdown',
  'SafetyInspection',
] as const;
export type EamMaintenanceType = (typeof EAM_MAINTENANCE_TYPES)[number];

export const EAM_PRIORITIES = ['Low', 'Medium', 'High', 'CriticalLineStop'] as const;
export type EamPriority = (typeof EAM_PRIORITIES)[number];

export const EAM_WO_STATUSES = [
  'Open',
  'Assigned',
  'LotoLocked',
  'InProgress',
  'PendingParts',
  'Completed',
  'VerifiedClosed',
  'Cancelled',
] as const;
export type EamWorkOrderStatus = (typeof EAM_WO_STATUSES)[number];

export const EAM_JURISDICTIONS = ['CH_SUVA', 'IT_DLGS81'] as const;
export type EamJurisdiction = (typeof EAM_JURISDICTIONS)[number];

export const EAM_OUTCOMES = ['Compliant', 'CompliantWithNotes', 'NonCompliantBlocked'] as const;
export type EamOutcome = (typeof EAM_OUTCOMES)[number];

export const EAM_TAX_CREDIT_PROGRAMS = ['none', 'industria_4_0', 'transizione_5_0'] as const;
export type EamTaxCreditProgram = (typeof EAM_TAX_CREDIT_PROGRAMS)[number];

export const EAM_COUNTER_SOURCES = ['manual', 'mes', 'iot', 'api'] as const;
export type EamCounterSource = (typeof EAM_COUNTER_SOURCES)[number];

export const EAM_CALENDAR_KINDS = [
  'production',
  'preventive',
  'breakdown',
  'safety_inspection',
  'capacity_block',
] as const;
export type EamCalendarKind = (typeof EAM_CALENDAR_KINDS)[number];

export type EamReportedVia = 'qr' | 'terminal' | 'api' | 'manual' | 'plan';
export type EamSpareHealth = 'ok' | 'low' | 'out';
export type EamReorderStatus = 'none' | 'reorder_needed' | 'ordered';
export type EamScheduleStatus = 'overdue' | 'due_soon' | 'ok';
export type EamFailureLevel =
  'equipment_class' | 'failure_mode' | 'failure_mechanism' | 'failure_cause';

/** The enumeration names of `catalogs.enums`. */
export const EAM_ENUM_NAMES = [
  'assetStatus',
  'criticalityClass',
  'hierarchyLevel',
  'triggerType',
  'maintenanceType',
  'priority',
  'workOrderStatus',
  'jurisdiction',
  'outcome',
  'taxCreditProgram',
  'counterSource',
  'spareHealth',
] as const;
export type EamEnumName = (typeof EAM_ENUM_NAMES)[number];

// --- Envelope ---

export interface EamPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface EamEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: EamPageMeta;
}

// --- Dictionary and catalogs ---

export interface EamDictionary {
  locale: string;
  texts: Record<string, string>;
}

export interface EamFailureCode {
  code: string;
  level: EamFailureLevel;
  parent_code: string | null;
  label: string;
  description: string | null;
}

export interface EamChecklistStep {
  step: number;
  text: string;
}

export interface EamChecklistTemplate {
  code: string;
  jurisdiction: EamJurisdiction;
  kind: 'loto' | 'inspection';
  title: string;
  steps: EamChecklistStep[];
}

export interface EamJurisdictionInfo {
  code: EamJurisdiction;
  label: string;
  regulation: string;
  authority_bodies: string[];
}

export interface EamEnumOption {
  value: string;
  label: string;
}

export interface EamCatalogs {
  failure_codes: EamFailureCode[];
  checklist_templates: EamChecklistTemplate[];
  jurisdictions: EamJurisdictionInfo[];
  enums: Partial<Record<EamEnumName, EamEnumOption[]>>;
}

// --- Lookups ---

export interface EamLookup {
  id: string;
  label: string;
}

export interface EamItemLookup extends EamLookup {
  sku: string;
  name: string;
  unit_cost: number | null;
}

// --- Assets ---

export interface EamAsset {
  id: string;
  parent_asset_id: string | null;
  hierarchy_level: EamHierarchyLevel;
  work_center_id: string | null;
  work_center_name: string | null;
  fixed_asset_id: string | null;
  asset_code: string;
  asset_tag_qr: string | null;
  name: string;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  commissioning_date: string | null;
  status: EamAssetStatus;
  criticality_class: EamCriticality;
  jurisdiction: EamJurisdiction | null;
  equipment_class: string | null;
  running_hours_counter: number;
  cycles_stroke_counter: number;
  last_counter_at: string | null;
  iot_metrics: Record<string, number>;
  mtbf_hours: number | null;
  mttr_minutes: number | null;
  availability_percentage: number | null;
  replacement_value: number | null;
  annual_cost_ratio_percentage: number | null;
  tax_credit_program: EamTaxCreditProgram;
  sworn_appraisal_reference: string | null;
  sworn_appraisal_date: string | null;
  responsible_user_id: string | null;
  children_count: number;
  open_work_orders: number;
  created_at: string;
}

export interface EamAssetNode extends EamAsset {
  children: EamAssetNode[];
}

export interface EamAssetFilters {
  q?: string;
  status?: EamAssetStatus;
  criticality_class?: EamCriticality;
  hierarchy_level?: EamHierarchyLevel;
  parent_asset_id?: string;
  jurisdiction?: EamJurisdiction;
  page?: number;
  per_page?: number;
}

export interface EamAssetPayload {
  parent_asset_id: string | null;
  hierarchy_level: EamHierarchyLevel;
  work_center_id: string | null;
  fixed_asset_id: string | null;
  asset_code: string;
  asset_tag_qr: string | null;
  name: string;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  commissioning_date: string | null;
  status: EamAssetStatus;
  criticality_class: EamCriticality;
  jurisdiction: EamJurisdiction | null;
  equipment_class: string | null;
  replacement_value: number | null;
  tax_credit_program: EamTaxCreditProgram;
  sworn_appraisal_reference: string | null;
  sworn_appraisal_date: string | null;
  responsible_user_id: string | null;
}

export interface EamCounterPayload {
  running_hours?: number;
  running_hours_delta?: number;
  cycles_stroke?: number;
  cycles_stroke_delta?: number;
  iot_metrics?: Record<string, number>;
  source: EamCounterSource;
  recorded_at?: string;
}

export interface EamCostBreakdown {
  parts: number;
  labor: number;
  vendor: number;
}

export interface EamWorkOrderBrief {
  id: string;
  work_order_number: string;
  asset_code: string;
  asset_name: string;
  machine_stopped_at: string | null;
  running_downtime_minutes: number | null;
  status: EamWorkOrderStatus;
}

export interface EamAssetKpis {
  asset_id: string;
  mtbf_hours: number | null;
  mttr_minutes: number | null;
  availability_percentage: number | null;
  breakdown_count: number;
  total_downtime_minutes: number;
  annual_cost: number;
  annual_cost_ratio_percentage: number | null;
  replacement_value: number | null;
  cost_breakdown: EamCostBreakdown;
  recent_work_orders: EamWorkOrderBrief[];
}

// --- Preventive plans ---

export interface EamPlanTask {
  step: number;
  description: string;
  mandatory: boolean;
}

export interface EamKitLine {
  warehouse_item_id: string;
  quantity: number;
  name?: string | null;
  sku?: string | null;
}

export interface EamLotoProcedure {
  template_code: string | null;
  steps: EamChecklistStep[];
  notes: string | null;
}

export interface EamPlan {
  id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  plan_code: string;
  title: string;
  description: string | null;
  trigger_type: EamTriggerType;
  calendar_interval_days: number | null;
  hours_interval: number | null;
  strokes_interval: number | null;
  iot_metric_key: string | null;
  iot_threshold_value: number | null;
  last_triggered_at: string | null;
  last_triggered_hours: number | null;
  last_triggered_strokes: number | null;
  next_due_date: string | null;
  next_due_hours: number | null;
  next_due_strokes: number | null;
  checklist_tasks: EamPlanTask[];
  required_spare_parts_kit: EamKitLine[];
  estimated_downtime_minutes: number | null;
  requires_loto: boolean;
  safety_lockout_procedure_loto: EamLotoProcedure | null;
  is_active: boolean;
  is_overdue: boolean;
}

export interface EamPlanFilters {
  asset_id?: string;
  trigger_type?: EamTriggerType;
  is_active?: 0 | 1;
  overdue?: 0 | 1;
  page?: number;
  per_page?: number;
}

export interface EamPlanPayload {
  asset_id: string;
  plan_code: string;
  title: string;
  description: string | null;
  trigger_type: EamTriggerType;
  calendar_interval_days: number | null;
  hours_interval: number | null;
  strokes_interval: number | null;
  iot_metric_key: string | null;
  iot_threshold_value: number | null;
  checklist_tasks: EamPlanTask[];
  required_spare_parts_kit: { warehouse_item_id: string; quantity: number }[];
  estimated_downtime_minutes: number | null;
  requires_loto: boolean;
  safety_lockout_procedure_loto: EamLotoProcedure | null;
  is_active: boolean;
}

export interface EamEvaluateResult {
  evaluated: number;
  generated: EamWorkOrderBrief[];
  skipped: number;
}

// --- Work orders ---

export interface EamWorkOrderAsset {
  id: string;
  asset_code: string;
  name: string;
  status: EamAssetStatus;
  criticality_class: EamCriticality;
  work_center_id: string | null;
}

export interface EamLotoSignOff {
  completed_steps: number[];
  signed_at: string | null;
  signed_by: string | null;
  padlock_reference: string | null;
  photo_references: string[];
}

export interface EamWorkOrderPart {
  id: string;
  warehouse_item_id: string;
  warehouse_id: string | null;
  name: string;
  sku: string | null;
  reserved_qty: number;
  consumed_qty: number;
  unit_cost: number | null;
}

export interface EamWorkOrder {
  id: string;
  work_order_number: string;
  asset_id: string;
  asset: EamWorkOrderAsset | null;
  plan_id: string | null;
  plan_title: string | null;
  /** The checklist of the plan: the execution checklist of a preventive work order. */
  plan_tasks: EamPlanTask[];
  maintenance_type: EamMaintenanceType;
  priority: EamPriority;
  status: EamWorkOrderStatus;
  failure_code_iso14224: string | null;
  failure_description: string | null;
  root_cause_analysis: string | null;
  resolution_notes: string | null;
  reported_by_operator_id: string | null;
  assigned_technician_id: string | null;
  assigned_technician_name: string | null;
  external_vendor_id: string | null;
  external_vendor_name: string | null;
  external_vendor_cost: number | null;
  internal_labor_hours: number | null;
  internal_labor_cost: number | null;
  spare_parts_total_cost: number | null;
  total_cost: number | null;
  machine_stopped_at: string | null;
  machine_restarted_at: string | null;
  actual_downtime_minutes: number | null;
  running_downtime_minutes: number | null;
  requires_loto: boolean;
  loto_steps: EamChecklistStep[];
  loto_template_code: string | null;
  safety_permit_signed: boolean;
  loto_checklist_completed: EamLotoSignOff | null;
  operator_signature_hash: string | null;
  technician_signature_hash: string | null;
  reported_via: EamReportedVia | null;
  scheduled_for: string | null;
  started_at: string | null;
  completed_at: string | null;
  verified_at: string | null;
  spare_parts: EamWorkOrderPart[];
  created_at: string;
}

export interface EamWorkOrderFilters {
  status?: EamWorkOrderStatus;
  maintenance_type?: EamMaintenanceType;
  priority?: EamPriority;
  asset_id?: string;
  assigned_technician_id?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface EamWorkOrderPayload {
  asset_id?: string;
  plan_id?: string | null;
  maintenance_type?: EamMaintenanceType;
  priority?: EamPriority;
  failure_description?: string | null;
  scheduled_for?: string | null;
  assigned_technician_id?: string | null;
  external_vendor_id?: string | null;
  requires_loto?: boolean;
}

export interface EamBreakdownPayload {
  asset_tag_qr?: string;
  asset_id?: string;
  failure_description: string;
  failure_code_iso14224?: string;
  priority?: EamPriority;
  assigned_technician_id?: string;
  external_vendor_id?: string;
}

export interface EamAssignPayload {
  assigned_technician_id?: string | null;
  external_vendor_id?: string | null;
}

export interface EamLotoSignPayload {
  completed_steps: number[];
  padlock_reference?: string;
  photo_references?: string[];
  signature: string;
}

export interface EamConsumePartsPayload {
  parts: {
    warehouse_item_id: string;
    warehouse_id?: string;
    consumed_qty: number;
    unit_cost?: number;
  }[];
}

export interface EamCompletePayload {
  failure_code_iso14224?: string;
  root_cause_analysis?: string;
  resolution_notes?: string;
  internal_labor_hours: number;
  internal_labor_cost?: number;
  external_vendor_cost?: number;
  operator_signature: string;
  technician_signature: string;
  inspection_outcome?: EamOutcome;
  inspector_name?: string;
  inspector_license_or_body?: string;
  next_mandatory_inspection_date?: string;
  machine_restarted_at?: string;
}

// --- Spares ---

export interface EamCriticalSpare {
  id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  warehouse_item_id: string;
  item_name: string;
  sku: string | null;
  min_stock_threshold: number;
  reorder_qty: number;
  lead_time_days: number;
  is_critical_spare: boolean;
  on_hand: number;
  reserved_qty: number;
  available_qty: number;
  health: EamSpareHealth;
  reorder_status: EamReorderStatus;
}

export interface EamSpareFilters {
  asset_id?: string;
  health?: EamSpareHealth;
  only_low?: 1;
  page?: number;
  per_page?: number;
}

export interface EamSparePayload {
  asset_id: string;
  warehouse_item_id: string;
  min_stock_threshold: number;
  reorder_qty: number;
  lead_time_days: number;
  is_critical_spare: boolean;
}

// --- Calendar ---

export interface EamCalendarItem {
  id: string;
  kind: EamCalendarKind;
  title: string;
  asset_id: string | null;
  work_center_id: string | null;
  work_order_id: string | null;
  starts_at: string;
  ends_at: string | null;
  status: string | null;
  /** A production slot that overlaps a maintenance slot of the same work centre. */
  conflict: boolean;
}

export interface EamCalendar {
  from: string;
  to: string;
  items: EamCalendarItem[];
}

// --- Safety register ---

export interface EamRegisterEntry {
  id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  work_order_id: string | null;
  work_order_number: string | null;
  jurisdiction: EamJurisdiction;
  regulation_reference: string | null;
  inspection_type: string;
  checklist_snapshot: Record<string, unknown> | null;
  outcome: EamOutcome;
  next_mandatory_inspection_date: string | null;
  inspector_name: string | null;
  inspector_license_or_body: string | null;
  notes: string | null;
  digital_signature_payload: string | null;
  previous_hash: string | null;
  entry_hash: string;
  signed_at: string;
}

export interface EamRegisterFilters {
  jurisdiction?: EamJurisdiction;
  asset_id?: string;
  outcome?: EamOutcome;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface EamInspectionSchedule {
  id: string;
  asset_id: string;
  asset_code: string;
  asset_name: string;
  jurisdiction: EamJurisdiction;
  inspection_type: string;
  regulation_reference: string | null;
  inspecting_body: string | null;
  interval_months: number;
  last_inspected_on: string | null;
  next_due_on: string | null;
  days_to_due: number | null;
  status: EamScheduleStatus;
  findings: string[];
  is_active: boolean;
}

export interface EamSchedulePayload {
  asset_id: string;
  jurisdiction: EamJurisdiction;
  inspection_type: string;
  regulation_reference: string | null;
  inspecting_body: string | null;
  interval_months: number;
  last_inspected_on: string | null;
  is_active: boolean;
}

export interface EamInspectionPayload {
  asset_id: string;
  jurisdiction?: EamJurisdiction;
  inspection_type: string;
  outcome: EamOutcome;
  checklist_template_code?: string;
  checklist_results?: Record<string, boolean>;
  next_mandatory_inspection_date?: string;
  inspector_name: string;
  inspector_license_or_body: string;
  notes?: string;
}

// --- Dashboard ---

export interface EamCostAlert {
  asset_id: string;
  asset_code: string;
  name: string;
  ratio_percentage: number;
  replacement_value: number;
  annual_cost: number;
}

export interface EamDashboard {
  fleet_availability_percentage: number | null;
  mean_mtbf_hours: number | null;
  mean_mttr_minutes: number | null;
  open_breakdowns: number;
  overdue_preventive_plans: number;
  critical_spares_below_min: number;
  assets_total: number;
  assets_by_status: Partial<Record<EamAssetStatus, number>>;
  open_work_orders_by_status: Partial<Record<EamWorkOrderStatus, number>>;
  due_inspections_30d: number;
  cost_ratio_alerts: EamCostAlert[];
  recent_breakdowns: EamWorkOrderBrief[];
}

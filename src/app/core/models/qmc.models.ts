/**
 * Integrated QMS + CMMS (Mod 066, issue #199), `/api/v1/qmc/*`. The shapes mirror the resources and the form requests of the
 * `QualityMaintenance` API module: decimals are numbers, dates are `Y-m-d`, timestamps are ISO 8601.
 */

export interface QmcPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface QmcEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: QmcPageMeta;
}

/** A page of a list: the items and the pagination meta of the envelope. */
export interface QmcPage<T> {
  items: T[];
  meta: QmcPageMeta | null;
}

/** A result with the message the API wrote in the language of the request. */
export interface QmcResult<T> {
  data: T;
  message: string;
}

/** RFC 7807 problem details; `message` is tolerated for the older envelope errors. */
export interface QmcProblem {
  title?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

// --- Enumerations (the lists mirror the constants of the API models) ---

export const QMC_INSPECTION_SCOPES = ['incoming', 'in_process', 'final', 'periodic'] as const;
export type QmcInspectionScope = (typeof QMC_INSPECTION_SCOPES)[number];

export const QMC_PLAN_STATUSES = ['draft', 'active', 'obsolete'] as const;
export type QmcPlanStatus = (typeof QMC_PLAN_STATUSES)[number];

export const QMC_SAMPLING_METHODS = ['full', 'fixed', 'aql'] as const;
export type QmcSamplingMethod = (typeof QMC_SAMPLING_METHODS)[number];

export const QMC_INSPECTION_TYPES = ['quantitative', 'qualitative', 'attribute'] as const;
export type QmcInspectionType = (typeof QMC_INSPECTION_TYPES)[number];

export const QMC_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type QmcSeverity = (typeof QMC_SEVERITIES)[number];

export const QMC_INSPECTION_STATUSES = [
  'pending',
  'in_progress',
  'passed',
  'conditionally_approved',
  'rejected',
] as const;
export type QmcInspectionStatus = (typeof QMC_INSPECTION_STATUSES)[number];

export const QMC_FINAL_INSPECTION_STATUSES = [
  'passed',
  'conditionally_approved',
  'rejected',
] as const;
export type QmcFinalInspectionStatus = (typeof QMC_FINAL_INSPECTION_STATUSES)[number];

export const QMC_OUTCOMES = ['pass', 'warning_near_limit', 'fail'] as const;
export type QmcOutcome = (typeof QMC_OUTCOMES)[number];

export const QMC_QUALITATIVE_RESULTS = ['pass', 'fail'] as const;
export type QmcQualitativeResult = (typeof QMC_QUALITATIVE_RESULTS)[number];

export const QMC_REFERENCE_TYPES = [
  'supplier',
  'customer',
  'production_order',
  'purchase_receipt',
  'other',
] as const;
export type QmcReferenceType = (typeof QMC_REFERENCE_TYPES)[number];

export const QMC_NCR_SOURCES = [
  'supplier',
  'customer_complaint',
  'internal',
  'audit',
  'manufacturing',
] as const;
export type QmcNcrSource = (typeof QMC_NCR_SOURCES)[number];

export const QMC_NCR_STATUSES = [
  'draft',
  'open',
  'under_investigation',
  'containment_applied',
  'capa_in_progress',
  'verification',
  'closed',
  'cancelled',
] as const;
export type QmcNcrStatus = (typeof QMC_NCR_STATUSES)[number];

export const QMC_DISPOSITIONS = [
  'quarantine',
  'rework',
  'scrap',
  'use_as_is',
  'return_to_supplier',
] as const;
export type QmcDisposition = (typeof QMC_DISPOSITIONS)[number];

export const QMC_EIGHT_D_ORIGINS = ['ncr', 'audit', 'compliance', 'other'] as const;
export type QmcEightDOrigin = (typeof QMC_EIGHT_D_ORIGINS)[number];

export const QMC_EIGHT_D_KINDS = ['corrective', 'preventive', 'both'] as const;
export type QmcEightDKind = (typeof QMC_EIGHT_D_KINDS)[number];

export const QMC_EIGHT_D_STATUSES = [
  'open',
  'in_progress',
  'completed',
  'verified',
  'cancelled',
] as const;
export type QmcEightDStatus = (typeof QMC_EIGHT_D_STATUSES)[number];

export const QMC_ACTION_TYPES = ['corrective', 'preventive', 'containment'] as const;
export type QmcActionType = (typeof QMC_ACTION_TYPES)[number];

export const QMC_ACTION_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const;
export type QmcActionStatus = (typeof QMC_ACTION_STATUSES)[number];

/** Disciplines that carry corrective actions (D3 containment, D5 and D6 corrective, D7 preventive). */
export const QMC_ACTION_DISCIPLINES = [3, 5, 6, 7] as const;

export const QMC_PREVENTION_TYPES = ['fmea', 'control_plan', 'sop', 'training', 'other'] as const;
export type QmcPreventionType = (typeof QMC_PREVENTION_TYPES)[number];

export const QMC_ISHIKAWA_CATEGORIES = [
  'man',
  'machine',
  'material',
  'method',
  'measurement',
  'environment',
] as const;
export type QmcIshikawaCategory = (typeof QMC_ISHIKAWA_CATEGORIES)[number];

export const QMC_CALIBRATION_STATUSES = [
  'calibrated',
  'due_soon',
  'overdue',
  'out_of_service',
] as const;
export type QmcCalibrationStatus = (typeof QMC_CALIBRATION_STATUSES)[number];

export const QMC_CRITICALITIES = ['low', 'medium', 'high', 'critical'] as const;
export type QmcCriticality = (typeof QMC_CRITICALITIES)[number];

export const QMC_OPERATIONAL_STATUSES = [
  'operational',
  'degraded',
  'under_maintenance',
  'breakdown',
  'decommissioned',
] as const;
export type QmcOperationalStatus = (typeof QMC_OPERATIONAL_STATUSES)[number];

export const QMC_NODE_TYPES = ['site', 'line', 'machine', 'sub_assembly'] as const;
export type QmcNodeType = (typeof QMC_NODE_TYPES)[number];

export const QMC_PLAN_STRATEGIES = ['preventive', 'predictive'] as const;
export type QmcPlanStrategy = (typeof QMC_PLAN_STRATEGIES)[number];

export const QMC_MAINTENANCE_TYPES = [
  'preventive',
  'predictive',
  'condition_based',
  'calibration',
] as const;
export type QmcMaintenanceType = (typeof QMC_MAINTENANCE_TYPES)[number];

export const QMC_TRIGGER_TYPES = ['time', 'meter', 'time_or_meter'] as const;
export type QmcTriggerType = (typeof QMC_TRIGGER_TYPES)[number];

export const QMC_RECURRENCE_UNITS = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
  'custom',
] as const;
export type QmcRecurrenceUnit = (typeof QMC_RECURRENCE_UNITS)[number];

export const QMC_CONDITION_DIRECTIONS = ['above', 'below'] as const;
export type QmcConditionDirection = (typeof QMC_CONDITION_DIRECTIONS)[number];

export const QMC_CONDITION_STATUSES = ['normal', 'warning', 'critical'] as const;
export type QmcConditionStatus = (typeof QMC_CONDITION_STATUSES)[number];

export const QMC_WO_KINDS = [
  'preventive',
  'predictive',
  'corrective',
  'breakdown',
  'calibration',
  'safety_compliance',
] as const;
export type QmcWoKind = (typeof QMC_WO_KINDS)[number];

export const QMC_WO_STATUSES = [
  'draft',
  'scheduled',
  'in_progress',
  'waiting_parts',
  'completed',
  'verified',
  'cancelled',
] as const;
export type QmcWoStatus = (typeof QMC_WO_STATUSES)[number];

export const QMC_WO_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type QmcWoPriority = (typeof QMC_WO_PRIORITIES)[number];

export type QmcAlertType =
  | 'calibration_overdue'
  | 'breakdown_open'
  | 'capa_overdue'
  | 'eight_d_overdue'
  | 'condition_critical';
export type QmcAlertSeverity = 'high' | 'critical';

// --- Inspection plans ---

export interface QmcInspectionStandards {
  iso_9001?: boolean;
  iatf_16949?: boolean;
  gmp?: boolean;
}

export interface QmcInspectionPlanItem {
  id: string;
  characteristic_code: string;
  name: string;
  inspection_type: QmcInspectionType;
  unit: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  warning_margin_pct: number | null;
  severity: QmcSeverity | null;
  instrument_type: string | null;
  is_mandatory: boolean;
  sort_order: number;
  max_defects: number | null;
  notes: string | null;
}

export interface QmcInspectionPlan {
  id: string;
  code: string;
  name: string;
  revision: number;
  status: QmcPlanStatus;
  scope: QmcInspectionScope;
  item_id: string | null;
  item_category: string | null;
  production_order_id: string | null;
  production_order_reference: string | null;
  standards: QmcInspectionStandards | null;
  sampling_method: QmcSamplingMethod;
  aql_level: string | null;
  sample_size: number | null;
  description: string | null;
  is_active: boolean;
  previous_revision_id: string | null;
  items_count: number | null;
  items?: QmcInspectionPlanItem[];
  created_at: string | null;
}

export interface QmcInspectionPlanItemPayload {
  characteristic_code: string;
  name: string;
  inspection_type: QmcInspectionType;
  unit?: string | null;
  nominal?: number | null;
  lsl?: number | null;
  usl?: number | null;
  warning_margin_pct?: number | null;
  severity?: QmcSeverity | null;
  instrument_type?: string | null;
  is_mandatory?: boolean;
  sort_order?: number;
  max_defects?: number | null;
  notes?: string | null;
}

export interface QmcInspectionPlanPayload {
  code?: string;
  name?: string;
  scope?: QmcInspectionScope;
  item_id?: string | null;
  item_category?: string | null;
  production_order_id?: string | null;
  production_order_reference?: string | null;
  standards?: QmcInspectionStandards | null;
  sampling_method?: QmcSamplingMethod;
  aql_level?: string | null;
  sample_size?: number | null;
  description?: string | null;
  is_active?: boolean;
  items?: QmcInspectionPlanItemPayload[];
}

// --- Inspections ---

export interface QmcInspectionResult {
  id: string;
  plan_item_id: string | null;
  characteristic_code: string;
  name: string;
  inspection_type: QmcInspectionType;
  unit: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  warning_margin_pct: number | null;
  severity: QmcSeverity | null;
  is_mandatory: boolean;
  max_defects: number | null;
  sort_order: number;
  measured_value: number | null;
  defect_count: number | null;
  qualitative_result: QmcQualitativeResult | null;
  outcome: QmcOutcome | null;
  instrument_id: string | null;
  measured_at: string | null;
  notes: string | null;
}

export interface QmcInspectionSummary {
  total: number;
  recorded: number;
  failed: number;
  near_limit: number;
}

export interface QmcInspection {
  id: string;
  number: string;
  plan_id: string;
  plan_code: string | null;
  plan_name: string | null;
  plan_revision: number | null;
  type: QmcInspectionScope | null;
  status: QmcInspectionStatus;
  computed_status: QmcInspectionStatus | null;
  lot_number: string | null;
  serial_number: string | null;
  reference_type: QmcReferenceType | null;
  reference_id: string | null;
  reference_label: string | null;
  inspector_id: string | null;
  instrument_id: string | null;
  inspected_at: string | null;
  quantity_inspected: number | null;
  quantity_rejected: number | null;
  disposition_notes: string | null;
  overridden_by: string | null;
  auto_ncr: boolean;
  ncr_id: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string | null;
  summary?: QmcInspectionSummary;
  results?: QmcInspectionResult[];
}

export interface QmcStartInspectionPayload {
  plan_id: string;
  lot_number?: string | null;
  serial_number?: string | null;
  reference_type?: QmcReferenceType | null;
  reference_id?: string | null;
  reference_label?: string | null;
  inspector_id?: string | null;
  quantity_inspected?: number | null;
  auto_ncr?: boolean;
}

export interface QmcResultInput {
  characteristic_code: string;
  measured_value?: number | null;
  defect_count?: number | null;
  qualitative_result?: QmcQualitativeResult | null;
  instrument_id?: string | null;
  measured_at?: string | null;
  notes?: string | null;
}

export interface QmcRecordResultsPayload {
  instrument_id?: string | null;
  results: QmcResultInput[];
}

export interface QmcCompleteInspectionPayload {
  auto_ncr?: boolean;
  override_status?: QmcFinalInspectionStatus | null;
  disposition_notes?: string | null;
  quantity_inspected?: number | null;
  quantity_rejected?: number | null;
}

// --- Non-conformities ---

export interface QmcNcrCapaAction {
  id: string;
  number: string;
  type: string;
  title: string;
  status: string;
  owner_id: string | null;
  due_date: string | null;
}

export interface QmcNcrEightDLink {
  id: string;
  number: string;
  title: string;
  status: QmcEightDStatus;
  current_discipline: number;
}

export interface QmcNcr {
  id: string;
  number: string;
  title: string;
  description: string | null;
  source: QmcNcrSource;
  severity: QmcSeverity;
  status: string;
  effective_status: string;
  extended_status: QmcNcrStatus | null;
  detected_at: string | null;
  detected_by: string | null;
  owner_id: string | null;
  containment_action: string | null;
  root_cause: string | null;
  closed_at: string | null;
  closure_notes: string | null;
  product_id: string | null;
  lot_number: string | null;
  quantity_affected: number;
  quantity_defective: number;
  defect_code: string | null;
  containment_disposition: QmcDisposition | null;
  containment_applied_at: string | null;
  estimated_cost: number;
  actual_cost: number;
  due_date: string | null;
  is_overdue: boolean;
  inspection_id: string | null;
  inspection_number: string | null;
  capa_actions: QmcNcrCapaAction[];
  eight_d_reports: QmcNcrEightDLink[];
}

export interface QmcNcrPayload {
  title?: string;
  description?: string | null;
  source?: QmcNcrSource;
  severity?: QmcSeverity;
  detected_at?: string;
  owner_id?: string | null;
  root_cause?: string | null;
  containment_action?: string | null;
  product_id?: string | null;
  lot_number?: string | null;
  quantity_affected?: number;
  quantity_defective?: number;
  defect_code?: string | null;
  containment_disposition?: QmcDisposition | null;
  estimated_cost?: number;
  actual_cost?: number;
  due_date?: string | null;
  extended_status?: QmcNcrStatus;
}

export interface QmcContainmentPayload {
  disposition: QmcDisposition;
  action: string;
  quantity_affected?: number;
  quantity_defective?: number;
  estimated_cost?: number;
}

// --- 8D / CAPA ---

export interface QmcEightDTeamMember {
  user_id: string;
  role?: string | null;
}

export interface QmcEightDTeam {
  leader_id?: string | null;
  members?: QmcEightDTeamMember[];
}

export interface QmcEightDProblem {
  who?: string | null;
  what?: string | null;
  where?: string | null;
  when?: string | null;
  why?: string | null;
  how?: string | null;
  how_many?: string | null;
}

export interface QmcEightDContainmentAction {
  description: string;
  responsible_id?: string | null;
  due_date?: string | null;
  done?: boolean | null;
}

export interface QmcEightDContainment {
  actions?: QmcEightDContainmentAction[];
  effectiveness_verified?: boolean;
  verified_at?: string | null;
}

export interface QmcEightDRootCause {
  why_chain?: (string | null)[];
  ishikawa?: Partial<Record<QmcIshikawaCategory, string[]>>;
  escape_point?: string | null;
}

export interface QmcEightDPreventionItem {
  type: QmcPreventionType;
  description: string;
  done?: boolean | null;
}

export interface QmcEightDPrevention {
  items?: QmcEightDPreventionItem[];
}

export interface QmcEightDClosure {
  recognition_notes?: string | null;
  closure_notes?: string | null;
  signed_off_by?: string | null;
  signed_off_at?: string | null;
}

export interface QmcEightDAction {
  id: string;
  eight_d_id: string;
  discipline: number;
  type: QmcActionType;
  title: string;
  description: string | null;
  assignee_id: string | null;
  target_date: string | null;
  is_overdue: boolean;
  completed_at: string | null;
  evidence_document_id: string | null;
  evidence_notes: string | null;
  status: QmcActionStatus;
  capa_action_id: string | null;
}

export interface QmcEightDNcrLink {
  id: string;
  number: string;
  title: string;
  severity: QmcSeverity;
  status: string;
}

export interface QmcEightD {
  id: string;
  number: string;
  title: string;
  origin: QmcEightDOrigin;
  kind: QmcEightDKind;
  current_discipline: number;
  status: QmcEightDStatus;
  leader_id: string | null;
  target_date: string | null;
  is_overdue: boolean;
  d1_team: QmcEightDTeam | null;
  d2_problem: QmcEightDProblem | null;
  d3_containment: QmcEightDContainment | null;
  d4_root_cause: QmcEightDRootCause | null;
  d5_notes: string | null;
  d6_notes: string | null;
  d7_prevention: QmcEightDPrevention | null;
  d8_closure: QmcEightDClosure | null;
  effectiveness_verified_at: string | null;
  effectiveness_result: 'effective' | 'not_effective' | null;
  effectiveness_notes: string | null;
  opened_by: string | null;
  closed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string | null;
  actions_count: number | null;
  actions?: QmcEightDAction[];
  ncrs?: QmcEightDNcrLink[];
}

export interface QmcEightDPayload {
  title?: string;
  origin?: QmcEightDOrigin;
  kind?: QmcEightDKind;
  ncr_ids?: string[];
  leader_id?: string | null;
  target_date?: string | null;
}

/** Body of the discipline save: the fields depend on the discipline number (D1 to D8). */
export type QmcDisciplinePayload =
  | { leader_id: string; members?: QmcEightDTeamMember[] }
  | QmcEightDProblem
  | QmcEightDContainment
  | QmcEightDRootCause
  | { notes?: string | null }
  | QmcEightDPrevention
  | { recognition_notes?: string | null };

export interface QmcEightDActionPayload {
  discipline?: number;
  type?: QmcActionType;
  title?: string;
  description?: string | null;
  assignee_id?: string | null;
  target_date?: string | null;
  status?: 'in_progress' | 'cancelled';
  evidence_document_id?: string | null;
  evidence_notes?: string | null;
}

export interface QmcCompleteActionPayload {
  evidence_document_id?: string | null;
  evidence_notes?: string | null;
}

export interface QmcVerifyEffectivenessPayload {
  result: 'effective' | 'not_effective';
  notes?: string | null;
}

export interface QmcCloseEightDPayload {
  recognition_notes?: string | null;
  closure_notes?: string | null;
}

// --- Instruments ---

export interface QmcInstrumentStatus {
  id: string;
  code: string;
  name: string;
  serial_number: string | null;
  location: string | null;
  instrument_status: string;
  calibration_status: QmcCalibrationStatus;
  days_to_due: number | null;
  calibration_interval_days: number | null;
  last_calibrated_on: string | null;
  next_due_on: string | null;
}

// --- Plant assets ---

export interface QmcSparePart {
  product_id: string;
  quantity: number;
  notes?: string | null;
}

export interface QmcPlantAsset {
  asset_id: string;
  code: string;
  name: string;
  serial_number: string | null;
  parent_asset_id: string | null;
  asset_status: string;
  has_profile: boolean;
  criticality: QmcCriticality;
  operational_status: QmcOperationalStatus;
  node_type: QmcNodeType;
  manufacturer: string | null;
  model: string | null;
  operating_hours: number;
  cycle_count: number;
  hours_meter_code: string;
  cycles_meter_code: string;
  spare_parts: QmcSparePart[];
  technical_specs: Record<string, unknown>;
  open_work_orders: number;
  children?: QmcPlantAsset[];
}

export interface QmcAssetProfilePayload {
  criticality?: QmcCriticality;
  operational_status?: QmcOperationalStatus;
  node_type?: QmcNodeType;
  manufacturer?: string | null;
  model?: string | null;
  operating_hours?: number;
  cycle_count?: number;
  hours_meter_code?: string;
  spare_parts?: QmcSparePart[] | null;
  technical_specs?: Record<string, unknown> | null;
}

export interface QmcMeterPayload {
  operating_hours?: number | null;
  cycle_count?: number | null;
  read_at?: string | null;
  notes?: string | null;
}

export interface QmcMeterReading {
  id: string;
  asset_id: string;
  meter_code: string;
  reading_value: number | null;
  read_at: string | null;
  source: string | null;
  notes: string | null;
}

export interface QmcConditionReading {
  id: string;
  asset_id: string;
  rule_id: string;
  rule_name: string | null;
  parameter_code: string | null;
  unit: string | null;
  value: number | null;
  read_at: string | null;
  status: QmcConditionStatus;
  work_order_id: string | null;
  source: string | null;
}

export interface QmcAssetHistory {
  asset: QmcPlantAsset;
  plans: QmcMaintenancePlan[];
  work_orders: QmcWorkOrder[];
  meter_readings: QmcMeterReading[];
  condition_readings: QmcConditionReading[];
  summary: Record<string, number | string | null>;
}

// --- Maintenance plans and condition monitoring ---

export interface QmcChecklistItem {
  title: string;
  required?: boolean | null;
  sort?: number | null;
}

export interface QmcMaintenancePlan {
  id: string;
  plan_code: string | null;
  name: string;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  maintenance_type: QmcMaintenanceType;
  strategy: QmcPlanStrategy;
  trigger_type: QmcTriggerType;
  recurrence_unit: QmcRecurrenceUnit;
  recurrence_interval: number;
  frequency_days: number | null;
  lead_time_days: number;
  meter_code: string | null;
  meter_interval_units: number | null;
  last_meter_reading: number | null;
  next_due_meter: number | null;
  current_meter: number | null;
  last_executed_date: string | null;
  next_due_date: string | null;
  days_to_due: number | null;
  is_due: boolean;
  due_reason: 'time' | 'meter' | null;
  has_open_work_order: boolean;
  estimated_duration_hours: number | null;
  estimated_cost: number | null;
  is_active: boolean;
  checklist: QmcChecklistItem[];
  safety_instructions: string | null;
  loto_required: boolean;
  required_skills: string[];
}

export interface QmcMaintenancePlanPayload {
  plan_code?: string | null;
  asset_id?: string;
  name?: string;
  maintenance_type?: QmcMaintenanceType;
  strategy?: QmcPlanStrategy;
  trigger_type?: QmcTriggerType;
  meter_code?: string | null;
  meter_interval_units?: number | null;
  recurrence_unit?: QmcRecurrenceUnit;
  recurrence_interval?: number;
  lead_time_days?: number;
  estimated_duration_hours?: number | null;
  estimated_cost?: number | null;
  next_due_date?: string | null;
  is_active?: boolean;
  safety_instructions?: string | null;
  loto_required?: boolean;
  required_skills?: string[] | null;
  checklist?: QmcChecklistItem[] | null;
}

export interface QmcConditionRule {
  id: string;
  asset_id: string;
  asset_code: string | null;
  asset_name: string | null;
  name: string;
  parameter_code: string;
  unit: string | null;
  direction: QmcConditionDirection;
  warning_threshold: number | null;
  critical_threshold: number | null;
  plan_id: string | null;
  auto_work_order: boolean;
  cooldown_hours: number;
  is_active: boolean;
  last_triggered_at: string | null;
}

export interface QmcConditionRulePayload {
  asset_id?: string;
  name?: string;
  parameter_code?: string;
  unit?: string | null;
  direction?: QmcConditionDirection;
  warning_threshold?: number;
  critical_threshold?: number;
  plan_id?: string | null;
  auto_work_order?: boolean;
  cooldown_hours?: number;
  is_active?: boolean;
}

export interface QmcReadingInput {
  rule_id: string;
  value: number;
  read_at?: string | null;
  source?: string | null;
}

// --- Work orders ---

export interface QmcWorkOrderTask {
  id: string;
  title: string;
  is_required: boolean;
  is_done: boolean;
  done_by: string | null;
  done_at: string | null;
  notes: string | null;
  sort_order: number;
}

export interface QmcWorkOrderPart {
  id: string;
  product_id: string;
  product_name: string | null;
  warehouse_id: string | null;
  quantity: number | null;
  unit_cost: number | null;
  total_cost: number | null;
  consumed_at: string | null;
}

export interface QmcWorkOrderAsset {
  id: string;
  code: string | null;
  name: string | null;
}

export interface QmcWorkOrder {
  id: string;
  work_order_number: string;
  kind: QmcWoKind;
  status: QmcWoStatus;
  base_status: string;
  maintenance_type: string;
  priority: QmcWoPriority;
  title: string | null;
  asset_id: string;
  asset: QmcWorkOrderAsset | null;
  plan_id: string | null;
  scheduled_date: string | null;
  is_overdue: boolean;
  started_at: string | null;
  completed_at: string | null;
  assigned_technician_id: string | null;
  technicians: unknown[];
  problem_description: string | null;
  resolution_notes: string | null;
  failure_code: string | null;
  symptom: string | null;
  cause: string | null;
  remedy: string | null;
  ncr_id: string | null;
  condition_rule_id: string | null;
  stops_asset: boolean;
  waiting_parts_since: string | null;
  verified_by: string | null;
  verified_at: string | null;
  is_locked: boolean;
  downtime_hours: number | null;
  manual_downtime_minutes: number;
  estimated_cost: number | null;
  labor_cost: number | null;
  parts_cost: number | null;
  external_service_cost: number | null;
  total_cost: number | null;
  tasks_total: number;
  tasks_done: number;
  required_tasks_pending: number;
  tasks?: QmcWorkOrderTask[];
  parts?: QmcWorkOrderPart[];
}

/** The board of the work orders (`group_by=status`): one column per extended status. */
export type QmcWorkOrderBoard = Record<string, QmcWorkOrder[]>;

export interface QmcWorkOrderTaskInput {
  title: string;
  is_required?: boolean | null;
  notes?: string | null;
}

export interface QmcWorkOrderPayload {
  asset_id?: string;
  kind?: QmcWoKind;
  plan_id?: string | null;
  draft?: boolean;
  tasks?: QmcWorkOrderTaskInput[];
  title?: string | null;
  priority?: QmcWoPriority;
  scheduled_date?: string | null;
  assigned_technician_id?: string | null;
  technician_ids?: string[];
  problem_description?: string | null;
  symptom?: string | null;
  cause?: string | null;
  remedy?: string | null;
  failure_code?: string | null;
  ncr_id?: string | null;
  condition_rule_id?: string | null;
  estimated_cost?: number;
  stops_asset?: boolean;
}

export interface QmcCompleteWorkOrderPayload {
  downtime_hours?: number | null;
  labor_cost?: number;
  parts_cost?: number;
  external_service_cost?: number;
  capitalize_as_upgrade?: boolean;
  condition_after_maintenance?: string;
  resolution_notes?: string | null;
  cause?: string | null;
  remedy?: string | null;
  failure_code?: string | null;
  meter_reading?: number | null;
}

export interface QmcConsumePartPayload {
  product_id: string;
  quantity: number;
  warehouse_id?: string | null;
}

// --- KPIs ---

export interface QmcPeriod {
  from: string;
  to: string;
}

export interface QmcQmsKpis {
  period: QmcPeriod;
  inspections_completed: number;
  fpy_pct: number | null;
  pass_rate_pct: number | null;
  fail_rate_pct: number | null;
  open_ncr_by_severity: Record<QmcSeverity, number>;
  overdue_capa_8d: number;
  overdue_capa_8d_breakdown: {
    capa_actions: number;
    eight_d_reports: number;
    eight_d_actions: number;
  };
  copq: { actual_cost: number; estimated_open_cost: number; total: number };
  instruments_due_soon: number;
  instruments_overdue: number;
  instruments_out_of_service: number;
}

export interface QmcCmmsKpis {
  period: QmcPeriod;
  asset_count: number;
  failures: number;
  mtbf_hours: number | null;
  mttr_hours: number | null;
  availability_pct: number | null;
  pm_compliance_pct: number | null;
  open_breakdown_wo: number;
  total_downtime_hours: number;
  total_maintenance_cost: number;
}

export interface QmcAlert {
  type: QmcAlertType;
  severity: QmcAlertSeverity;
  label_key: string;
  reference_id: string;
  reference_label: string | null;
  due_date: string | null;
}

export interface QmcOverview {
  qms: QmcQmsKpis;
  cmms: QmcCmmsKpis;
  alerts: QmcAlert[];
}

// --- Filters ---

/** Query filters shared by the lists (the API validates the union and each list reads the ones it knows). */
export interface QmcFilters {
  q?: string | null;
  status?: string | null;
  extended_status?: string | null;
  kind?: string | null;
  type?: string | null;
  scope?: string | null;
  origin?: string | null;
  source?: string | null;
  severity?: string | null;
  priority?: string | null;
  criticality?: string | null;
  node_type?: string | null;
  strategy?: string | null;
  sampling_method?: string | null;
  reference_type?: string | null;
  lot_number?: string | null;
  asset_id?: string | null;
  parent_asset_id?: string | null;
  plan_id?: string | null;
  rule_id?: string | null;
  item_id?: string | null;
  product_id?: string | null;
  ncr_id?: string | null;
  owner_id?: string | null;
  leader_id?: string | null;
  inspector_id?: string | null;
  assignee_id?: string | null;
  from?: string | null;
  to?: string | null;
  is_active?: boolean | null;
  due?: boolean | null;
  overdue?: boolean | null;
  tree?: boolean | null;
  include_closed?: boolean | null;
  group_by?: 'status' | null;
  per_page?: number | null;
  page?: number | null;
}

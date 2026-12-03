/** Quality inspection, tolerance checks, NCR and 8D / CAPA (Mod 066): wire shapes of `/api/v1/quality/*`. */

export const QI_TRIGGER_STAGES = [
  'inbound_goods_receipt',
  'in_process_routing_operation',
  'final_production_output',
  'pre_shipment',
] as const;
export type QiTriggerStage = (typeof QI_TRIGGER_STAGES)[number];

export const QI_SAMPLING_METHODS = ['every_unit', 'periodic_every_n', 'iso2859_aql'] as const;
export type QiSamplingMethod = (typeof QI_SAMPLING_METHODS)[number];

export const QI_CHECK_TYPES = [
  'pass_fail_visual',
  'quantitative_measurement',
  'photo_evidence',
  'document_upload',
] as const;
export type QiCheckType = (typeof QI_CHECK_TYPES)[number];

export const QI_INSPECTION_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;
export type QiInspectionStatus = (typeof QI_INSPECTION_STATUSES)[number];

export const QI_INSPECTION_RESULTS = ['pending', 'pass', 'conditional_pass', 'fail'] as const;
export type QiInspectionResult = (typeof QI_INSPECTION_RESULTS)[number];

export const QI_NCR_SOURCES = [
  'supplier_defect',
  'internal_production',
  'customer_complaint',
] as const;
export type QiNcrSource = (typeof QI_NCR_SOURCES)[number];

export const QI_NCR_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type QiNcrSeverity = (typeof QI_NCR_SEVERITIES)[number];

export const QI_NCR_DISPOSITIONS = [
  'pending',
  'use_as_is',
  'rework',
  'scrap',
  'return_to_vendor',
] as const;
export type QiNcrDisposition = (typeof QI_NCR_DISPOSITIONS)[number];
/** The dispositions a user can choose (everything but the initial "pending"). */
export type QiChosenDisposition = Exclude<QiNcrDisposition, 'pending'>;

export const QI_NCR_STATUSES = ['open', 'dispositioned', 'closed', 'cancelled'] as const;
export type QiNcrStatus = (typeof QI_NCR_STATUSES)[number];

export const QI_EIGHT_D_STATUSES = ['open', 'in_progress', 'closed', 'cancelled'] as const;
export type QiEightDStatus = (typeof QI_EIGHT_D_STATUSES)[number];

export const QI_DISCIPLINES = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'] as const;
export type QiDiscipline = (typeof QI_DISCIPLINES)[number];

export const QI_ACTION_KINDS = ['containment', 'corrective', 'preventive'] as const;
export type QiActionKind = (typeof QI_ACTION_KINDS)[number];

export const QI_ACTION_STATUSES = ['open', 'in_progress', 'completed', 'cancelled'] as const;
export type QiActionStatus = (typeof QI_ACTION_STATUSES)[number];

export const QI_FISHBONE_CATEGORIES = [
  'man',
  'machine',
  'material',
  'method',
  'measurement',
  'mother_nature',
] as const;
export type QiFishboneCategory = (typeof QI_FISHBONE_CATEGORIES)[number];

export const QI_VERIFICATION_OUTCOMES = ['pending', 'effective', 'not_effective'] as const;
export type QiVerificationOutcome = (typeof QI_VERIFICATION_OUTCOMES)[number];

export const QI_CERTIFICATE_TYPES = ['2.1', '3.1'] as const;
export type QiCertificateType = (typeof QI_CERTIFICATE_TYPES)[number];

/** The languages of a certificate the API renders (the Italian one serves it-IT and it-CH). */
export const QI_CERTIFICATE_LOCALES = ['it', 'de', 'fr', 'en'] as const;
export type QiCertificateLocale = (typeof QI_CERTIFICATE_LOCALES)[number];

export const QI_INSPECTION_LEVELS = ['I', 'II', 'III'] as const;
export type QiInspectionLevel = (typeof QI_INSPECTION_LEVELS)[number];

// --- Envelope and errors ---

export interface QiPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface QiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: QiPageMeta;
}

/** RFC 7807 problem: `error_key` is the dictionary key (`QI.ERR.<code>`), `errors` the field errors of a 422. */
export interface QiProblem {
  code?: string;
  error_key?: string;
  detail?: string;
  title?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

export interface QiLookups {
  trigger_stages: QiTriggerStage[];
  sampling_methods: QiSamplingMethod[];
  check_types: QiCheckType[];
  aql_levels: number[];
  inspection_levels: QiInspectionLevel[];
  inspection_statuses: QiInspectionStatus[];
  inspection_results: QiInspectionResult[];
  ncr_sources: QiNcrSource[];
  ncr_severities: QiNcrSeverity[];
  ncr_dispositions: QiNcrDisposition[];
  ncr_statuses: QiNcrStatus[];
  eight_d_statuses: QiEightDStatus[];
  eight_d_disciplines: QiDiscipline[];
  action_kinds: QiActionKind[];
  action_statuses: QiActionStatus[];
  fishbone_categories: QiFishboneCategory[];
  verification_outcomes: QiVerificationOutcome[];
  certificate_types: QiCertificateType[];
}

// --- Control plans ---

export interface QiPlanParameter {
  id: string;
  sequence: number;
  name: string;
  check_type: QiCheckType;
  nominal_value: number | null;
  lower_limit: number | null;
  upper_limit: number | null;
  unit: string | null;
  is_critical: boolean;
  instrument_type?: string | null;
}

export interface QiControlPlan {
  id: string;
  code: string;
  name: string;
  version: number;
  product_id: string | null;
  product_category_id: string | null;
  trigger_stage: QiTriggerStage;
  sampling_method: QiSamplingMethod;
  sampling_every_n: number | null;
  aql: number | null;
  inspection_level: QiInspectionLevel | null;
  is_active: boolean;
  is_mandatory: boolean;
  instructions: string | null;
  parameters?: QiPlanParameter[];
  created_at: string | null;
}

export interface QiParameterPayload {
  name: string;
  check_type: QiCheckType;
  nominal_value: number | null;
  lower_limit: number | null;
  upper_limit: number | null;
  unit: string | null;
  is_critical: boolean;
  instrument_type: string | null;
  sequence: number;
}

export interface QiControlPlanPayload {
  code?: string;
  name: string;
  product_id: string | null;
  product_category_id: string | null;
  trigger_stage: QiTriggerStage;
  sampling_method: QiSamplingMethod;
  sampling_every_n: number | null;
  aql: number | null;
  inspection_level: QiInspectionLevel;
  is_active: boolean;
  is_mandatory: boolean;
  instructions: string | null;
  parameters?: QiParameterPayload[];
}

export interface QiControlPlanFilters {
  stage?: QiTriggerStage | '';
  product_id?: string;
  product_category_id?: string;
  active?: boolean | '';
  q?: string;
  page?: number;
  per_page?: number;
}

export interface QiAqlPlan {
  code_letter: string;
  sample_size: number;
  accept: number;
  reject: number;
  aql: number;
  inspection_level: QiInspectionLevel;
  lot_size: number;
  full_inspection: boolean;
}

export interface QiAqlQuery {
  lot_size: number;
  aql: number;
  level: QiInspectionLevel;
}

// --- Inspections ---

export interface QiInspectionPlanRef {
  id: string;
  code: string;
  name: string;
  instructions: string | null;
  sampling_method: QiSamplingMethod;
}

export interface QiMeasurement {
  id: string;
  parameter_id: string;
  sample_index: number;
  measured_value: number | null;
  passed: boolean | null;
  note: string | null;
  attachment_name: string | null;
  has_attachment: boolean;
}

export interface QiInspection {
  id: string;
  number: string;
  control_plan_id: string;
  plan_version: number;
  plan?: QiInspectionPlanRef | null;
  trigger_stage: QiTriggerStage;
  source_type: string | null;
  source_id: string | null;
  source_reference: string | null;
  product_id: string | null;
  lot_id: string | null;
  lot_code: string | null;
  serial_number: string | null;
  supplier_id: string | null;
  customer_id: string | null;
  inspector_id: string | null;
  lot_quantity: number;
  sample_size: number | null;
  accept_number: number | null;
  reject_number: number | null;
  inspected_at: string | null;
  status: QiInspectionStatus;
  result: QiInspectionResult;
  concession_notes: string | null;
  conceded_by: string | null;
  blocks_release: boolean;
  ncr_id: string | null;
  completed_at: string | null;
  parameters?: QiPlanParameter[];
  measurements?: QiMeasurement[];
  created_at: string | null;
}

export interface QiInspectionFilters {
  status?: QiInspectionStatus | '';
  stage?: QiTriggerStage | '';
  result?: QiInspectionResult | '';
  product_id?: string;
  lot_id?: string;
  source_type?: string;
  source_id?: string;
  control_plan_id?: string;
  page?: number;
  per_page?: number;
}

export interface QiTriggerPayload {
  trigger_stage: QiTriggerStage;
  quantity: number;
  product_id?: string | null;
  control_plan_id?: string | null;
  lot_code?: string | null;
  serial_number?: string | null;
  source_reference?: string | null;
  supplier_id?: string | null;
  inspector_id?: string | null;
}

export interface QiMeasurementInput {
  parameter_id: string;
  sample_index: number;
  measured_value?: number | null;
  passed?: boolean | null;
  note?: string | null;
}

export interface QiMeasurementsPayload {
  measurements: QiMeasurementInput[];
  complete: boolean;
}

export interface QiEvidencePayload {
  parameter_id: string;
  sample_index: number;
  file: File;
  note?: string | null;
}

export interface QiCertificate {
  id: string;
  number: string;
  inspection_id: string;
  certificate_type: QiCertificateType;
  locale: string;
  file_size: number | null;
  delivery_note_id: string | null;
  generated_at: string | null;
}

export interface QiCertificatePayload {
  certificate_type: QiCertificateType;
  locale: QiCertificateLocale;
  delivery_note_id?: string | null;
}

export interface QiReleaseCheck {
  releasable: boolean;
  blocking: {
    id: string;
    number: string;
    status: QiInspectionStatus;
    result: QiInspectionResult;
  }[];
}

// --- NCR ---

export interface QiNcrCopq {
  scrap_cost: number;
  rework_labor_cost: number;
  rework_material_cost: number;
  admin_cost: number;
  return_cost: number;
  total: number;
}

export interface QiNcrDocuments {
  rework_order_id: string | null;
  scrap_writeoff_id: string | null;
  supplier_return_id: string | null;
}

export interface QiNcrEightDRef {
  id: string;
  number: string;
  status: QiEightDStatus;
  current_discipline: QiDiscipline;
}

export interface QiNcr {
  id: string;
  number: string;
  title: string;
  description: string | null;
  source_type: QiNcrSource;
  severity: QiNcrSeverity;
  status: QiNcrStatus;
  disposition: QiNcrDisposition;
  disposition_notes: string | null;
  dispositioned_at: string | null;
  inspection_id: string | null;
  product_id: string | null;
  lot_id: string | null;
  lot_code: string | null;
  serial_number: string | null;
  supplier_id: string | null;
  customer_id: string | null;
  quantity: number;
  unit: string | null;
  origin_location_id: string | null;
  quarantine_location_id: string | null;
  is_quarantined: boolean;
  concession_granted: boolean;
  currency: string;
  unit_cost: number;
  copq: QiNcrCopq;
  documents: QiNcrDocuments;
  eight_d?: QiNcrEightDRef[];
  opened_at: string | null;
  closed_at: string | null;
}

export interface QiNcrFilters {
  status?: QiNcrStatus | '';
  severity?: QiNcrSeverity | '';
  source_type?: QiNcrSource | '';
  disposition?: QiNcrDisposition | '';
  product_id?: string;
  supplier_id?: string;
  lot_id?: string;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface QiNcrPayload {
  title: string;
  description?: string | null;
  source_type: QiNcrSource;
  severity: QiNcrSeverity;
  inspection_id?: string | null;
  product_id?: string | null;
  lot_code?: string | null;
  supplier_id?: string | null;
  quantity: number;
  unit?: string | null;
  unit_cost?: number | null;
  currency?: string | null;
}

export interface QiCopqCosts {
  scrap_cost: number;
  rework_labor_cost: number;
  rework_material_cost: number;
  admin_cost: number;
  return_cost: number;
}

export interface QiNcrUpdatePayload extends Partial<QiCopqCosts> {
  title?: string;
  description?: string | null;
  severity?: QiNcrSeverity;
  quantity?: number;
  unit_cost?: number;
}

export interface QiDispositionPayload extends Partial<QiCopqCosts> {
  disposition: QiChosenDisposition;
  disposition_notes?: string | null;
}

// --- 8D ---

export interface QiProblemDescription {
  who?: string | null;
  what?: string | null;
  where?: string | null;
  when?: string | null;
  why?: string | null;
  how?: string | null;
  how_many?: string | null;
}

export interface QiWhy {
  why: string;
  answer: string;
}

export type QiIshikawa = Partial<Record<QiFishboneCategory, string[]>>;

export interface QiEightDNcrRef {
  id: string;
  number: string;
  title: string;
  severity: QiNcrSeverity;
  status: QiNcrStatus;
}

export interface QiEightDAction {
  id: string;
  kind: QiActionKind;
  description: string;
  assignee_id: string | null;
  due_date: string | null;
  status: QiActionStatus;
  completed_at: string | null;
  is_overdue: boolean;
}

export interface QiEightD {
  id: string;
  number: string;
  title: string;
  status: QiEightDStatus;
  current_discipline: QiDiscipline;
  lead_owner_id: string | null;
  team_member_ids: string[];
  problem_description: QiProblemDescription;
  five_whys: QiWhy[];
  ishikawa: QiIshikawa;
  root_cause_summary: string | null;
  implementation_notes: string | null;
  validation_notes: string | null;
  systemic_notes: string | null;
  effectiveness_check_date: string | null;
  verification_outcome: QiVerificationOutcome;
  verification_notes: string | null;
  signed_off_by: string | null;
  signed_off_at: string | null;
  closed_at: string | null;
  ncrs?: QiEightDNcrRef[];
  actions?: QiEightDAction[];
  created_at: string | null;
}

export interface QiEightDFilters {
  status?: QiEightDStatus | '';
  discipline?: QiDiscipline | '';
  q?: string;
  page?: number;
  per_page?: number;
}

export interface QiEightDCreatePayload {
  title: string;
  ncr_ids: string[];
  lead_owner_id?: string | null;
}

export interface QiEightDUpdatePayload {
  title?: string;
  lead_owner_id?: string | null;
  team_member_ids?: string[];
  problem_description?: QiProblemDescription;
  five_whys?: QiWhy[];
  ishikawa?: QiIshikawa;
  root_cause_summary?: string | null;
  implementation_notes?: string | null;
  validation_notes?: string | null;
  systemic_notes?: string | null;
  effectiveness_check_date?: string | null;
}

export interface QiActionPayload {
  kind: QiActionKind;
  description: string;
  assignee_id: string | null;
  due_date: string | null;
}

export interface QiActionUpdatePayload {
  description?: string;
  assignee_id?: string | null;
  due_date?: string | null;
  status?: QiActionStatus;
}

export interface QiVerifyPayload {
  outcome: Exclude<QiVerificationOutcome, 'pending'>;
  notes?: string | null;
}

// --- SPC and COPQ analytics ---

export interface QiSpcPoint {
  key: string;
  number: string;
  lot_code: string | null;
  inspected_at: string | null;
  n: number;
  mean: number;
  range: number;
  out_of_control: boolean;
  out_of_spec: boolean;
}

export interface QiSpcParameter {
  id: string;
  name: string;
  unit: string | null;
  nominal: number | null;
  lsl: number | null;
  usl: number | null;
  control_plan_id?: string;
}

export interface QiSpcChart {
  points: QiSpcPoint[];
  center_line: number | null;
  ucl: number | null;
  lcl: number | null;
  range_center: number | null;
  range_ucl: number | null;
  range_lcl: number | null;
  sigma: number | null;
  mean: number | null;
  cp: number | null;
  cpk: number | null;
  out_of_spec_pct: number | null;
  sample_count: number;
  subgroup_count: number;
  parameter: QiSpcParameter;
}

export interface QiSpcQuery {
  parameter_id: string;
  product_id?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export interface QiCopqGroup {
  key: string;
  count: number;
  total_copq: number;
}

export interface QiCopqAnalytics {
  kpis: {
    total_copq: number;
    open_ncrs: number;
    active_8d: number;
    first_pass_yield_pct: number | null;
    inspections_completed: number;
    quarantine_stock_value: number;
  };
  breakdown: { scrap: number; rework: number; administrative: number; return: number };
  by_period: QiCopqGroup[];
  by_severity: QiCopqGroup[];
  by_source_type: QiCopqGroup[];
  by_disposition: QiCopqGroup[];
  by_product: QiCopqGroup[];
  by_supplier: QiCopqGroup[];
}

export interface QiCopqQuery {
  from?: string;
  to?: string;
  product_id?: string;
  supplier_id?: string;
}

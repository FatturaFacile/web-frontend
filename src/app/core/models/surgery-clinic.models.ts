/**
 * Outpatient surgery clinic vertical (Mod 309, issue #555): wire models of `/api/v1/surgery-clinic`.
 * Every text of the screens is served by the API dictionary (`SURGERY.*`); the models only carry data and the codes of the enumerations.
 */

export const SC_ROOM_TYPES = ['operating_room', 'recovery_bed'] as const;
export const SC_STAFF_ROLES = [
  'surgeon',
  'assistant_surgeon',
  'anesthesiologist',
  'scrub_nurse',
  'nurse',
] as const;
export const SC_KIT_STATUSES = [
  'sterile',
  'reserved',
  'in_use',
  'contaminated',
  'in_sterilization',
] as const;
export const SC_PROCEDURE_STATUSES = [
  'scheduled',
  'checked_in',
  'signed_in',
  'timed_out',
  'in_surgery',
  'signed_out',
  'completed',
  'cancelled',
] as const;
export const SC_CHECKLIST_PHASES = ['sign_in', 'time_out', 'sign_out'] as const;
export const SC_CHECKLIST_STATUSES = ['open', 'completed'] as const;
export const SC_TARIFF_SYSTEMS = ['tarmed', 'tardoc', 'swissdrg', 'it_nomenclature'] as const;
export const SC_CARE_SETTINGS = ['ambulatory', 'stationary'] as const;
export const SC_PAYER_TYPES = [
  'lamal',
  'lainf',
  'lca',
  'fasi',
  'fasdac',
  'unisalute',
  'previmedical',
  'self_pay',
] as const;
export const SC_CLAIM_STATUSES = [
  'draft',
  'invoiced',
  'transmitted',
  'accepted',
  'rejected',
] as const;
export const SC_FLOW_TYPES = ['medidata', 'sistema_ts', 'sdo_asa'] as const;
export const SC_JURISDICTIONS = ['CH', 'IT'] as const;
export const SC_FEE_ROLES = [
  'lead_surgeon',
  'assistant_surgeon',
  'anesthesiologist',
  'clinic',
] as const;
export const SC_FEE_RULE_TYPES = ['percentage', 'fixed'] as const;
export const SC_FEE_STATUSES = [
  'accrued',
  'partially_collected',
  'liquidatable',
  'settled',
] as const;
export const SC_DRUG_ROUTES = [
  'iv',
  'im',
  'sc',
  'oral',
  'inhalation',
  'epidural',
  'local',
  'topical',
] as const;
export const SC_BLOCK_KINDS = ['prep', 'surgery', 'turnover', 'sanitization', 'recovery'] as const;

export type ScRoomType = (typeof SC_ROOM_TYPES)[number];
export type ScStaffRole = (typeof SC_STAFF_ROLES)[number];
export type ScKitStatus = (typeof SC_KIT_STATUSES)[number];
export type ScProcedureStatus = (typeof SC_PROCEDURE_STATUSES)[number];
export type ScChecklistPhase = (typeof SC_CHECKLIST_PHASES)[number];
export type ScChecklistStatus = (typeof SC_CHECKLIST_STATUSES)[number];
export type ScTariffSystem = (typeof SC_TARIFF_SYSTEMS)[number];
export type ScCareSetting = (typeof SC_CARE_SETTINGS)[number];
export type ScPayerType = (typeof SC_PAYER_TYPES)[number];
export type ScClaimStatus = (typeof SC_CLAIM_STATUSES)[number];
export type ScFlowType = (typeof SC_FLOW_TYPES)[number];
export type ScJurisdiction = (typeof SC_JURISDICTIONS)[number];
export type ScFeeRole = (typeof SC_FEE_ROLES)[number];
export type ScFeeRuleType = (typeof SC_FEE_RULE_TYPES)[number];
export type ScFeeStatus = (typeof SC_FEE_STATUSES)[number];
export type ScDrugRoute = (typeof SC_DRUG_ROUTES)[number];
export type ScBlockKind = (typeof SC_BLOCK_KINDS)[number];

/** Master data entities of `GET|POST /master/{entity}`. */
export const SC_MASTER_ENTITIES = [
  'rooms',
  'staff',
  'kits',
  'fee-rules',
  'payer-conventions',
  'stock-lots',
] as const;
export type ScMasterEntity = (typeof SC_MASTER_ENTITIES)[number];

export interface ScPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface ScEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: ScPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`SURGERY.ERR.<code>`). */
export interface ScProblem {
  code?: string;
  detail?: string;
  message?: string;
  context?: Record<string, string | number | null>;
  errors?: Record<string, string[]>;
}

export interface ScRoom {
  id: string;
  code: string;
  name: string;
  room_type: ScRoomType;
  capabilities: string[] | null;
  turnover_minutes: number;
  sanitization_minutes: number;
  is_active: boolean;
}

export interface ScStaff {
  id: string;
  user_id: string | null;
  name: string;
  role: ScStaffRole;
  license_number: string | null;
  email: string | null;
  is_active: boolean;
}

export interface ScKit {
  id: string;
  code: string;
  name: string;
  instrument_count: number;
  status: ScKitStatus;
  last_sterilized_at: string | null;
  sterile_until: string | null;
}

export interface ScKitCycle {
  id: string;
  sterile_instrument_kit_id: string;
  autoclave_ref: string;
  cycle_type: string;
  temperature_celsius: number | null;
  duration_minutes: number | null;
  started_at: string | null;
  completed_at: string | null;
  passed: boolean | null;
  biological_indicator_lot: string | null;
}

export interface ScFeeRule {
  id: string;
  role: ScFeeRole;
  tariff_code: string | null;
  rule_type: ScFeeRuleType;
  rule_value: number;
  deduct_room_rental: boolean;
  deduct_materials: boolean;
  is_active: boolean;
}

export interface ScPayerConvention {
  id: string;
  code: string;
  name: string;
  payer_type: ScPayerType;
  jurisdiction: ScJurisdiction;
  coverage_percent: number;
  deductible_amount: number;
  copay_percent: number;
  ceiling_amount: number | null;
  is_active: boolean;
  is_global?: boolean;
}

export interface ScStockLot {
  id: string;
  gtin: string;
  lot_number: string;
  serial_number: string | null;
  expiry_date: string | null;
  device_name: string;
  manufacturer: string;
  supplier: string | null;
  is_consignment: boolean;
  quantity_on_hand: number;
  unit_cost: number;
}

export interface ScBillingProfile {
  id: string;
  zsr_number: string | null;
  gln: string | null;
  canton: string | null;
  structure_code: string | null;
}

export type ScMasterRecord = ScRoom | ScStaff | ScKit | ScFeeRule | ScPayerConvention | ScStockLot;

export interface ScChecklistItem {
  key: string;
  mandatory: boolean;
  checked: boolean;
  note: string | null;
}

export interface ScChecklist {
  id: string;
  surgical_procedure_id: string;
  phase: ScChecklistPhase;
  items: ScChecklistItem[];
  status: ScChecklistStatus;
  completed_at: string | null;
  signed_by: string | null;
  signature_hash: string | null;
}

export interface ScImplantLog {
  id: string;
  surgical_procedure_id: string;
  udi_barcode: string;
  gtin: string;
  lot_number: string | null;
  serial_number: string | null;
  expiry_date: string | null;
  device_name: string;
  manufacturer: string;
  quantity: number;
  implanted_at: string | null;
  is_consignment: boolean;
}

export interface ScDrug {
  id: string;
  surgical_procedure_id: string;
  drug_name: string;
  atc_code: string | null;
  lot_number: string | null;
  quantity: number;
  wasted_quantity: number;
  unit: string;
  route: ScDrugRoute;
  is_narcotic: boolean;
  register_number: number | null;
  administered_by_id: string;
  witness_id: string | null;
  administered_at: string | null;
  administered_by?: string;
  witness?: string | null;
}

export interface ScClaim {
  id: string;
  surgical_procedure_id: string;
  clinic_payer_convention_id: string | null;
  sequence: number;
  payer_type: ScPayerType;
  payer_name: string;
  gross_amount: number;
  covered_amount: number;
  deductible_amount: number;
  copay_amount: number;
  excess_amount: number;
  patient_amount: number;
  coverage_rules: Record<string, number | string | null> | null;
  currency: string;
  status: ScClaimStatus;
  flow_type: ScFlowType | null;
  xml_checksum: string | null;
  protocol: string | null;
  invoice_id: string | null;
  has_payload: boolean;
}

export interface ScFeeSplit {
  id: string;
  surgical_procedure_id: string;
  clinic_staff_member_id: string | null;
  role: ScFeeRole;
  rule_type: ScFeeRuleType;
  rule_value: number;
  gross_amount: number;
  room_rental_deduction: number;
  materials_deduction: number;
  accrued_amount: number;
  collected_amount: number;
  settled_amount: number;
  liquidatable_amount: number;
  status: ScFeeStatus;
  currency: string;
  staff_member?: { id: string; name: string } | null;
  procedure?: {
    id: string;
    procedure_code: string;
    procedure_name: string;
    surgery_start_at: string;
    invoice_id: string | null;
  };
}

export interface ScSettlement {
  id: string;
  clinic_staff_member_id: string;
  statement_number: string;
  total_amount: number;
  currency: string;
  status: string;
  settled_on: string | null;
  items?: { id: string; doctor_fee_split_id: string; amount: number }[];
  staff_member?: string;
}

export interface ScCounts {
  gauze_initial: number | null;
  gauze_final: number | null;
  instruments_initial: number | null;
  instruments_final: number | null;
  reconciled: boolean;
  mismatch: boolean;
}

export interface ScNamedRef {
  id: string;
  code: string;
  name: string;
}

export interface ScAnesthesiaVital {
  at: string;
  heart_rate?: number | null;
  systolic?: number | null;
  diastolic?: number | null;
  spo2?: number | null;
  temperature?: number | null;
}

export interface ScAnesthesiaRecord {
  asa_class?: number | null;
  technique?: string | null;
  airway?: string | null;
  vitals?: ScAnesthesiaVital[];
  notes?: string | null;
}

export interface ScProcedure {
  id: string;
  procedure_code: string;
  patient_reference: string;
  patient_name: string;
  jurisdiction: ScJurisdiction;
  care_setting: ScCareSetting;
  tariff_system: ScTariffSystem | null;
  tariff_code: string | null;
  procedure_name: string;
  status: ScProcedureStatus;
  operating_room_id: string;
  recovery_room_id: string | null;
  lead_surgeon_id: string;
  assistant_surgeon_id: string | null;
  anesthesiologist_id: string;
  scrub_nurse_id: string;
  sterile_instrument_kit_id: string | null;
  prep_start_at: string;
  surgery_start_at: string;
  surgery_end_at: string;
  blocked_until_at: string;
  recovery_start_at: string | null;
  recovery_end_at: string | null;
  prep_minutes: number;
  duration_minutes: number;
  turnover_minutes: number;
  sanitization_minutes: number;
  recovery_minutes: number;
  counts: ScCounts;
  incision_at: string | null;
  closed_at: string | null;
  billable_amount: number;
  room_rental_amount: number;
  materials_amount: number;
  currency: string;
  invoice_id: string | null;
  customer_id: string | null;
  team?: {
    lead_surgeon?: string;
    assistant_surgeon?: string | null;
    anesthesiologist?: string;
    scrub_nurse?: string;
  };
  operating_room?: ScNamedRef;
  recovery_room?: ScNamedRef | null;
  kit?: (ScNamedRef & { status: ScKitStatus }) | null;
  patient_birth_date?: string | null;
  patient_insurance_number?: string | null;
  clinical_notes?: string | null;
  anesthesia_record?: ScAnesthesiaRecord | null;
  checklists?: ScChecklist[];
  implants?: ScImplantLog[];
  drugs?: ScDrug[];
  claims?: ScClaim[];
  fee_splits?: ScFeeSplit[];
  created_at: string | null;
}

export interface ScBlock {
  kind: ScBlockKind;
  procedure_id: string;
  procedure_code: string;
  patient_reference: string;
  procedure_name: string;
  status: ScProcedureStatus;
  lead_surgeon: string | null;
  anesthesiologist: string | null;
  scrub_nurse: string | null;
  kit: string | null;
  start: string;
  end: string;
}

export interface ScBoardRoom {
  id: string;
  code: string;
  name: string;
  room_type: ScRoomType;
  blocks: ScBlock[];
}

export interface ScBoard {
  date: string;
  rooms: ScBoardRoom[];
}

export interface ScDashboard {
  today_procedures: number;
  procedures_by_status: Partial<Record<ScProcedureStatus, number>>;
  in_surgery: number;
  kits_to_sterilize: number;
  kits_expiring: number;
  draft_claims: number;
  liquidatable_fees: number;
  narcotics_today: number;
}

export interface ScTariffCode {
  system: ScTariffSystem;
  code: string;
  label_key: string;
  points: number;
  fixed_amount: number | null;
}

export interface ScCatalogs {
  tariff_codes: ScTariffCode[];
  payer_conventions: ScPayerConvention[];
  checklist_templates: Record<ScChecklistPhase, { key: string; mandatory: boolean }[]>;
  tax_point_value: Record<string, number>;
  swissdrg_base_rate: number;
}

export interface ScDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: ScCatalogs | Record<string, never>;
}

export interface ScAvailabilityConflict {
  resource: string;
  resource_id: string;
  code: string;
  procedure_id: string | null;
}

export interface ScAvailability {
  available: boolean;
  conflicts: ScAvailabilityConflict[];
  timeline: Record<string, string | null>;
}

export interface ScBookingPayload {
  operating_room_id: string;
  recovery_room_id: string | null;
  lead_surgeon_id: string;
  assistant_surgeon_id: string | null;
  anesthesiologist_id: string;
  scrub_nurse_id: string;
  sterile_instrument_kit_id: string | null;
  surgery_start_at: string;
  duration_minutes: number;
  prep_minutes?: number | null;
  recovery_minutes?: number | null;
}

export interface ScSchedulePayload extends ScBookingPayload {
  patient_name: string;
  patient_birth_date?: string | null;
  patient_insurance_number?: string | null;
  clinical_notes?: string | null;
  customer_id?: string | null;
  jurisdiction?: ScJurisdiction | null;
  care_setting?: ScCareSetting | null;
  tariff_system?: ScTariffSystem | null;
  tariff_code?: string | null;
  procedure_name: string;
  billable_amount?: number | null;
  room_rental_amount?: number | null;
  materials_amount?: number | null;
}

export interface ScChecklistAnswer {
  key: string;
  checked: boolean;
  note?: string | null;
}

export interface ScCountsPayload {
  stage: 'initial' | 'final';
  gauze_count: number;
  instrument_count: number;
}

export interface ScImplantPayload {
  udi_barcode: string;
  quantity?: number | null;
  device_name?: string | null;
  manufacturer?: string | null;
}

export interface ScDrugPayload {
  drug_name: string;
  atc_code?: string | null;
  lot_number?: string | null;
  quantity: number;
  wasted_quantity?: number | null;
  unit?: string | null;
  route: ScDrugRoute;
  is_narcotic?: boolean;
  administered_by_id: string;
  witness_id?: string | null;
}

export interface ScPayerInput {
  convention_code?: string;
  clinic_payer_convention_id?: string;
  coverage_percent?: number | null;
  deductible_remaining?: number | null;
  copay_percent?: number | null;
  ceiling_remaining?: number | null;
}

export interface ScSplitClaim {
  clinic_payer_convention_id: string | null;
  sequence: number;
  payer_type: ScPayerType;
  payer_name: string;
  gross_amount: number;
  covered_amount: number;
  deductible_amount: number;
  copay_amount: number;
  excess_amount: number;
  patient_amount: number;
}

export interface ScSplitResult {
  procedure_id: string;
  currency: string;
  total: number;
  insurer_total: number;
  patient_total: number;
  claims: ScSplitClaim[];
}

export interface ScExportOptions {
  period?: string | null;
  payment_traceable?: boolean | null;
  patient_opposition?: boolean | null;
  payment_date?: string | null;
  private_practice?: boolean | null;
  diagnosis_code?: string | null;
}

export interface ScExportFile {
  flow: ScFlowType;
  claim_id: string | null;
  filename: string;
  content_type: string;
  checksum: string;
  payload: string;
}

export interface ScFeeOverviewRow {
  role: ScFeeRole;
  staff_member_id: string | null;
  staff_member: string | null;
  accrued: number;
  collected: number;
  settled: number;
  liquidatable: number;
  pending_collection: number;
}

export interface ScDoctorPortal {
  staff_member: { id: string; name: string; role: ScStaffRole };
  upcoming: ScProcedure[];
  past: ScProcedure[];
  fees: {
    accrued: number;
    collected: number;
    pending_collection: number;
    liquidatable: number;
    settled: number;
  };
  splits: ScFeeSplit[];
  settlements: ScSettlement[];
}

export interface ScProcedureFilters {
  status?: string;
  from?: string;
  to?: string;
  operating_room_id?: string;
  staff_member_id?: string;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface ScBillingProfilePayload {
  zsr_number: string | null;
  gln: string | null;
  canton: string | null;
  structure_code: string | null;
}

export interface ScSterilizePayload {
  autoclave_ref: string;
  cycle_type?: string | null;
  temperature_celsius?: number | null;
  duration_minutes?: number | null;
  passed?: boolean;
  biological_indicator_lot?: string | null;
}

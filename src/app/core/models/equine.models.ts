/** Equine veterinary clinics, riding schools and stables (Mod 377): contract of the `/api/v1/equine` endpoints. */

// --- Enumerations (string values of the API) ---

export const EQ_FOOD_CHAIN_STATUSES = ['DPA', 'NON_DPA'] as const;
export type EqFoodChainStatus = (typeof EQ_FOOD_CHAIN_STATUSES)[number];

export const EQ_PASSPORT_AUTHORITIES = [
  'FEI',
  'FISE',
  'FSSN',
  'SWISS_EQUESTRIAN',
  'AGATE_TVD',
] as const;
export type EqPassportAuthority = (typeof EQ_PASSPORT_AUTHORITIES)[number];

export const EQ_LIMBS = ['LF', 'RF', 'LH', 'RH'] as const;
export type EqLimb = (typeof EQ_LIMBS)[number];

export const EQ_VISIT_TYPES = [
  'AMBULATORY_VISIT',
  'HOSPITALIZATION_COLIC_SURGERY',
  'LAMENESS_EXAM',
  'DENTISTRY',
  'PRE_PURCHASE_EXAM_PPE',
] as const;
export type EqVisitType = (typeof EQ_VISIT_TYPES)[number];

export const EQ_HOSPITALIZATION_STATUSES = ['NONE', 'ADMITTED', 'DISCHARGED'] as const;
export type EqHospitalizationStatus = (typeof EQ_HOSPITALIZATION_STATUSES)[number];

export const EQ_SEXES = ['STALLION', 'MARE', 'GELDING'] as const;
export type EqSex = (typeof EQ_SEXES)[number];

export const EQ_JURISDICTIONS = ['IT', 'CH'] as const;
export type EqJurisdiction = (typeof EQ_JURISDICTIONS)[number];

export const EQ_COMPLIANCE_STATUSES = ['OK', 'DUE_SOON', 'OVERDUE', 'MISSING'] as const;
export type EqComplianceStatus = (typeof EQ_COMPLIANCE_STATUSES)[number];

export const EQ_COMPLIANCE_KEYS = [
  'FEI_FLU',
  'EHV',
  'COGGINS',
  'DEWORMING',
  'DENTISTRY',
  'FARRIER',
] as const;
export type EqComplianceKey = (typeof EQ_COMPLIANCE_KEYS)[number];

export const EQ_SUBSTANCE_CATEGORIES = [
  'NSAID',
  'CORTICOSTEROID',
  'SEDATIVE',
  'ANTIBIOTIC',
  'GASTRO',
  'OTHER',
] as const;
export type EqSubstanceCategory = (typeof EQ_SUBSTANCE_CATEGORIES)[number];

export const EQ_ROUTES = [
  'INTRA_ARTICULAR',
  'INTRAVENOUS',
  'INTRAMUSCULAR',
  'ORAL',
  'TOPICAL',
] as const;
export type EqRoute = (typeof EQ_ROUTES)[number];

export const EQ_REV_STATUSES = ['NOT_REQUIRED', 'PENDING', 'TRANSMITTED', 'FAILED'] as const;
export type EqRevStatus = (typeof EQ_REV_STATUSES)[number];

export const EQ_REV_CHANNELS = ['REV', 'OMEDV'] as const;
export type EqRevChannel = (typeof EQ_REV_CHANNELS)[number];

export const EQ_LOT_LOCATION_TYPES = ['CLINIC', 'VAN'] as const;
export type EqLotLocationType = (typeof EQ_LOT_LOCATION_TYPES)[number];

export const EQ_FARRIER_SERVICE_TYPES = [
  'TRIMMING',
  'STANDARD_FRONT_SHOEING',
  'FULL_4_SHOEING',
  'ORTHOPEDIC_HEART_BAR',
  'ORTHOPEDIC_EGG_BAR',
  'SILICONE_PADS_THERAPEUTIC',
] as const;
export type EqFarrierServiceType = (typeof EQ_FARRIER_SERVICE_TYPES)[number];

export const EQ_CONTRACT_TYPES = [
  'LIVE_FOAL_GUARANTEE_LFG_48H',
  'PER_DOSE',
  'SEASON_CONTRACT',
] as const;
export type EqContractType = (typeof EQ_CONTRACT_TYPES)[number];

export const EQ_LFG_STATUSES = ['NOT_APPLICABLE', 'PENDING', 'LIVE_FOAL_48H', 'FAILED'] as const;
export type EqLfgStatus = (typeof EQ_LFG_STATUSES)[number];

export const EQ_AI_TYPES = ['FRESH', 'COOLED', 'FROZEN'] as const;
export type EqAiType = (typeof EQ_AI_TYPES)[number];

export const EQ_BOX_ZONES = ['MAIN_BARN', 'ISOLATION', 'FOALING_BOX', 'PADDOCK'] as const;
export type EqBoxZone = (typeof EQ_BOX_ZONES)[number];

export const EQ_BOX_STATUSES = ['OCCUPIED', 'AVAILABLE', 'QUARANTINE', 'MAINTENANCE'] as const;
export type EqBoxStatus = (typeof EQ_BOX_STATUSES)[number];

export const EQ_EXPENSE_SOURCES = [
  'BOARDING',
  'VETERINARY',
  'MEDICATION',
  'FARRIER',
  'REPRODUCTION',
  'OTHER',
] as const;
export type EqExpenseSource = (typeof EQ_EXPENSE_SOURCES)[number];

export const EQ_INVOICE_CHANNELS = ['FATTURAPA', 'QR_BILL'] as const;
export type EqInvoiceChannel = (typeof EQ_INVOICE_CHANNELS)[number];

export const EQ_SHIPMENT_STATUSES = ['PREPARED', 'DISPATCHED', 'DELIVERED'] as const;
export type EqShipmentStatus = (typeof EQ_SHIPMENT_STATUSES)[number];

export const EQ_PPE_STAGE_KEYS = [
  'stage_1_rest',
  'stage_2_movement',
  'stage_3_flexion',
  'stage_4_exercise',
  'stage_5_radiography',
] as const;
export type EqPpeStageKey = (typeof EQ_PPE_STAGE_KEYS)[number];

export const EQ_SUITABILITIES = ['SUITABLE', 'SUITABLE_WITH_RESERVATIONS', 'NOT_SUITABLE'] as const;
export type EqSuitability = (typeof EQ_SUITABILITIES)[number];

export const EQ_PPE_STATUSES = ['DRAFT', 'COMPLETED'] as const;
export type EqPpeStatus = (typeof EQ_PPE_STATUSES)[number];

export const EQ_CRYO_ACTIONS = ['ADD', 'ADJUST', 'RESERVE', 'RELEASE', 'CONSUME'] as const;
export type EqCryoAction = (typeof EQ_CRYO_ACTIONS)[number];

export const EQ_LARYNGEAL_GRADES = ['I', 'II', 'III', 'IV'] as const;
export type EqLaryngealGrade = (typeof EQ_LARYNGEAL_GRADES)[number];

export const EQ_EXERCISE_MODES = ['LUNGE', 'RIDDEN'] as const;
export type EqExerciseMode = (typeof EQ_EXERCISE_MODES)[number];

/** Codes the API answers a refusal with (`code` of the problem). */
export const EQ_ERROR_CODES = [
  'food_chain_locked',
  'shares_must_total_100',
  'ppe_stages_incomplete',
  'substance_banned_for_dpa',
  'insufficient_lot_volume',
  'lot_expired',
  'no_unbilled_expenses',
] as const;
export type EqErrorCode = (typeof EQ_ERROR_CODES)[number];

// --- Envelope ---

export interface EqPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface EqEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: EqPageMeta;
}

/** RFC 7807-like refusal: the `code` names the cause, `message` is localised by the API. */
export interface EqProblem {
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Dictionary ---

export interface EqSubstance {
  code: string;
  category: EqSubstanceCategory;
  detection_hours: number;
  ia_detection_hours: number | null;
  withdrawal_hours: number;
  banned_for_dpa: boolean;
  essential_substance: boolean;
}

export interface EqPpeStageCatalog {
  key: EqPpeStageKey;
  order: number;
  projections?: { code: string }[];
}

export interface EqProjection {
  code: string;
  region: string;
}

export interface EqShoeingType {
  code: EqFarrierServiceType;
  default_interval_weeks: number;
}

export interface EqCatalogs {
  substances: EqSubstance[];
  ppe_stages: EqPpeStageCatalog[];
  radiographic_projections: EqProjection[];
  flexion_tests: { code: string }[];
  lameness_grades: number[];
  uterine_edema_grades: number[];
  laryngeal_grades: EqLaryngealGrade[];
  shoeing_types: EqShoeingType[];
  pregnancy_check_days: number[];
}

export interface EqDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: EqCatalogs;
}

// --- Compliance ---

export interface EqComplianceCounts {
  OK: number;
  DUE_SOON: number;
  OVERDUE: number;
  MISSING: number;
}

export interface EqComplianceItem {
  dossier_id: string;
  dossier_name: string;
  key: EqComplianceKey;
  due_date: string | null;
  status: EqComplianceStatus;
  days_left: number | null;
}

export interface EqAntidopingBlock {
  dossier_id: string;
  name: string;
  clearance_at: string;
}

export interface EqCompliance {
  counts: EqComplianceCounts;
  antidoping_blocked: EqAntidopingBlock[];
  items: EqComplianceItem[];
}

// --- Dossier ---

export type EqLameness = Record<EqLimb, number | null>;

export interface EqMarker {
  x: number;
  y: number;
  note: string;
}

export interface EqLimbMarker extends EqMarker {
  limb: EqLimb;
}

/** FEI silhouette markings: coordinates live in the 0..100 space of the silhouette viewBox. */
export interface EqSilhouette {
  coat_color: string | null;
  whorls: EqMarker[];
  socks: EqLimbMarker[];
  scars: EqMarker[];
  lameness: EqLameness;
}

export interface EqSupplement {
  name: string;
  quantity: number | null;
  unit: string;
}

export interface EqFeedItem {
  feed: string;
  quantity: number | string | null;
}

export interface EqFeedingPlan {
  hay_kg: number | null;
  oats_kg: number | null;
  supplements: EqSupplement[];
  electrolytes: string | null;
  schedule: {
    morning: EqFeedItem[];
    noon: EqFeedItem[];
    evening: EqFeedItem[];
  };
}

export interface EqPassportEndorsement {
  substance_code: string;
  annotated_at: string;
}

export interface EqShare {
  id: string;
  owner_customer_id: string;
  owner_name: string;
  ownership_percentage: string;
  is_syndicate_manager: boolean;
  valid_from: string | null;
  valid_to: string | null;
}

export interface EqSharePayload {
  owner_customer_id: string;
  ownership_percentage: number;
  is_syndicate_manager: boolean;
  valid_from: string | null;
  valid_to: string | null;
}

export interface EqDossierCompliance {
  key: EqComplianceKey;
  due_date: string | null;
  status: EqComplianceStatus;
  days_left: number | null;
}

export interface EqDossier {
  id: string;
  name: string;
  sex: EqSex | null;
  birth_date: string | null;
  breed: string | null;
  coat_color: string | null;
  jurisdiction: EqJurisdiction;
  ueln_code: string | null;
  microchip_code: string | null;
  passport_number: string | null;
  passport_authority: EqPassportAuthority | null;
  food_chain_status: EqFoodChainStatus;
  food_chain_locked: boolean;
  fei_silhouette_markings: EqSilhouette | null;
  last_fei_flu_vaccination_date: string | null;
  next_fei_flu_due_date: string | null;
  last_ehv_vaccination_date: string | null;
  next_ehv_due_date: string | null;
  last_coggins_test_date: string | null;
  next_coggins_due_date: string | null;
  next_deworming_due_date: string | null;
  next_dentistry_due_date: string | null;
  next_farrier_due_date: string | null;
  stall_box_id: string | null;
  paddock_id: string | null;
  feeding_plan: EqFeedingPlan | null;
  passport_endorsements: EqPassportEndorsement[];
  antidoping_clearance_at: string | null;
  shares: EqShare[];
  compliance: EqDossierCompliance[];
  created_at: string;
}

export interface EqVisit {
  id: string;
  dossier_id: string;
  visit_type: EqVisitType;
  visited_at: string;
  veterinarian_name: string | null;
  clinical_notes: string | null;
  lameness: EqLameness | null;
  hospitalization_status: EqHospitalizationStatus;
  admitted_at: string | null;
  discharged_at: string | null;
  discharge_summary: string | null;
  fee_net: string | null;
  ppe_exam_id: string | null;
}

export interface EqMedication {
  id: string;
  dossier_id: string;
  visit_id: string | null;
  substance_code: string;
  route: EqRoute;
  dose_ml: string;
  lot_id: string | null;
  lot_code: string | null;
  administered_at: string;
  detection_time_hours: number;
  withdrawal_time_hours: number;
  fei_antidoping_clearance_at: string | null;
  passport_endorsed: boolean;
  rev_channel: EqRevChannel | null;
  rev_status: EqRevStatus;
  rev_protocol_number: string | null;
}

export interface EqFarrierLog {
  id: string;
  dossier_id: string;
  performed_on: string;
  service_type: EqFarrierServiceType;
  interval_weeks: number;
  next_due_date: string;
  farrier_name: string | null;
  notes: string | null;
  fee_net: string | null;
}

export interface EqDossierDetail extends EqDossier {
  visits: EqVisit[];
  medications: EqMedication[];
  farrier_logs: EqFarrierLog[];
  reproduction_cycles: EqCycle[];
  unbilled_total_net: string;
}

/** Writable fields of a dossier (the shares go through their own endpoint, the food chain too). */
export interface EqDossierPayload {
  name?: string;
  sex?: EqSex | null;
  birth_date?: string | null;
  breed?: string | null;
  coat_color?: string | null;
  jurisdiction?: EqJurisdiction;
  ueln_code?: string | null;
  microchip_code?: string | null;
  passport_number?: string | null;
  passport_authority?: EqPassportAuthority | null;
  owner_customer_id?: string | null;
  fei_silhouette_markings?: EqSilhouette | null;
  last_fei_flu_vaccination_date?: string | null;
  next_fei_flu_due_date?: string | null;
  last_ehv_vaccination_date?: string | null;
  next_ehv_due_date?: string | null;
  last_coggins_test_date?: string | null;
  next_coggins_due_date?: string | null;
  next_deworming_due_date?: string | null;
  next_dentistry_due_date?: string | null;
  next_farrier_due_date?: string | null;
  feeding_plan?: EqFeedingPlan | null;
}

export interface EqDossierFilters {
  q?: string;
  food_chain_status?: EqFoodChainStatus | '';
  page?: number;
  per_page?: number;
}

// --- Visits and PPE ---

export interface EqVisitFilters {
  dossier_id?: string;
  visit_type?: EqVisitType | '';
}

export interface EqVisitPayload {
  dossier_id: string;
  visit_type: EqVisitType;
  visited_at: string;
  veterinarian_name?: string | null;
  clinical_notes?: string | null;
  lameness?: EqLameness | null;
  hospitalization_status?: EqHospitalizationStatus;
  admitted_at?: string | null;
  discharged_at?: string | null;
  discharge_summary?: string | null;
  fee_net?: number | null;
  vat_rate?: number | null;
}

export interface EqPpeRest {
  cardiovascular: string;
  respiratory: string;
  ophthalmic: string;
  musculoskeletal: string;
  notes: string;
}

export interface EqPpeGait {
  walk: string;
  trot: string;
  straight_line: string;
  circles: string;
}

export interface EqPpeMovement {
  hard_ground: EqPpeGait;
  soft_ground: EqPpeGait;
  notes: string;
}

export interface EqPpeFlexionTest {
  limb: EqLimb;
  test: string;
  baseline_aaep: number | null;
  post_flexion_aaep: number | null;
}

export interface EqPpeFlexion {
  tests: EqPpeFlexionTest[];
}

export interface EqPpeExercise {
  mode: EqExerciseMode | null;
  respiratory_noise: boolean;
  recovery_heart_rate_bpm: number | null;
  notes: string;
}

export interface EqPpeProjectionFinding {
  code: string;
  done: boolean;
  finding: string;
}

export interface EqPpeRadiography {
  projections: EqPpeProjectionFinding[];
  endoscopy: { laryngeal_grade: EqLaryngealGrade | null; notes: string };
}

export interface EqPpeStages {
  stage_1_rest: EqPpeRest;
  stage_2_movement: EqPpeMovement;
  stage_3_flexion: EqPpeFlexion;
  stage_4_exercise: EqPpeExercise;
  stage_5_radiography: EqPpeRadiography;
}

export interface EqPpePayload extends Partial<EqPpeStages> {
  buyer_name?: string | null;
  buyer_contact_id?: string | null;
  insurance_notes?: string | null;
}

export interface EqPpe extends Partial<EqPpeStages> {
  id: string;
  visit_id: string;
  dossier_id: string;
  status: EqPpeStatus;
  stages_completed: EqPpeStageKey[];
  buyer_name: string | null;
  insurance_notes: string | null;
  suitability: EqSuitability | null;
  final_assessment: string | null;
  signed_by: string | null;
  signed_at: string | null;
  report_hash: string | null;
}

export interface EqPpeCompletePayload {
  suitability: EqSuitability;
  final_assessment: string;
  signed_by: string;
}

export interface EqPpeReport {
  reference: string;
  generated_at: string;
  horse: {
    name: string;
    ueln_code: string | null;
    microchip_code: string | null;
    passport_number: string | null;
  };
  buyer: string | Record<string, unknown> | null;
  stages: Partial<Record<EqPpeStageKey, Record<string, unknown>>>;
  suitability: EqSuitability | null;
  final_assessment: string | null;
  signed_by: string | null;
  signed_at: string | null;
  sha256: string;
}

// --- Medication ---

export interface EqLot {
  id: string;
  location_type: EqLotLocationType;
  location_label: string;
  product_name: string;
  substance_code: string;
  lot_code: string;
  expires_on: string;
  ml_remaining: string;
  ml_total: string;
}

export interface EqLotPayload {
  location_type: EqLotLocationType;
  location_label: string;
  product_name: string;
  substance_code: string;
  lot_code: string;
  expires_on: string;
  ml_total: number;
  unit_cost_per_ml: number;
}

export interface EqMedicationPreviewPayload {
  dossier_id: string;
  substance_code: string;
  route: EqRoute;
  dose_ml: number;
  administered_at: string;
}

export interface EqMedicationPreview {
  allowed: boolean;
  blocked_reason_code: string | null;
  withdrawal_hours: number;
  detection_hours: number;
  fei_antidoping_clearance_at: string | null;
  requires_passport_endorsement: boolean;
  essential_withdrawal_days: number | null;
  rev_channel: EqRevChannel | null;
  warnings: string[];
}

export interface EqMedicationPayload {
  dossier_id: string;
  visit_id: string | null;
  substance_code: string;
  route: EqRoute;
  dose_ml: number;
  lot_id: string;
  administered_at: string;
  prescription_note: string | null;
}

// --- Farrier ---

export interface EqFarrierScheduleRow {
  dossier_id: string;
  dossier_name: string;
  next_farrier_due_date: string | null;
  last_service_date: string | null;
  last_service_type: EqFarrierServiceType | null;
  interval_weeks: number | null;
  status: EqComplianceStatus;
}

export interface EqFarrierLogPayload {
  dossier_id: string;
  performed_on: string;
  service_type: EqFarrierServiceType;
  interval_weeks: number;
  farrier_name?: string | null;
  notes?: string | null;
  fee_net?: number | null;
  vat_rate?: number | null;
}

// --- Reproduction and cryo ---

export interface EqPregnancyCheck {
  day: number;
  due_on: string;
  performed_on: string | null;
  positive: boolean | null;
  twins: boolean | null;
  twin_reduction: boolean | null;
}

export interface EqExam {
  id: string;
  examined_on: string;
  left_ovary_follicle_mm: number | null;
  right_ovary_follicle_mm: number | null;
  uterine_edema_grade: number | null;
  ovulation_induction_drug: string | null;
  ovulation_induction_at: string | null;
  inseminated: boolean;
  ai_type: EqAiType | null;
  straw_id: string | null;
  insemination_at: string | null;
  notes: string | null;
}

export interface EqCycle {
  id: string;
  mare_dossier_id: string;
  mare_name: string;
  stallion_dossier_id: string | null;
  stallion_name: string | null;
  stallion_ueln: string | null;
  contract_type: EqContractType;
  lfg_status: EqLfgStatus;
  lfg_deadline_at: string | null;
  insemination_at: string | null;
  ai_type: EqAiType | null;
  pregnancy_checks: EqPregnancyCheck[];
  foaled_at: string | null;
  exams: EqExam[];
  season_year: number;
}

export interface EqCyclePayload {
  mare_dossier_id: string;
  stallion_dossier_id: string | null;
  stallion_name: string | null;
  stallion_ueln: string | null;
  contract_type: EqContractType;
  season_year: number;
  contract_fee_net: number | null;
  vat_rate: number | null;
}

export interface EqExamPayload {
  examined_on: string;
  left_ovary_follicle_mm: number | null;
  right_ovary_follicle_mm: number | null;
  uterine_edema_grade: number | null;
  ovulation_induction_drug: string | null;
  ovulation_induction_at: string | null;
  inseminated: boolean;
  ai_type: EqAiType | null;
  straw_id: string | null;
  insemination_at: string | null;
  pregnancy_check: {
    day: number;
    positive: boolean;
    twins: boolean;
    twin_reduction: boolean;
  } | null;
  notes: string | null;
}

export interface EqFoalingPayload {
  foaled_at: string;
  live_foal: boolean;
  alive_at_48h: boolean | null;
}

export interface EqStraw {
  id: string;
  stallion_name: string;
  stallion_ueln: string | null;
  batch_code: string | null;
  straws_available: number;
  straws_reserved: number;
}

export interface EqGoblet {
  goblet_color_code: string;
  straws: EqStraw[];
}

export interface EqCanister {
  canister_number: number | string;
  goblets: EqGoblet[];
}

export interface EqTank {
  tank_code: string;
  canisters: EqCanister[];
}

export interface EqCryoMap {
  tanks: EqTank[];
}

export interface EqStrawPayload {
  action: EqCryoAction;
  straw_id?: string;
  tank_code?: string;
  canister_number?: number | string;
  goblet_color_code?: string;
  stallion_name?: string;
  stallion_ueln?: string;
  batch_code?: string;
  quantity: number;
}

export interface EqShipment {
  id: string;
  straw_id: string;
  quantity: number;
  recipient_name: string;
  carrier: string | null;
  tracking_code: string | null;
  status: EqShipmentStatus;
  dispatched_at: string | null;
}

export interface EqShipmentPayload {
  straw_id: string;
  quantity: number;
  recipient_name: string;
  carrier: string | null;
  tracking_code: string | null;
  dispatched_at: string | null;
  cooled: boolean;
}

// --- Stable ---

export interface EqBox {
  id: string;
  box_code: string;
  zone: EqBoxZone;
  status: EqBoxStatus;
  dossier_id: string | null;
  dossier_name: string | null;
  capacity_note: string | null;
  feeding_plan: EqFeedingPlan | null;
}

export interface EqBoxPayload {
  box_code?: string;
  zone: EqBoxZone;
  status: EqBoxStatus;
  capacity_note: string | null;
}

export interface EqFeedingSheetRow {
  box_code: string;
  zone: EqBoxZone;
  dossier_id: string | null;
  dossier_name: string | null;
  food_chain_status: EqFoodChainStatus | null;
  feeding_plan: EqFeedingPlan | null;
}

export interface EqDiaryEntry {
  id: string;
  box_id: string;
  dossier_id: string | null;
  entry_date: string;
  entry: string;
}

export interface EqDiaryFilters {
  box_id?: string;
  date?: string;
}

export interface EqDiaryPayload {
  box_id: string;
  dossier_id: string | null;
  entry_date: string;
  entry: string;
}

// --- Syndicate billing ---

export interface EqSyndicateShare {
  owner_customer_id: string;
  owner_name: string;
  ownership_percentage: string;
}

export interface EqExpenseSplit {
  owner_customer_id: string;
  amount_net: string;
  amount_vat: string;
}

export interface EqExpense {
  id: string;
  source: EqExpenseSource;
  description: string;
  expense_date: string;
  amount_net: string;
  vat_rate: string;
  split: EqExpenseSplit[];
}

export interface EqOwnerTotal {
  owner_customer_id: string;
  owner_name: string;
  net: string;
  vat: string;
  gross: string;
}

export interface EqSyndicatePreview {
  dossier_id: string;
  dossier_name: string;
  jurisdiction: EqJurisdiction;
  period: { from: string; to: string };
  shares: EqSyndicateShare[];
  expenses: EqExpense[];
  totals: { net: string; vat: string; gross: string; per_owner: EqOwnerTotal[] };
}

export interface EqSyndicatePreviewQuery {
  dossier_id: string;
  from: string;
  to: string;
}

export interface EqExpensePayload {
  dossier_id: string;
  source: EqExpenseSource;
  description: string;
  expense_date: string;
  amount_net: number;
  vat_rate: number;
}

export interface EqGeneratedInvoice {
  owner_customer_id: string;
  owner_name: string;
  invoice_id: string;
  channel: EqInvoiceChannel;
  health_expense_flag: boolean;
  net: string;
  vat: string;
  gross: string;
}

export interface EqInvoiceBatch {
  batch_id: string;
  invoices: EqGeneratedInvoice[];
}

export interface EqInvoicePayload {
  dossier_id: string;
  from: string;
  to: string;
}

/** University and higher education student information system (Mod 400): contract of `/api/v1/university`. */

// --- Enumerations (string values of the API) ---

export const UNI_JURISDICTIONS = ['IT', 'CH'] as const;
export type UniJurisdiction = (typeof UNI_JURISDICTIONS)[number];

export const UNI_DEGREE_LEVELS = [
  'bachelor',
  'master',
  'single_cycle_master',
  'its_academy',
  'afam',
  'master_postgraduate',
  'phd',
] as const;
export type UniDegreeLevel = (typeof UNI_DEGREE_LEVELS)[number];

export const UNI_GRADE_SCALES = ['IT_30_110', 'CH_1_6'] as const;
export type UniGradeScale = (typeof UNI_GRADE_SCALES)[number];

export const UNI_IT_CATEGORIES = ['TAF_A', 'TAF_B', 'TAF_C', 'TAF_D', 'TAF_E', 'TAF_F'] as const;
export const UNI_CH_CATEGORIES = ['CORE', 'MAJOR', 'MINOR', 'ELECTIVE'] as const;
export type UniCategory = (typeof UNI_IT_CATEGORIES)[number] | (typeof UNI_CH_CATEGORIES)[number];

export const UNI_PREREQUISITE_RULES = ['blocking_pass', 'attendance_only'] as const;
export type UniPrerequisiteRule = (typeof UNI_PREREQUISITE_RULES)[number];

export const UNI_ENROLLMENT_STATUSES = [
  'pre_enrolled',
  'admission_ranked',
  'active_in_course',
  'out_of_course',
  'repeating',
  'transferred',
  'suspended',
  'withdrawn',
  'graduated',
] as const;
export type UniEnrollmentStatus = (typeof UNI_ENROLLMENT_STATUSES)[number];

export const UNI_CAREER_EVENT_TYPES = [
  'pre_enrollment',
  'admission_ranked',
  'matriculation',
  'annual_renewal',
  'course_switch',
  'incoming_transfer',
  'outgoing_transfer',
  'suspension',
  'resumption',
  'withdrawal',
  'graduation',
  'status_change',
] as const;
export type UniCareerEventType = (typeof UNI_CAREER_EVENT_TYPES)[number];

export const UNI_PLAN_STATUSES = ['draft', 'submitted', 'approved', 'rejected'] as const;
export type UniPlanStatus = (typeof UNI_PLAN_STATUSES)[number];

export const UNI_REGIMES = ['IT_ISEE_U', 'CH_CIU_FHV'] as const;
export type UniRegime = (typeof UNI_REGIMES)[number];

export const UNI_FEE_COMPONENTS = [
  'tuition',
  'regional_tax',
  'stamp_duty',
  'semester_fee',
  'admin_fee',
  'ciu_contribution',
] as const;
export type UniFeeComponent = (typeof UNI_FEE_COMPONENTS)[number];

export const UNI_PAYMENT_STATUSES = ['pending', 'paid', 'overdue', 'cancelled'] as const;
export type UniPaymentStatus = (typeof UNI_PAYMENT_STATUSES)[number];

export const UNI_SESSION_STATUSES = [
  'open_booking',
  'closed_booking',
  'grades_published',
  'minutes_closed_feq',
] as const;
export type UniSessionStatus = (typeof UNI_SESSION_STATUSES)[number];

export const UNI_BOOKING_STATUSES = ['booked', 'graded', 'closed', 'cancelled'] as const;
export type UniBookingStatus = (typeof UNI_BOOKING_STATUSES)[number];

export const UNI_STUDENT_DECISIONS = [
  'pending',
  'accepted',
  'rejected',
  'auto_accepted_silent_consent',
] as const;
export type UniStudentDecision = (typeof UNI_STUDENT_DECISIONS)[number];

export const UNI_TRANSCRIPT_ORIGINS = [
  'exam_minutes',
  'transfer_validation',
  'erasmus_semp_recognition',
] as const;
export type UniTranscriptOrigin = (typeof UNI_TRANSCRIPT_ORIGINS)[number];

export const UNI_MOBILITY_PROGRAMMES = ['ERASMUS_PLUS', 'SEMP_CH'] as const;
export type UniMobilityProgramme = (typeof UNI_MOBILITY_PROGRAMMES)[number];

export const UNI_MOBILITY_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'ongoing',
  'completed',
] as const;
export type UniMobilityStatus = (typeof UNI_MOBILITY_STATUSES)[number];

export const UNI_THESIS_STATUSES = [
  'requested',
  'supervisor_approved',
  'deposited',
  'scheduled',
  'graduated',
] as const;
export type UniThesisStatus = (typeof UNI_THESIS_STATUSES)[number];

export const UNI_ECTS_GRADES = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export type UniEctsGrade = (typeof UNI_ECTS_GRADES)[number];

export const UNI_EXPORT_KINDS = [
  'ans_mur',
  'precompilato_730',
  'sius_shis',
  'ciu_invoice',
] as const;
export type UniExportKind = (typeof UNI_EXPORT_KINDS)[number];

export const UNI_ELIGIBILITY_CHECKS = [
  'study_plan',
  'prerequisites',
  'tuition_regularity',
  'anvur_survey',
] as const;
export type UniEligibilityCheckName = (typeof UNI_ELIGIBILITY_CHECKS)[number];

export const UNI_FIELD_GROUPS = ['humanities', 'sciences', 'engineering', 'medicine'] as const;
export type UniFieldGroup = (typeof UNI_FIELD_GROUPS)[number];

// --- Envelope ---

export interface UniPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface UniEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: UniPageMeta;
}

export interface UniPage<T> {
  items: T[];
  meta: UniPageMeta | null;
}

/** RFC 7807 problem of the API: `code` is the stable error code (UNI.ERR.<code>), `context` its parameters. */
export interface UniProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  message?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

// --- Resources ---

export interface UniCreditRule {
  category: UniCategory;
  min: number;
  max: number | null;
}

export interface UniGraduationFormula {
  worst_cfu_drop?: number | null;
  in_course_bonus?: number | null;
  honors_bonus_per_laude?: number | null;
  honors_bonus_cap?: number | null;
  thesis_weight_ch?: number | null;
  ch_rounding_step?: number | null;
  max_commission_bonus?: number | null;
  final_exam_credits?: number | null;
}

export interface UniProgram {
  id: string;
  code: string;
  name: string;
  level: UniDegreeLevel;
  jurisdiction: UniJurisdiction;
  ministerial_class: string | null;
  sius_federal_code: string | null;
  academic_year_cohort: string;
  required_credits_cfu_ects: number;
  standard_duration_years: number;
  degree_scale: UniGradeScale;
  graduation_formula: UniGraduationFormula | null;
  credit_rules: UniCreditRule[] | null;
  tuition_config: Record<string, unknown> | null;
  field_group: UniFieldGroup | null;
  host_canton: string | null;
  creditor_fiscal_code: string | null;
  creditor_iban: string | null;
  is_active: boolean;
}

export interface UniCourse {
  id: string;
  degree_program_id: string;
  code: string;
  name: string;
  ssd: string | null;
  cfu_ects: number;
  workload_hours: number;
  academic_year: number;
  semester: number;
  taf_or_category: UniCategory;
  is_mandatory: boolean;
  teacher_id: string | null;
  teacher_name: string | null;
  is_active: boolean;
}

export interface UniPrerequisite {
  id: string;
  degree_program_id: string;
  course_module_id: string;
  prerequisite_course_module_id: string;
  rule_type: UniPrerequisiteRule;
}

export interface UniProgramCatalog {
  program: UniProgram;
  courses: UniCourse[];
  prerequisites: UniPrerequisite[];
}

export interface UniCareerCatalog extends UniProgramCatalog {
  passed_course_ids: string[];
}

export interface UniCareer {
  id: string;
  matricola_number: string | null;
  sius_federal_id_ch: string | null;
  contact_id: string | null;
  user_id: string | null;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  fiscal_code: string | null;
  email: string | null;
  degree_program_id: string;
  cohort_year: number;
  enrollment_status: UniEnrollmentStatus;
  admission_score: number | null;
  admission_rank: number | null;
  tax_domicile_country: string;
  swiss_canton_of_origin: string | null;
  isee_u_value: number | null;
  isee_u_protocol_inps: string | null;
  arithmetic_gpa: number | null;
  weighted_gpa: number | null;
  projected_graduation_base: number | null;
  earned_credits_cfu_ects: number;
}

export interface UniCareerDetail {
  career: UniCareer;
  program: UniProgram;
}

export interface UniCareerEvent {
  id: string;
  student_career_id: string;
  event_type: UniCareerEventType;
  event_date: string;
  from_status: string | null;
  to_status: string | null;
  validated_credits: number | null;
  counterpart_institution: string | null;
  payload: Record<string, unknown> | null;
  notes: string | null;
}

export interface UniTranscriptRecord {
  id: string;
  student_career_id: string;
  course_module_id: string;
  exam_session_id: string | null;
  credits_cfu_ects: number;
  grade_numeric: number;
  grade_display: string;
  cum_laude: boolean;
  recorded_date: string;
  origin: UniTranscriptOrigin;
  feq_verification_hash: string | null;
  course?: UniCourse;
}

export interface UniTranscript {
  career: UniCareer;
  records: UniTranscriptRecord[];
  courses: UniCourse[];
}

export interface UniMe {
  user_id: string | null;
  is_registrar: boolean;
  is_teacher: boolean;
  careers: UniCareer[];
}

export type UniDashboard = Record<string, number>;

// --- Study plans ---

export interface UniPlanDiagnostic {
  code: string;
  severity: 'error' | 'warning';
  params: Record<string, string | number | boolean>;
}

export interface UniCategoryProgress {
  category: UniCategory;
  credits: number;
  min: number;
  max: number | null;
  status: 'ok' | 'below_minimum' | 'above_maximum';
}

export interface UniPlanLock {
  prerequisite_course_id: string;
  rule_type: UniPrerequisiteRule;
}

export interface UniPlanPreview {
  valid: boolean;
  total_credits: number;
  categories: UniCategoryProgress[];
  diagnostics: UniPlanDiagnostic[];
  locks: Record<string, UniPlanLock[]>;
  passed_course_ids: string[];
}

export interface UniStudyPlan {
  id: string;
  student_career_id: string;
  academic_year: string;
  status: UniPlanStatus;
  curriculum: string | null;
  selected_course_ids: string[];
  total_credits: number;
  validation_diagnostics: UniPlanDiagnostic[] | null;
  submitted_at: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
}

// --- Tuition and exports ---

export interface UniFee {
  id: string;
  student_career_id: string;
  assessment_id: string;
  academic_year: string;
  regime: UniRegime;
  component: UniFeeComponent;
  no_tax_area_applied: boolean;
  merit_cfu_by_aug10: number | null;
  merit_reduction_amount: number;
  dsu_scholarship_exempt: boolean;
  intercantonal_ciu_contribution_amount: number | null;
  intercantonal_debtor_canton: string | null;
  installment_number: number;
  installments_total: number;
  amount: number;
  currency: string;
  due_date: string;
  payment_status: UniPaymentStatus;
  paid_at: string | null;
  pagopa_iuv_reference: string | null;
  qr_bill_reference: string | null;
  reported_to_730_precompilato_at: string | null;
}

export interface UniCareerFees {
  fees: UniFee[];
  overdue_installments: number;
}

export interface UniExportFile {
  filename: string;
  mime: string;
  content: string;
}

export interface UniExportResult {
  kind: UniExportKind;
  files: UniExportFile[];
  summary: Record<string, string | number>;
}

// --- Exams ---

export interface UniCommissionMember {
  name: string;
  role?: string | null;
  user_id?: string | null;
}

export interface UniExamSession {
  id: string;
  course_module_id: string;
  academic_year: string;
  session_name: string;
  exam_date: string;
  room: string | null;
  commission_president_id: string | null;
  commission_members_json: UniCommissionMember[] | null;
  status: UniSessionStatus;
  decision_window_days: number | null;
  grades_published_at: string | null;
  feq_signature_hash: string | null;
  feq_signed_at: string | null;
  feq_signer_certificate_meta: Record<string, string> | null;
  course?: UniCourse;
}

export interface UniBooking {
  id: string;
  exam_session_id: string;
  student_career_id: string;
  anvur_survey_completed: boolean;
  booking_status: UniBookingStatus;
  raw_grade: number | null;
  grade_label: string | null;
  cum_laude: boolean;
  is_passed: boolean | null;
  student_decision: UniStudentDecision;
  decision_deadline_at: string | null;
  decided_at: string | null;
  student?: { matricola_number: string | null; first_name: string; last_name: string };
  session?: UniExamSession;
}

export interface UniEligibilityCheck {
  check: UniEligibilityCheckName;
  passed: boolean;
  reason: string | null;
  params: Record<string, string | number>;
}

export interface UniEligibility {
  eligible: boolean;
  checks: UniEligibilityCheck[];
  already_passed?: boolean;
}

export interface UniBoardRow {
  session: UniExamSession;
  eligibility: UniEligibility;
  booking: UniBooking | null;
}

export interface UniGradeEntry {
  booking_id: string;
  grade: number | null;
  cum_laude?: boolean;
}

export interface UniSealCheck {
  valid: boolean;
}

// --- Simulator ---

export interface UniSimulationExam {
  cfu_ects: number;
  expected_grade: number;
  cum_laude?: boolean;
}

export interface UniSimulationSnapshot {
  arithmetic_gpa: number | null;
  weighted_gpa: number | null;
  credits: number;
  graduation_base: number | null;
  final_estimate: { numeric: number; display: string } | null;
}

export interface UniSimulation {
  scale: UniGradeScale;
  current: UniSimulationSnapshot;
  projected: UniSimulationSnapshot;
  required_credits: number;
  credits_missing: number;
  ignored_indexes: number[];
}

// --- Mobility ---

export interface UniOlaHostCourse {
  code: string;
  name: string;
  ects: number;
}

export interface UniOlaMapping {
  host_code: string;
  home_course_id: string;
}

export interface UniOla {
  start_date?: string | null;
  end_date?: string | null;
  host_courses: UniOlaHostCourse[];
  mappings: UniOlaMapping[];
}

export interface UniTorCourse {
  host_code: string;
  name?: string | null;
  ects: number;
  ects_grade: UniEctsGrade;
}

export interface UniTor {
  issued_at?: string | null;
  courses: UniTorCourse[];
}

export interface UniMobility {
  id: string;
  student_career_id: string;
  programme: UniMobilityProgramme;
  host_institution_name: string;
  host_country: string;
  academic_year: string;
  semester: number;
  status: UniMobilityStatus;
  ola_learning_agreement_json: UniOla;
  tor_transcript_json: UniTor | null;
  ects_grade_conversion_table_json: Record<string, number> | null;
  rejection_reason: string | null;
}

export interface UniRecognitionResult {
  agreement: UniMobility;
  recognized: {
    host_code: string;
    home_course_id: string;
    home_code: string;
    ects_grade: UniEctsGrade;
    grade: number;
    credits: number;
  }[];
  skipped: { host_code: string; reason: string }[];
}

// --- Graduation ---

export interface UniThesis {
  id: string;
  student_career_id: string;
  thesis_title: string;
  supervisor_teacher_id: string | null;
  co_supervisor_name: string | null;
  status: UniThesisStatus;
  plagiarism_similarity_score: number | null;
  plagiarism_checked_at: string | null;
  pdfa_sha256: string | null;
  has_pdfa: boolean;
  supervisor_approved_at: string | null;
  graduation_session_date: string | null;
  starting_weighted_base_110: number | null;
  commission_bonus_points: number | null;
  commission_laude: boolean;
  final_grade_display: string | null;
  final_grade_numeric: number | null;
  virtual_stamp_duty_auth: string | null;
  minutes_closed_at: string | null;
}

export interface UniCareerGraduation {
  theses: UniThesis[];
  supplement_thesis_ids: string[];
}

export interface UniSupplementField {
  key: string;
  label: Record<string, string>;
  value: unknown;
}

export interface UniSupplementSection {
  section: number;
  title: Record<string, string>;
  fields: UniSupplementField[];
}

export interface UniDiplomaSupplement {
  id: string;
  thesis_graduation_id: string;
  student_career_id: string;
  primary_language: string;
  secondary_language: string;
  sections: UniSupplementSection[];
  open_badge: Record<string, unknown>;
  verifiable_credential_hash: string;
  issued_at: string;
}

export interface UniGraduationResult {
  thesis: UniThesis;
  supplement: UniDiplomaSupplement;
}

// --- Payloads ---

export interface UniProgramPayload {
  code: string;
  name: string;
  level: UniDegreeLevel;
  jurisdiction: UniJurisdiction;
  ministerial_class?: string | null;
  sius_federal_code?: string | null;
  academic_year_cohort: string;
  required_credits_cfu_ects: number;
  standard_duration_years?: number;
  degree_scale: UniGradeScale;
  graduation_formula?: UniGraduationFormula | null;
  credit_rules?: UniCreditRule[] | null;
  field_group?: UniFieldGroup | null;
  host_canton?: string | null;
  creditor_fiscal_code?: string | null;
  creditor_iban?: string | null;
  is_active?: boolean;
}

export interface UniCoursePayload {
  degree_program_id: string;
  code: string;
  name: string;
  ssd?: string | null;
  cfu_ects: number;
  workload_hours?: number | null;
  academic_year?: number;
  semester?: number;
  taf_or_category: UniCategory;
  is_mandatory?: boolean;
  teacher_id?: string | null;
  teacher_name?: string | null;
  is_active?: boolean;
}

export interface UniPrerequisitePayload {
  course_module_id: string;
  prerequisite_course_module_id: string;
  rule_type: UniPrerequisiteRule;
}

export interface UniCareerPayload {
  first_name: string;
  last_name: string;
  birth_date?: string | null;
  fiscal_code?: string | null;
  email?: string | null;
  degree_program_id: string;
  cohort_year: number;
  admission_score?: number | null;
  tax_domicile_country?: string;
  swiss_canton_of_origin?: string | null;
  isee_u_value?: number | null;
  isee_u_protocol_inps?: string | null;
  sius_federal_id_ch?: string | null;
  user_id?: string | null;
}

export interface UniTransferInItem {
  course_module_id: string;
  credits?: number | null;
  grade?: number | null;
  cum_laude?: boolean;
}

export interface UniAssessPayload {
  academic_year: string;
  study_year?: number | null;
  merit_cfu_by_aug10?: number | null;
  dsu_scholarship_exempt?: boolean;
  installments?: number | null;
  isee_u_value?: number | null;
  isee_u_protocol_inps?: string | null;
}

export interface UniExportParams {
  academic_year?: string | null;
  tax_year?: number | null;
  institution_code?: string | null;
  include_reported?: boolean;
}

export interface UniSessionPayload {
  course_module_id: string;
  academic_year: string;
  session_name: string;
  exam_date: string;
  room?: string | null;
  commission_president_id?: string | null;
  commission_members?: UniCommissionMember[] | null;
  decision_window_days?: number | null;
}

export interface UniSignPayload {
  signer_name: string;
  certificate_serial: string;
  certificate_issuer: string;
  confirm: boolean;
}

export interface UniMobilityPayload {
  programme: UniMobilityProgramme;
  host_institution_name: string;
  host_country: string;
  academic_year: string;
  semester?: number;
  ola: UniOla;
  ects_grade_conversion_table?: Record<string, number> | null;
}

export interface UniThesisPayload {
  thesis_title: string;
  supervisor_teacher_id?: string | null;
  co_supervisor_name?: string | null;
}

export interface UniGraduatePayload {
  graduation_date: string;
  commission_bonus_points?: number;
  commission_laude?: boolean;
  primary_language: 'it' | 'de' | 'fr';
  virtual_stamp_duty_auth?: string | null;
  thesis_grade?: number | null;
}

export interface UniFilters {
  page?: number;
  per_page?: number;
  q?: string | null;
  [key: string]: string | number | boolean | null | undefined;
}

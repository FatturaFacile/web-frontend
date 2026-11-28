/** Models of the ski school, alpine guide and outdoor centre module (Mod 286): roster, planning board, group courses, packages, payouts, public booking. */

export const SS_DISCIPLINES = [
  'alpine_ski',
  'snowboard',
  'telemark',
  'cross_country',
  'freeride',
  'alpine_guide',
  'outdoor_rafting',
  'outdoor_canyoning',
  'outdoor_paragliding',
  'outdoor_mtb',
] as const;
export type SsDiscipline = (typeof SS_DISCIPLINES)[number];

/** Languages the roster always offers; the API adds every other ISO code spoken by an instructor. */
export const SS_BASE_LANGUAGES = ['IT', 'DE', 'FR', 'EN'] as const;

export const SS_LICENSE_TYPES = ['SWISS_SNOWSPORTS', 'UIAGM_IFMGA', 'AMSI_FISI', 'OTHER'] as const;
export type SsLicenseType = (typeof SS_LICENSE_TYPES)[number];

export const SS_RETENTION_MODES = ['PERCENT', 'FIXED_HOURLY', 'NONE'] as const;
export type SsRetentionMode = (typeof SS_RETENTION_MODES)[number];

export const SS_REGIMES = [
  'FREELANCE',
  'OCCASIONAL',
  'SPORT_COLLABORATION',
  'EMPLOYEE',
  'SWISS_INDEPENDENT',
] as const;
export type SsRegime = (typeof SS_REGIMES)[number];

export const SS_LESSON_STATUSES = [
  'REQUESTED',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type SsLessonStatus = (typeof SS_LESSON_STATUSES)[number];

export const SS_ASSIGNMENT_METHODS = ['PENDING', 'NOMINATED', 'FAIR_ROTATION', 'MANUAL'] as const;
export type SsAssignmentMethod = (typeof SS_ASSIGNMENT_METHODS)[number];

export const SS_COURSE_STATUSES = ['PLANNED', 'OPEN', 'RUNNING', 'COMPLETED', 'CANCELLED'] as const;
export type SsCourseStatus = (typeof SS_COURSE_STATUSES)[number];

export const SS_ENROLLMENT_STATUSES = ['ENROLLED', 'WITHDRAWN'] as const;
export type SsEnrollmentStatus = (typeof SS_ENROLLMENT_STATUSES)[number];

export const SS_PAYOUT_STATUSES = ['DRAFT', 'ISSUED', 'PAID'] as const;
export type SsPayoutStatus = (typeof SS_PAYOUT_STATUSES)[number];

export const SS_ITEM_TYPES = [
  'RENTAL_SKI_KIT',
  'RENTAL_SNOWBOARD_KIT',
  'RENTAL_BOOTS',
  'RENTAL_HELMET',
  'ARTVA_KIT',
  'SKIPASS',
  'OTHER',
] as const;
export type SsItemType = (typeof SS_ITEM_TYPES)[number];

export const SS_ITEM_STATUSES = ['RESERVED', 'DELIVERED', 'RETURNED', 'CANCELLED'] as const;
export type SsItemStatus = (typeof SS_ITEM_STATUSES)[number];

export const SS_VAT_REGIMES = ['IT_EXEMPT_ART10_N20', 'CH_EXEMPT_ART21_N11', 'TAXABLE'] as const;
export type SsVatRegime = (typeof SS_VAT_REGIMES)[number];

export const SS_AVAILABILITY_KINDS = ['AVAILABLE', 'BLACKOUT'] as const;
export type SsAvailabilityKind = (typeof SS_AVAILABILITY_KINDS)[number];

export const SS_PROFICIENCIES = ['NATIVE', 'FLUENT', 'BASIC'] as const;
export type SsProficiency = (typeof SS_PROFICIENCIES)[number];

/** Why the fair rotation or the board reports an instructor as not available for a slot. */
export const SS_REASONS = [
  'discipline_mismatch',
  'language_mismatch',
  'blackout',
  'outside_availability',
  'lesson_conflict',
  'course_conflict',
  'unavailable',
] as const;
export type SsReason = (typeof SS_REASONS)[number];

/** Codes of the domain errors of the API (`skiSchool.error.<code>`). */
export const SS_ERROR_CODES = [
  'availability_not_found',
  'capacity_below_enrolled',
  'capacity_exceeded',
  'course_closed',
  'course_full',
  'course_locked',
  'course_not_found',
  'customer_contact_required',
  'date_outside_course',
  'duplicate_move',
  'enrollment_invoiced',
  'enrollment_not_active',
  'enrollment_not_billable',
  'enrollment_not_found',
  'group_closed',
  'group_mismatch',
  'group_not_found',
  'instructor_conflict',
  'instructor_course_conflict',
  'instructor_in_use',
  'instructor_not_found',
  'instructor_not_qualified',
  'invalid_discipline',
  'invalid_item_transition',
  'invalid_item_type',
  'invalid_period',
  'invalid_slot',
  'invalid_statement_transition',
  'invalid_status_transition',
  'item_not_found',
  'lesson_invoiced',
  'lesson_not_billable',
  'lesson_not_found',
  'lesson_not_open',
  'lesson_without_instructor',
  'level_not_found',
  'no_instructor_available',
  'nothing_to_pay',
  'owner_invoiced',
  'requested_instructor_unavailable',
  'same_group',
  'statement_locked',
  'statement_not_found',
  'unknown',
] as const;

export interface SsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: SsPageMeta;
}

export interface SsPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** RFC 7807 problem of a refusal: the `code` picks the translation. */
export interface SsProblem {
  title?: string;
  detail?: string;
  code?: string;
  context?: Record<string, string | number | null>;
  errors?: Record<string, string[]>;
}

export interface SsLevel {
  id: string;
  system: 'SNOW_LEAGUE' | 'FISI_AMSI' | 'CUSTOM';
  code: string;
  /** Dictionary key of the level name (`skiSchool.level.<system>.<code>`). */
  label_key: string;
  sort_order: number;
  color: string;
  is_active: boolean;
}

export interface SsPackageItemType {
  code: SsItemType;
  category: 'rental' | 'skipass' | 'other';
  default_vat_rate: number;
}

export interface SsVatRegimeInfo {
  code: SsVatRegime;
  jurisdiction: 'IT' | 'CH';
  exempt: boolean;
  legal_reference: string | null;
  sdi_nature: string | null;
}

export interface SsSettings {
  public_slug: string;
  booking_enabled: boolean;
  jurisdiction: 'IT' | 'CH';
  default_retention_mode: SsRetentionMode;
  default_retention_value: string;
  meeting_point: string | null;
  default_vat_regime: SsVatRegime;
}

export interface SsReference {
  disciplines: SsDiscipline[];
  languages: string[];
  license_types: SsLicenseType[];
  retention_modes: SsRetentionMode[];
  collaboration_regimes: SsRegime[];
  lesson_statuses: SsLessonStatus[];
  course_statuses: SsCourseStatus[];
  slot_minutes: number[];
  max_slots_per_lesson: number;
  board: { day_start: string; day_end: string };
  levels: SsLevel[];
  package_item_types: SsPackageItemType[];
  vat_regimes: SsVatRegimeInfo[];
  settings: SsSettings;
}

export interface SsStats {
  lessons_today: number;
  unassigned_lessons: number;
  lessons_week: number;
  lessons_to_invoice: number;
  active_instructors: number;
  running_courses: number;
  enrolled_students: number;
  enrollments_to_invoice: number;
  expiring_licenses: number;
  month: string;
  month_net_payable: number;
  draft_statements: number;
}

export interface SsAvailability {
  id: string;
  instructor_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  kind: SsAvailabilityKind;
  note: string | null;
}

export interface SsInstructorLanguage {
  code: string;
  proficiency: SsProficiency | null;
}

export interface SsInstructor {
  id: string;
  contact_id: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  license_type: SsLicenseType;
  license_number: string | null;
  license_valid_until: string | null;
  hourly_rate: string;
  retention_mode: SsRetentionMode;
  retention_value: string;
  collaboration_regime: SsRegime;
  withholding_percent: string;
  max_weekly_hours: string | null;
  is_active: boolean;
  notes: string | null;
  languages: SsInstructorLanguage[];
  disciplines: SsDiscipline[];
  availabilities: SsAvailability[];
}

export interface SsInstructorPayload {
  contact_id?: string | null;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  license_type: SsLicenseType;
  license_number?: string | null;
  license_valid_until?: string | null;
  hourly_rate: number;
  retention_mode?: SsRetentionMode | null;
  retention_value?: number | null;
  collaboration_regime?: SsRegime | null;
  withholding_percent?: number | null;
  max_weekly_hours?: number | null;
  is_active?: boolean;
  notes?: string | null;
  languages: SsInstructorLanguage[];
  disciplines: SsDiscipline[];
}

export interface SsAvailabilityPayload {
  slot_date: string;
  start_time: string;
  end_time: string;
  kind?: SsAvailabilityKind;
  note?: string | null;
}

export interface SsInstructorFilters {
  search?: string;
  discipline?: string;
  language?: string;
  is_active?: boolean | '';
  page?: number;
  per_page?: number;
}

export interface SsPackageItem {
  id: string;
  lesson_id: string | null;
  enrollment_id: string | null;
  item_type: SsItemType;
  description: string | null;
  quantity: string;
  days: number;
  unit_price_net: string;
  vat_rate: string;
  line_net: number;
  product_id: string | null;
  status: SsItemStatus;
}

export interface SsPackageItemPayload {
  item_type: SsItemType;
  description?: string | null;
  quantity?: number;
  days?: number;
  unit_price_net?: number;
  vat_rate?: number | null;
  product_id?: string | null;
}

export interface SsLesson {
  id: string;
  reference: string;
  instructor_id: string | null;
  instructor_name: string | null;
  requested_instructor_id: string | null;
  is_nominated: boolean;
  assignment_method: SsAssignmentMethod;
  discipline: SsDiscipline;
  language_code: string;
  level_id: string | null;
  lesson_date: string;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  slot_count: number;
  duration_minutes: number;
  participants: number;
  customer_contact_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  meeting_point: string | null;
  price_net: string;
  vat_regime: SsVatRegime;
  vat_legal_reference: string | null;
  status: SsLessonStatus;
  source: 'BACK_OFFICE' | 'PUBLIC_PORTAL';
  invoice_id: string | null;
  addons_invoice_id: string | null;
  completed_at: string | null;
  notes: string | null;
  package_items: SsPackageItem[];
}

export interface SsLessonFilters {
  status?: string;
  discipline?: string;
  instructor_id?: string;
  source?: string;
  unassigned?: boolean;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface SsBookLessonPayload {
  discipline: SsDiscipline;
  language_code: string;
  lesson_date: string;
  start_time: string;
  slot_minutes: number;
  slot_count?: number;
  participants?: number;
  customer_name: string;
  customer_email?: string | null;
  customer_phone?: string | null;
  customer_contact_id?: string | null;
  level_id?: string | null;
  requested_instructor_id?: string | null;
  instructor_id?: string | null;
  auto_assign?: boolean;
  price_net?: number | null;
  meeting_point?: string | null;
  notes?: string | null;
  items?: SsPackageItemPayload[];
}

export interface SsReschedulePayload {
  lesson_date?: string;
  start_time?: string;
  slot_minutes?: number;
  slot_count?: number;
  instructor_id?: string | null;
}

export interface SsBoardSlot {
  start: string;
  end: string;
}

export interface SsBoardLesson {
  id: string;
  reference: string;
  instructor_id: string | null;
  requested_instructor_id: string | null;
  is_nominated: boolean;
  assignment_method: SsAssignmentMethod;
  discipline: SsDiscipline;
  language_code: string;
  start_time: string;
  end_time: string;
  slot_minutes: number;
  duration_minutes: number;
  participants: number;
  customer_name: string;
  status: SsLessonStatus;
  invoiced: boolean;
}

export interface SsBoardCourse {
  id: string;
  code: string;
  start_time: string;
  end_time: string;
  level_id: string;
  discipline: SsDiscipline;
}

export interface SsBoardBlackout {
  id: string;
  start_time: string;
  end_time: string;
  kind: SsAvailabilityKind;
  note: string | null;
}

export interface SsBoardInstructor {
  id: string;
  name: string;
  languages: string[];
  disciplines: SsDiscipline[];
  hours_in_week: number;
  max_weekly_hours: number | null;
  busy_reason: string | null;
  free_slots: string[];
  lessons: SsBoardLesson[];
  courses: SsBoardCourse[];
  blackouts: SsBoardBlackout[];
}

export interface SsBoard {
  date: string;
  slot_minutes: number;
  day_start: string;
  day_end: string;
  slots: SsBoardSlot[];
  instructors: SsBoardInstructor[];
  unassigned: SsBoardLesson[];
  totals: { lessons: number; unassigned: number; instructors: number };
}

export interface SsBoardFilters {
  date?: string;
  discipline?: string;
  language?: string;
  instructor_id?: string;
  slot_minutes?: number;
  slot_start?: string;
  only_available?: boolean;
  search?: string;
}

export interface SsRotationQuery {
  date: string;
  start_time: string;
  slot_minutes: number;
  slot_count?: number;
  discipline: string;
  language: string;
  requested_instructor_id?: string | null;
  period?: 'week' | 'month';
  ignore_lesson_id?: string | null;
}

export interface SsRotationRow {
  instructor_id: string;
  name: string;
  rank: number | null;
  eligible: boolean;
  is_requested: boolean;
  hours_in_period: number;
  reasons: string[];
}

export interface SsEnrollmentAttendance {
  date: string;
  present: boolean;
  class_id: string;
}

export interface SsEnrollmentTransfer {
  from_class_id: string;
  to_class_id: string;
  reason: string | null;
  transferred_at: string | null;
}

export interface SsEnrollment {
  id: string;
  class_id: string;
  initial_class_id: string | null;
  contact_id: string | null;
  student_name: string;
  birth_date: string | null;
  guardian_name: string | null;
  guardian_email: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  bib_number: number | null;
  price_net: string;
  status: SsEnrollmentStatus;
  source: 'BACK_OFFICE' | 'PUBLIC_PORTAL';
  booking_reference: string | null;
  invoice_id: string | null;
  addons_invoice_id: string | null;
  notes: string | null;
  package_items: SsPackageItem[];
  attendance: SsEnrollmentAttendance[];
  transfers: SsEnrollmentTransfer[];
}

export interface SsCourse {
  id: string;
  code: string;
  discipline: SsDiscipline;
  level_id: string;
  level: SsLevel | null;
  instructor_id: string | null;
  instructor_name: string | null;
  language_code: string;
  week_start: string;
  end_date: string;
  daily_start_time: string;
  duration_minutes: number;
  capacity: number;
  min_participants: number;
  enrolled: number;
  meeting_point: string | null;
  price_net: string;
  vat_regime: SsVatRegime;
  status: SsCourseStatus;
  notes: string | null;
  enrollments: SsEnrollment[];
}

export interface SsCourseFilters {
  week_start?: string;
  discipline?: string;
  level_id?: string;
  status?: string;
  instructor_id?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface SsCoursePayload {
  code?: string | null;
  discipline: SsDiscipline;
  level_id: string;
  instructor_id?: string | null;
  language_code: string;
  week_start: string;
  end_date?: string | null;
  daily_start_time: string;
  duration_minutes?: number | null;
  capacity: number;
  min_participants?: number | null;
  meeting_point?: string | null;
  price_net?: number | null;
  vat_regime?: SsVatRegime | null;
  status?: SsCourseStatus | null;
  notes?: string | null;
}

export interface SsEnrollPayload {
  student_name: string;
  birth_date?: string | null;
  contact_id?: string | null;
  guardian_name?: string | null;
  guardian_email?: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  price_net?: number | null;
  notes?: string | null;
  items?: SsPackageItemPayload[];
}

export interface SsLevelBoard {
  week_start: string;
  groups: SsCourse[];
  levels: SsLevel[];
}

export interface SsTransferMove {
  enrollment_id: string;
  to_class_id: string;
}

export interface SsAttendanceEntry {
  enrollment_id: string;
  present: boolean;
}

export interface SsInvoiceTotals {
  net_cents: number;
  vat_cents: number;
  gross_cents: number;
}

export interface SsInvoiceResult {
  invoice_id: string;
  addons_invoice_id: string | null;
  totals: SsInvoiceTotals;
}

export interface SsPayoutSummaryRow {
  instructor_id: string;
  instructor_name: string;
  regime: SsRegime;
  lines: number;
  hours_total: number;
  private_hours: number;
  group_hours: number;
  gross_total: number;
  retention_total: number;
  withholding_percent: number;
  withholding_amount: number;
  net_payable: number;
  statement_id: string | null;
  statement_status: SsPayoutStatus | null;
}

export interface SsPayoutSummary {
  month: string;
  instructors: SsPayoutSummaryRow[];
}

export interface SsCommission {
  id: string;
  instructor_id: string;
  source_type: 'LESSON' | 'COURSE';
  source_id: string;
  work_date: string;
  hours: string;
  gross_fee: string;
  retention_mode: SsRetentionMode;
  retention_value: string;
  retention_amount: string;
  net_fee: string;
  payout_statement_id: string | null;
}

export interface SsPayoutStatement {
  id: string;
  instructor_id: string;
  instructor_name: string | null;
  period_month: string;
  reference: string;
  hours_total: string;
  private_hours: string;
  group_hours: string;
  gross_total: string;
  retention_total: string;
  withholding_percent: string;
  withholding_amount: string;
  net_payable: string;
  regime: SsRegime;
  status: SsPayoutStatus;
  issued_at: string | null;
  commissions: SsCommission[];
}

export interface SsGenerateResult {
  statements: SsPayoutStatement[];
  skipped: string[];
}

export interface SsSettingsPayload {
  public_slug?: string | null;
  booking_enabled?: boolean;
  jurisdiction?: 'IT' | 'CH';
  default_retention_mode?: SsRetentionMode;
  default_retention_value?: number;
  meeting_point?: string | null;
}

// --- Public booking portal ---

export interface SsPublicAddon {
  item_type: SsItemType;
  unit_price_net: number;
  vat_rate: number;
}

export interface SsPublicCatalogue {
  disciplines: SsDiscipline[];
  languages: string[];
  slot_minutes: number[];
  max_slots_per_lesson: number;
  levels: { id: string; system: string; code: string; label_key: string; color: string }[];
  addons: SsPublicAddon[];
  lesson_hourly_price: number;
  currency: string;
  vat_regime: SsVatRegime;
  vat_legal_reference: string | null;
  meeting_point: string | null;
}

export interface SsPublicSlot {
  start: string;
  end: string;
  available_instructors: number;
}

export interface SsPublicInstructor {
  id: string;
  display_name: string;
  languages: string[];
  disciplines: SsDiscipline[];
}

export interface SsPublicAvailability {
  date: string;
  slots: SsPublicSlot[];
  instructors: SsPublicInstructor[];
}

export interface SsPublicAvailabilityQuery {
  date: string;
  discipline: string;
  language: string;
  slot_minutes: number;
  slot_count?: number;
}

export interface SsPublicCourse {
  id: string;
  code: string;
  discipline: SsDiscipline;
  level_id: string;
  level_label_key: string | null;
  level_color: string | null;
  language_code: string;
  week_start: string;
  end_date: string;
  daily_start_time: string;
  duration_minutes: number;
  meeting_point: string | null;
  price_net: string;
  free_places: number;
  vat_legal_reference: string | null;
}

export interface SsPublicCourseFilters {
  discipline?: string;
  language?: string;
  level_id?: string;
  date_from?: string;
}

export interface SsPublicAddonSelection {
  item_type: SsItemType;
  quantity?: number;
  days?: number;
}

export interface SsPublicLessonPayload {
  discipline: SsDiscipline;
  language_code: string;
  lesson_date: string;
  start_time: string;
  slot_minutes: number;
  slot_count?: number;
  participants?: number;
  customer_name: string;
  customer_email: string;
  customer_phone?: string | null;
  level_id?: string | null;
  requested_instructor_id?: string | null;
  notes?: string | null;
  items?: SsPublicAddonSelection[];
}

export interface SsPublicEnrollPayload {
  student_name: string;
  birth_date?: string | null;
  guardian_name?: string | null;
  guardian_email: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  notes?: string | null;
  items?: SsPublicAddonSelection[];
}

export interface SsPublicConfirmation {
  reference: string;
  status?: SsLessonStatus;
  lesson_date?: string;
  start_time?: string;
  end_time?: string;
  discipline?: SsDiscipline;
  language_code?: string;
  instructor_first_name?: string | null;
  course_code?: string;
  level_label_key?: string | null;
  week_start?: string;
  end_date?: string;
  daily_start_time?: string;
  meeting_point: string | null;
  price_net: string;
  vat_legal_reference: string | null;
  totals: SsInvoiceTotals;
}

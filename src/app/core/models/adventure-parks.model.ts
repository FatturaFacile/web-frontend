/**
 * Wire types of the adventure parks and educational farms module (Mod 299: timed slots on harness stock per size, PPE register
 * EN 15567 / EN 365, school trips for the public administration), served under `/api/v1/adventure-parks`.
 * Dates travel as `YYYY-MM-DD`, times as `HH:MM`, ids as UUID strings.
 */

export const AP_PPE_CATEGORIES = [
  'HARNESS',
  'LANYARD_LONGE',
  'CARABINER',
  'PULLEY',
  'ENERGY_ABSORBER',
  'HELMET',
  'COURSE_CABLE',
] as const;
export type ApPpeCategory = (typeof AP_PPE_CATEGORIES)[number];

/** Sizes a visitor can be assigned; UNIVERSAL only exists on PPE items. */
export const AP_VISITOR_SIZES = ['BABY', 'JUNIOR', 'ADULT', 'XL'] as const;
export type ApVisitorSize = (typeof AP_VISITOR_SIZES)[number];
export const AP_PPE_SIZES = [...AP_VISITOR_SIZES, 'UNIVERSAL'] as const;
export type ApPpeSize = (typeof AP_PPE_SIZES)[number];

export const AP_PPE_STATUSES = [
  'AVAILABLE',
  'IN_USE',
  'MAINTENANCE_REQUIRED',
  'EXPIRED_BLOCKED',
  'DECOMMISSIONED',
] as const;
export type ApPpeStatus = (typeof AP_PPE_STATUSES)[number];

export const AP_INSPECTION_TYPES = ['DAILY_VISUAL', 'ANNUAL_EN365', 'INCIDENT'] as const;
export type ApInspectionType = (typeof AP_INSPECTION_TYPES)[number];

export const AP_INSPECTION_OUTCOMES = ['PASS', 'FAIL'] as const;
export type ApInspectionOutcome = (typeof AP_INSPECTION_OUTCOMES)[number];

export const AP_TICKET_STATUSES = [
  'BOOKED',
  'WAIVER_SIGNED',
  'EQUIPPED',
  'ON_COURSE',
  'RETURNED',
  'NO_SHOW',
] as const;
export type ApTicketStatus = (typeof AP_TICKET_STATUSES)[number];

export const AP_PAYMENT_STATUSES = ['PENDING', 'PAID', 'REFUNDED'] as const;
export type ApPaymentStatus = (typeof AP_PAYMENT_STATUSES)[number];

export const AP_SCHOOL_STATUSES = ['DRAFT', 'CONFIRMED', 'COMPLETED', 'INVOICED'] as const;
export type ApSchoolStatus = (typeof AP_SCHOOL_STATUSES)[number];

export const AP_WRISTBAND_COLORS = [
  'RED',
  'BLUE',
  'GREEN',
  'YELLOW',
  'ORANGE',
  'PURPLE',
  'PINK',
  'WHITE',
] as const;
export type ApWristbandColor = (typeof AP_WRISTBAND_COLORS)[number];

export const AP_ALERT_TYPES = [
  'LIFESPAN_EXPIRING',
  'LIFESPAN_EXPIRED',
  'INSPECTION_DUE_SOON',
  'INSPECTION_OVERDUE',
  'DAILY_CHECK_MISSING',
] as const;
export type ApAlertType = (typeof AP_ALERT_TYPES)[number];

export const AP_BLOCK_REASONS = ['LIFESPAN_EXPIRED', 'INSPECTION_OVERDUE', 'STATUS'] as const;
export type ApBlockReason = (typeof AP_BLOCK_REASONS)[number];

export const AP_WORKSHOP_CODES = ['BREAD_GRAIN', 'BEES', 'GARDEN', 'JUNIOR_ADVENTURE'] as const;

/** Codes of the domain refusals (HTTP 422) the screens translate: `adventureParks.error.<code>`. */
export const AP_ERROR_CODES = [
  'ppe_blocked',
  'ppe_not_found',
  'ppe_size_mismatch',
  'ppe_already_assigned',
  'ppe_in_use',
  'participant_not_found',
  'waiver_missing',
  'waiver_already_signed',
  'headcount_mismatch',
  'invalid_transition',
  'slot_sold_out',
  'slot_closed',
  'slot_invalid',
  'slot_has_tickets',
  'picnic_capacity_exceeded',
  'already_invoiced',
  'booking_not_confirmed',
  'booking_locked',
  'workshop_not_found',
  'workshop_code_taken',
  'workshop_global',
  'workshop_in_use',
  'ticket_not_found',
  'validation',
  'generic',
] as const;

/** Items of the daily pre-opening check of the course (UNI EN 15567-2): `adventure_parks.daily_check.<key>`. */
export const AP_DAILY_CHECK_ITEM_KEYS = [
  'cables_tension',
  'anchor_points',
  'platforms_decking',
  'safety_nets',
  'belay_lines',
  'signage',
  'first_aid_kit',
  'rescue_equipment',
  'weather_conditions',
  'communication_radios',
] as const;

/** Items of the annual PPE inspection (EN 365): `adventure_parks.annual_check.<key>`. */
export const AP_ANNUAL_CHECK_ITEM_KEYS = [
  'webbing_wear',
  'stitching_integrity',
  'buckles_function',
  'labels_legible',
  'hardware_corrosion',
  'lanyard_condition',
  'energy_absorber_intact',
  'load_test',
] as const;

// --- Envelope and problem ---

export interface AdventureParksEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

/** RFC 7807 problem; `code` is the suffix of `adventureParks.error.<code>`, `context` carries the details of a block. */
export interface ApProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

// --- Lookups ---

export interface ApSizeRange {
  value: ApVisitorSize;
  min_height_cm: number | null;
  max_height_cm: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
}

export interface ApWorkshop {
  id: string;
  code: string;
  duration_minutes: number;
  max_participants: number;
  price_per_student: number | string;
  is_active: boolean;
}

export interface ApCheckItem {
  key: string;
}

export interface ApLookups {
  sizes: ApSizeRange[];
  ppe_categories: string[];
  ppe_statuses: string[];
  inspection_types: string[];
  ticket_statuses: string[];
  school_statuses: string[];
  wristband_colors: string[];
  config: {
    buffer_minutes: number;
    teacher_free_ratio: number;
    teacher_free_per_disabled: number | boolean;
    picnic_capacity: number;
  };
  workshops: ApWorkshop[];
  daily_check_items: ApCheckItem[];
  annual_check_items: ApCheckItem[];
  waiver: { version_id: string; locales: string[] };
}

// --- Slots and dashboard ---

export interface ApSizeStock {
  total: number;
  booked: number;
  remaining: number;
}

export type ApStock = Record<ApVisitorSize, ApSizeStock>;

export interface ApSlot {
  id: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  wristband_color: string;
  is_open: boolean;
  stock: ApStock;
  active_visitors: number;
}

export interface ApAvailability {
  date: string;
  slots: ApSlot[];
}

export interface ApDailyCheckItem {
  key: string;
  ok: boolean;
  notes?: string | null;
}

export interface ApDailyCheck {
  id: string;
  check_date: string;
  checked_by_name: string;
  items: ApDailyCheckItem[];
  outcome: ApInspectionOutcome;
  signature: string | null;
  notes: string | null;
  created_at: string;
}

export interface ApDailyCheckPayload {
  check_date: string;
  checked_by_name: string;
  items: ApDailyCheckItem[];
  signature: string;
  notes?: string | null;
}

export interface ApDashboard {
  date: string;
  slots: ApSlot[];
  on_course_count: number;
  tickets_today: number;
  alerts: {
    expired_blocked: number;
    inspection_overdue: number;
    expiring_soon: number;
    daily_check_done: boolean;
  };
  daily_check: ApDailyCheck | null;
}

// --- Tickets ---

export interface ApAssignment {
  id: string;
  ppe_id: string;
  serial_code: string;
  category: string;
  assigned_at: string;
  returned_at: string | null;
}

export interface ApParticipant {
  id: string;
  full_name: string;
  is_minor: boolean;
  birth_date: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  size: ApVisitorSize | null;
  assignments: ApAssignment[];
}

export interface ApTicket {
  id: string;
  booking_code: string;
  public_token: string;
  slot_date: string;
  slot: { id: string; start_time: string; end_time: string; wristband_color: string };
  contact_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  headcount: number;
  lines: { size: ApVisitorSize; quantity: number }[];
  participants: ApParticipant[];
  wristband_color: string;
  payment_status: ApPaymentStatus;
  status: ApTicketStatus;
  waiver_signed: boolean;
  briefing_completed?: boolean;
  waiver_url_path: string;
  created_at: string;
}

export interface ApTicketPayload {
  slot_id: string;
  slot_date: string;
  contact_name: string;
  contact_email?: string | null;
  contact_phone?: string | null;
  payment_status?: ApPaymentStatus;
  lines: { size: ApVisitorSize; quantity: number }[];
}

export interface ApAssignPpePayload {
  participant_id: string;
  barcode: string;
}

export interface ApReturnPpePayload {
  barcodes?: string[];
  usage_hours?: number;
}

// --- Public waiver ---

export interface ApWaiverTemplate {
  title: string;
  body_html_paragraphs: string[];
  rules: string[];
}

export interface ApSizeTableRow {
  size: ApVisitorSize;
  min_height_cm: number | null;
  max_height_cm: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
}

export interface ApPublicWaiver {
  ticket: {
    booking_code: string;
    slot_date: string;
    start_time: string;
    end_time: string;
    headcount: number;
  };
  signed: boolean;
  waiver: { version_id: string; locale: string; template: ApWaiverTemplate };
  size_table: ApSizeTableRow[];
  qr_payload: string;
}

export interface ApSignerPayload {
  full_name: string;
  fiscal_code: string;
  phone: string;
  email: string;
  birth_date?: string | null;
  height_cm: number;
  weight_kg: number;
}

export interface ApMinorPayload {
  full_name: string;
  birth_date: string;
  height_cm: number;
  weight_kg: number;
}

export interface ApSignWaiverPayload {
  signer: ApSignerPayload;
  minors: ApMinorPayload[];
  signature_data: string;
  accepted_rules: boolean;
  locale: string;
}

export interface ApSignWaiverResult {
  signed: boolean;
  qr_payload: string;
  participants: ApParticipant[];
}

// --- PPE registry ---

export interface ApPpe {
  id: string;
  serial_code: string;
  category: ApPpeCategory;
  size: ApPpeSize;
  min_height_cm: number | null;
  max_height_cm: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
  brand: string | null;
  model: string | null;
  batch_number: string | null;
  purchase_date: string | null;
  first_use_date: string | null;
  manufacturer_max_lifespan_date: string | null;
  rental_cycle_count: number;
  cumulative_usage_hours: number;
  last_inspection_date: string | null;
  next_inspection_due_date: string | null;
  status: ApPpeStatus;
  blocked_reason: ApBlockReason | null;
  lifespan_remaining_days: number | null;
  lifespan_percent_used: number | null;
  is_assignable: boolean;
}

export interface ApPpeFilters {
  category?: string | null;
  size?: string | null;
  status?: string | null;
  search?: string | null;
}

export interface ApPpeBatchPayload {
  category: ApPpeCategory;
  size: ApPpeSize;
  prefix: string;
  count: number;
  brand?: string | null;
  model?: string | null;
  batch_number?: string | null;
  purchase_date?: string | null;
  first_use_date?: string | null;
  manufacturer_max_lifespan_date: string;
  next_inspection_due_date: string;
}

export interface ApInspectionChecklistItem {
  key: string;
  ok: boolean;
}

export interface ApInspection {
  id: string;
  ppe_id: string;
  inspection_type: ApInspectionType;
  outcome: ApInspectionOutcome;
  inspected_on: string;
  inspector_name: string | null;
  inspector_license_number: string | null;
  signature: string | null;
  notes: string | null;
  checklist: ApInspectionChecklistItem[];
  next_due_date: string | null;
}

export interface ApInspectionPayload {
  inspection_type: ApInspectionType;
  outcome: ApInspectionOutcome;
  inspected_on: string;
  inspector_name?: string | null;
  inspector_license_number?: string | null;
  signature?: string | null;
  notes?: string | null;
  checklist?: ApInspectionChecklistItem[];
  next_due_date?: string | null;
}

export interface ApPpeAlertItem {
  type: ApAlertType;
  ppe_id: string | null;
  serial_code: string | null;
  category: string | null;
  due_date: string | null;
  days: number | null;
}

export interface ApPpeAlerts {
  items: ApPpeAlertItem[];
  counts: {
    lifespan_expiring: number;
    lifespan_expired: number;
    inspection_due_soon: number;
    inspection_overdue: number;
  };
  daily_check_done_today: boolean;
}

// --- Educational farm and schools ---

export interface ApSchoolBookingWorkshop {
  workshop_id: string;
  code: string;
  quantity_students: number;
}

export interface ApSchoolBooking {
  id: string;
  institute_name: string;
  mechanographic_code: string | null;
  ipa_office_code: string | null;
  cig_code: string | null;
  cup_code: string | null;
  split_payment: boolean;
  visit_date: string;
  start_time: string;
  end_time: string;
  workshops: ApSchoolBookingWorkshop[];
  picnic_reserved: boolean;
  picnic_seats: number;
  paying_students: number;
  disabled_students: number;
  accompanying_teachers: number;
  free_teachers: number;
  charged_teachers: number;
  total_amount: number | string;
  vat_rate: number | string | null;
  status: ApSchoolStatus;
  fattura_invoice_id: string | null;
  fattura_number: string | null;
  invoiced_at: string | null;
}

export interface ApSchoolBookingPayload {
  institute_name: string;
  mechanographic_code?: string | null;
  ipa_office_code: string;
  cig_code?: string | null;
  cup_code?: string | null;
  split_payment: boolean;
  visit_date: string;
  start_time: string;
  end_time: string;
  workshop_ids: string[];
  picnic_reserved: boolean;
  paying_students: number;
  disabled_students: number;
  accompanying_teachers: number;
}

export interface ApQuoteParams {
  paying_students: number;
  disabled_students: number;
  accompanying_teachers: number;
  workshop_ids: string[];
}

export interface ApQuote {
  free_teachers: number;
  charged_teachers: number;
  picnic_seats: number;
  total_amount: number | string;
}

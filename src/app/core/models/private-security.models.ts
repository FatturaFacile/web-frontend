/**
 * Models of the private security and vigilance module (Mod 282): guards (GPG) with their regulatory documents, H24 shifts, NFC / GPS patrol tours,
 * alarm intervention reports, vigilance contracts with period billing and the alert feed of the central operations room.
 * Every enumeration value is the value stored by the API; the labels are dictionary keys (`PRIVATE_SECURITY.V.<enum>.<value>`).
 */

// --- Enumerations ---

export const PS_QUALIFICATIONS = [
  'armed_gpg',
  'unarmed_security',
  'patrol_driver',
  'control_room_operator',
] as const;
export type PsQualification = (typeof PS_QUALIFICATIONS)[number];

export const PS_JURISDICTION_PROFILES = ['IT_DM_269_2010', 'CH_VSSU_CCL'] as const;
export type PsJurisdictionProfile = (typeof PS_JURISDICTION_PROFILES)[number];

export const PS_AVAILABILITY_STATUSES = ['available', 'on_duty', 'off_duty', 'on_leave'] as const;
export type PsAvailabilityStatus = (typeof PS_AVAILABILITY_STATUSES)[number];

export const PS_DOCUMENT_TYPES = [
  'prefectural_decree',
  'firearm_carry_license',
  'medical_fitness_certificate',
  'shooting_range_qualification',
  'criminal_record_clearance',
  'vssu_training_certificate',
] as const;
export type PsDocumentType = (typeof PS_DOCUMENT_TYPES)[number];

export const PS_VERIFICATION_STATUSES = [
  'valid',
  'expiring_soon',
  'expired',
  'suspended',
  'revoked',
] as const;
export type PsVerificationStatus = (typeof PS_VERIFICATION_STATUSES)[number];

export const PS_SERVICE_TYPES = [
  'fixed_guarding',
  'mobile_patrol',
  'unarmed_concierge',
  'control_room_watch',
  'alarm_standby',
] as const;
export type PsServiceType = (typeof PS_SERVICE_TYPES)[number];

export const PS_SHIFT_STATUSES = [
  'planned',
  'confirmed',
  'in_progress',
  'completed',
  'missed',
  'cancelled',
] as const;
export type PsShiftStatus = (typeof PS_SHIFT_STATUSES)[number];

export const PS_SCAN_STATUSES = [
  'on_time',
  'early',
  'late',
  'out_of_sequence',
  'geofence_mismatch',
  'missed',
] as const;
export type PsScanStatus = (typeof PS_SCAN_STATUSES)[number];

export const PS_PATROL_RECURRENCES = ['daily', 'weekdays', 'weekends', 'weekly', 'on_demand'] as const;
export type PsPatrolRecurrence = (typeof PS_PATROL_RECURRENCES)[number];

export const PS_ALARM_TYPES = [
  'intrusion',
  'panic_hold_up',
  'fire_smoke',
  'technical_fault',
  'man_down',
  'tamper',
] as const;
export type PsAlarmType = (typeof PS_ALARM_TYPES)[number];

export const PS_ALARM_OUTCOMES = [
  'false_alarm_user',
  'false_alarm_technical',
  'verified_break_in',
  'attempted_intrusion',
  'door_window_left_open',
  'police_handed_over',
  'other',
] as const;
export type PsAlarmOutcome = (typeof PS_ALARM_OUTCOMES)[number];

export const PS_SERVICE_CATEGORIES = [
  'tele_alarm_monitoring',
  'night_patrol_rounds',
  'fixed_guarding',
  'keyholding_rapid_response',
  'hybrid_package',
] as const;
export type PsServiceCategory = (typeof PS_SERVICE_CATEGORIES)[number];

export const PS_BILLING_CYCLES = ['monthly', 'quarterly', 'annual'] as const;
export type PsBillingCycle = (typeof PS_BILLING_CYCLES)[number];

export const PS_CONTRACT_STATUSES = ['draft', 'active', 'suspended', 'expired', 'terminated'] as const;
export type PsContractStatus = (typeof PS_CONTRACT_STATUSES)[number];

export const PS_ALERT_TYPES = [
  'man_down_emergency',
  'missed_patrol_checkpoint',
  'out_of_sequence_scan',
  'alarm_sla_breach',
  'expired_guard_credential_attempt',
  'credential_expiring',
] as const;
export type PsAlertType = (typeof PS_ALERT_TYPES)[number];

export const PS_ALERT_SEVERITIES = ['critical', 'high', 'medium'] as const;
export type PsAlertSeverity = (typeof PS_ALERT_SEVERITIES)[number];

export const PS_COMPLIANCE_LEVELS = ['compliant', 'expiring_soon', 'blocked'] as const;
export type PsComplianceLevel = (typeof PS_COMPLIANCE_LEVELS)[number];

// --- Envelope and refusals ---

export interface PsPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface PsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PsPageMeta & Record<string, unknown>;
}

/** One reason a guard cannot stand a shift: a missing, expired, suspended or revoked requirement. */
export interface PsViolation {
  code:
    | 'guard_inactive'
    | 'not_armed_qualified'
    | 'document_missing'
    | 'document_expired'
    | 'document_suspended'
    | 'document_revoked';
  document_type: PsDocumentType | null;
  expiry_date: string | null;
  days_overdue: number;
}

/** RFC 7807 refusal of the API: `code` names the cause, `violations` lists every blocking credential. */
export interface PsProblem {
  code?: string;
  message?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null | PsViolation[]>;
  violations?: PsViolation[];
}

export interface PsEligibility {
  eligible: boolean;
  violations: PsViolation[];
  guard_id: string;
  until: string;
}

// --- Guards and documents ---

export interface PsLicense {
  id: string;
  security_guard_id: string;
  document_type: PsDocumentType;
  document_number: string | null;
  issuing_authority: string | null;
  issue_date: string | null;
  expiry_date: string;
  grace_days: number;
  attachment_path: string | null;
  notes: string | null;
  verification_status: PsVerificationStatus;
  stored_status: PsVerificationStatus;
  days_remaining: number;
}

export interface PsGuard {
  id: string;
  user_id: string | null;
  employee_id: string | null;
  badge_number: string;
  full_name: string;
  qualification: PsQualification;
  jurisdiction_profile: PsJurisdictionProfile;
  weapon_serial: string | null;
  weapon_caliber: string | null;
  radio_terminal_id: string | null;
  availability_status: PsAvailabilityStatus;
  is_active: boolean;
  compliance_level: PsComplianceLevel;
  licenses?: PsLicense[];
}

export interface PsGuardPayload {
  badge_number?: string;
  full_name?: string;
  qualification?: PsQualification;
  jurisdiction_profile?: PsJurisdictionProfile;
  weapon_serial?: string | null;
  weapon_caliber?: string | null;
  radio_terminal_id?: string | null;
  availability_status?: PsAvailabilityStatus;
  is_active?: boolean;
}

export interface PsLicensePayload {
  document_type?: PsDocumentType;
  document_number?: string | null;
  issuing_authority?: string | null;
  issue_date?: string | null;
  expiry_date?: string;
  grace_days?: number;
  verification_status?: PsVerificationStatus;
  attachment_path?: string | null;
  notes?: string | null;
}

export interface PsGuardFilters {
  search?: string;
  qualification?: PsQualification;
  availability_status?: PsAvailabilityStatus;
  is_active?: boolean;
  per_page?: number;
}

export interface PsMatrixDocument {
  id: string;
  document_number: string | null;
  expiry_date: string;
  days_remaining: number;
  status: PsVerificationStatus;
}

export interface PsMatrixRow {
  guard_id: string;
  badge_number: string;
  full_name: string;
  qualification: PsQualification;
  jurisdiction_profile: PsJurisdictionProfile;
  level: PsComplianceLevel;
  documents: Record<PsDocumentType, PsMatrixDocument | null>;
}

export interface PsEligibilityQuery {
  service_type: PsServiceType;
  requires_armed_guard: boolean;
  until?: string;
}

// --- Sites ---

export interface PsSite {
  id: string;
  customer_id: string | null;
  site_code: string;
  name: string;
  address: string | null;
  city: string | null;
  postal_code: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  access_instructions: string | null;
  is_active: boolean;
}

export interface PsSitePayload {
  customer_id?: string | null;
  site_code?: string;
  name?: string;
  address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  access_instructions?: string | null;
  is_active?: boolean;
}

// --- Shifts ---

export interface PsShift {
  id: string;
  customer_id: string | null;
  site_id: string | null;
  security_guard_id: string;
  vehicle_code: string | null;
  patrol_tour_id: string | null;
  service_type: PsServiceType;
  scheduled_start_at: string;
  scheduled_end_at: string;
  actual_start_at: string | null;
  actual_end_at: string | null;
  requires_armed_guard: boolean;
  shift_status: PsShiftStatus;
  man_down_alert_active: boolean;
  man_down_triggered_at: string | null;
  man_down_acknowledged_by: string | null;
  man_down_acknowledged_at: string | null;
  handover_notes: string | null;
  guard?: { id: string; full_name: string; badge_number: string; qualification: PsQualification };
  site?: { id: string; name: string; site_code: string } | null;
  tour?: { id: string; tour_code: string; name: string } | null;
}

export interface PsShiftPayload {
  security_guard_id?: string;
  site_id?: string | null;
  patrol_tour_id?: string | null;
  vehicle_code?: string | null;
  service_type?: PsServiceType;
  scheduled_start_at?: string;
  scheduled_end_at?: string;
  requires_armed_guard?: boolean;
  handover_notes?: string | null;
}

export interface PsShiftFilters {
  from?: string;
  to?: string;
  guard_id?: string;
  site_id?: string;
  service_type?: PsServiceType;
  shift_status?: PsShiftStatus;
  per_page?: number;
}

// --- Patrols ---

export interface PsCheckpoint {
  id: string;
  patrol_tour_id: string;
  sequence_order: number;
  checkpoint_name: string;
  nfc_tag_uid: string;
  qr_fallback_code: string | null;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_meters: number;
  expected_offset_minutes: number;
  mandatory_photo: boolean;
  instructions: string | null;
}

export interface PsTour {
  id: string;
  site_id: string | null;
  tour_code: string;
  name: string;
  route_description: string | null;
  scheduled_start_time: string;
  expected_duration_minutes: number;
  recurrence: PsPatrolRecurrence;
  tolerance_minutes: number;
  is_active: boolean;
  site?: { id: string; name: string } | null;
  checkpoints?: PsCheckpoint[];
}

export interface PsCheckpointPayload {
  id?: string | null;
  sequence_order: number;
  checkpoint_name: string;
  nfc_tag_uid: string;
  qr_fallback_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofence_radius_meters?: number;
  expected_offset_minutes?: number;
  mandatory_photo?: boolean;
  instructions?: string | null;
}

export interface PsTourPayload {
  site_id?: string | null;
  tour_code?: string;
  name?: string;
  route_description?: string | null;
  scheduled_start_time?: string;
  expected_duration_minutes?: number;
  recurrence?: PsPatrolRecurrence;
  tolerance_minutes?: number;
  is_active?: boolean;
  checkpoints?: PsCheckpointPayload[];
}

export interface PsScan {
  id: string;
  patrol_tour_id: string;
  guard_shift_schedule_id: string;
  patrol_tour_checkpoint_id: string;
  security_guard_id: string;
  client_reference: string | null;
  scanned_nfc_uid: string | null;
  scanned_at: string | null;
  synced_at: string | null;
  latitude: number | null;
  longitude: number | null;
  gps_distance_meters: number | null;
  sequence_valid: boolean;
  within_time_window: boolean;
  scan_status: PsScanStatus;
  anomaly_notes: string | null;
  photo_evidence_path: string | null;
  checkpoint?: { id: string; checkpoint_name: string; sequence_order: number } | null;
  guard?: { id: string; full_name: string } | null;
}

export interface PsScanFilters {
  guard_shift_schedule_id?: string;
  patrol_tour_id?: string;
  security_guard_id?: string;
  scan_status?: PsScanStatus;
  from?: string;
  to?: string;
  per_page?: number;
}

export interface PsPatrolProgressRow {
  checkpoint_id: string;
  sequence_order: number;
  checkpoint_name: string;
  scan_status: PsScanStatus | null;
  scanned_at: string | null;
  expected_at: string;
}

// --- Alarms ---

export interface PsPhotoAttachment {
  path: string;
  caption?: string | null;
}

export interface PsAlarm {
  id: string;
  report_number: string;
  customer_id: string;
  site_id: string | null;
  vigilance_contract_id: string | null;
  guard_shift_schedule_id: string | null;
  assigned_guard_id: string | null;
  dispatched_by_operator_id: string | null;
  alarm_zone: string | null;
  alarm_type: PsAlarmType;
  alarm_received_at: string;
  guard_dispatched_at: string | null;
  guard_arrived_at: string | null;
  intervention_closed_at: string | null;
  dispatch_reaction_seconds: number | null;
  travel_seconds: number | null;
  total_response_minutes: number | null;
  sla_target_minutes: number | null;
  sla_met: boolean | null;
  outcome: PsAlarmOutcome | null;
  police_notified: boolean;
  police_case_number: string | null;
  findings_summary: string | null;
  photo_attachments: PsPhotoAttachment[] | null;
  customer_signer_name: string | null;
  customer_signature_data?: string | null;
  signed_at: string | null;
  is_signed: boolean;
  billable_extra_callout: boolean;
  billed_invoice_id: string | null;
  site?: { id: string; name: string; site_code: string } | null;
  guard?: { id: string; full_name: string; badge_number: string } | null;
  contract?: { id: string; contract_code: string; sla_target_minutes: number } | null;
}

export interface PsAlarmPayload {
  customer_id?: string | null;
  site_id?: string | null;
  vigilance_contract_id?: string | null;
  guard_shift_schedule_id?: string | null;
  assigned_guard_id?: string | null;
  alarm_zone?: string | null;
  alarm_type?: PsAlarmType;
  alarm_received_at?: string;
  guard_dispatched_at?: string | null;
}

export interface PsAlarmClosePayload {
  outcome: PsAlarmOutcome;
  intervention_closed_at?: string | null;
  police_notified?: boolean;
  police_case_number?: string | null;
  findings_summary: string;
  photo_attachments?: PsPhotoAttachment[];
}

export interface PsAlarmFilters {
  status?: 'open' | 'closed';
  site_id?: string;
  vigilance_contract_id?: string;
  assigned_guard_id?: string;
  alarm_type?: PsAlarmType;
  outcome?: PsAlarmOutcome;
  sla_met?: boolean;
  from?: string;
  to?: string;
  per_page?: number;
}

// --- Contracts and billing ---

export interface PsContract {
  id: string;
  contract_code: string;
  customer_id: string;
  customer_name: string | null;
  site_id: string | null;
  service_category: PsServiceCategory;
  start_date: string;
  end_date: string | null;
  billing_cycle: PsBillingCycle;
  recurring_fee_amount: string;
  currency: 'EUR' | 'CHF';
  vat_rate: string;
  included_free_callouts_per_period: number;
  extra_callout_unit_price: string;
  false_alarm_surcharge_amount: string;
  sla_target_minutes: number;
  status: PsContractStatus;
  site?: { id: string; name: string } | null;
}

export interface PsContractPayload {
  contract_code?: string;
  customer_id?: string;
  site_id?: string | null;
  service_category?: PsServiceCategory;
  start_date?: string;
  end_date?: string | null;
  billing_cycle?: PsBillingCycle;
  recurring_fee_amount?: number;
  currency?: 'EUR' | 'CHF';
  vat_rate?: number;
  included_free_callouts_per_period?: number;
  extra_callout_unit_price?: number;
  false_alarm_surcharge_amount?: number;
  sla_target_minutes?: number;
  status?: PsContractStatus;
}

export interface PsContractFilters {
  status?: PsContractStatus;
  customer_id?: string;
  service_category?: PsServiceCategory;
  per_page?: number;
}

export interface PsBillingLine {
  kind: 'recurring' | 'extra_callout' | 'false_alarm_surcharge';
  description: string;
  quantity: number;
  unit_price: number;
  net: number;
  alarm_id?: string;
}

export interface PsBillingTotals {
  net: string;
  vat: string;
  gross: string;
}

export interface PsBillingPlan {
  contract_id: string;
  contract_code: string;
  customer_id: string;
  customer_name: string;
  currency: 'EUR' | 'CHF';
  vat_rate: number;
  billing_cycle: PsBillingCycle;
  status: 'ready' | 'skipped' | 'invoiced';
  skip_reason: string | null;
  period_start?: string;
  period_end?: string;
  recurring?: { due: boolean; net: string };
  callouts?: {
    total: number;
    free_allowance: number;
    covered: number;
    extra: number;
    false_alarm_surcharges: number;
  };
  lines: PsBillingLine[];
  totals: PsBillingTotals;
  invoice_id: string | null;
  invoice_number?: string | null;
}

export interface PsBillingResult {
  year: number;
  month: number;
  contracts: PsBillingPlan[];
  totals: PsBillingTotals & { invoices: number };
}

export interface PsBillingQuery {
  year: number;
  month: number;
  customer_id?: string | null;
  contract_id?: string | null;
}

// --- Alerts and dashboard ---

export interface PsAlert {
  id: string;
  alert_type: PsAlertType;
  severity: PsAlertSeverity;
  title_key: string;
  message: string | null;
  context: Record<string, unknown> | null;
  reference_type: string | null;
  reference_id: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolution_notes: string | null;
  created_at: string | null;
}

export interface PsAlertFilters {
  status?: 'open' | 'acknowledged';
  alert_type?: PsAlertType;
  severity?: PsAlertSeverity;
  per_page?: number;
}

export interface PsDashboardKpis {
  active_shifts: number;
  active_patrols: number;
  open_alarms: number;
  sla_measured: number;
  sla_compliance_percent: number | null;
  expiring_credentials: number;
  expired_credentials: number;
  blocked_guards: number;
  guards_expiring_soon: number;
  unacknowledged_alerts: number;
  man_down_active: number;
}

export interface PsDashboardShift {
  id: string;
  guard_name: string | null;
  badge_number: string | null;
  site_name: string | null;
  service_type: PsServiceType;
  scheduled_start_at: string;
  scheduled_end_at: string;
  man_down_alert_active: boolean;
  patrol: { tour_code: string | null; checkpoints: number; scanned: number; missed: number } | null;
}

export interface PsDashboard {
  kpis: PsDashboardKpis;
  active_shifts: PsDashboardShift[];
  open_alerts: PsAlert[];
}

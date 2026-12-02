/**
 * Wire types of the attendance and time tracking module (Mod 072, `/api/v1/attendance`).
 * They mirror the JSON resources of `modules/97_AttendanceTracking`; every user-facing text is a translation key.
 */

export const ATTENDANCE_WORK_MODES = [
  'on_site_office',
  'remote_smart_working',
  'field_client_site',
  'business_trip',
] as const;
export type AttendanceWorkMode = (typeof ATTENDANCE_WORK_MODES)[number];

export const ATTENDANCE_PUNCH_TYPES = [
  'clock_in',
  'break_start',
  'break_end',
  'clock_out',
] as const;
export type AttendancePunchType = (typeof ATTENDANCE_PUNCH_TYPES)[number];

export const ATTENDANCE_EVENT_TYPES = [
  ...ATTENDANCE_PUNCH_TYPES,
  'simplified_daily_entry',
] as const;
export type AttendanceEventType = (typeof ATTENDANCE_EVENT_TYPES)[number];

export const ATTENDANCE_CLOCK_CHANNELS = [
  'web',
  'mobile_app',
  'kiosk_badge_nfc_qr',
  'hardware_terminal_api',
  'correction',
] as const;
export type AttendanceClockChannel = (typeof ATTENDANCE_CLOCK_CHANNELS)[number];

export const ATTENDANCE_COMPLIANCE_STATUSES = ['compliant', 'warning', 'violation'] as const;
export type AttendanceComplianceStatus = (typeof ATTENDANCE_COMPLIANCE_STATUSES)[number];

export const ATTENDANCE_ANOMALY_SEVERITIES = ['warning', 'violation'] as const;
export type AttendanceAnomalySeverity = (typeof ATTENDANCE_ANOMALY_SEVERITIES)[number];

export const ATTENDANCE_ANOMALY_CODES = [
  'CH_ARG_ART15_BREAK_SHORTFALL',
  'CH_ARG_DAILY_REST_UNDER_11H',
  'CH_ARG_WEEKLY_MAX_EXCEEDED',
  'IT_DLGS66_BREAK_6H_MISSING',
  'IT_DLGS66_REST_11H_VIOLATION',
  'IT_DLGS66_WEEKLY_48H_AVG_EXCEEDED',
  'FRONTALIERE_TELEWORK_25PCT_THRESHOLD_WARNING',
  'MISSING_CLOCK_OUT',
  'OUTSIDE_GEOFENCE',
] as const;
export type AttendanceAnomalyCode = (typeof ATTENDANCE_ANOMALY_CODES)[number];

export const ATTENDANCE_CORRECTION_REASONS = [
  'forgot_to_clock',
  'badge_malfunction',
  'external_client_meeting',
  'connectivity_issue',
  'other',
] as const;
export type AttendanceCorrectionReason = (typeof ATTENDANCE_CORRECTION_REASONS)[number];

export const ATTENDANCE_CORRECTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type AttendanceCorrectionStatus = (typeof ATTENDANCE_CORRECTION_STATUSES)[number];

export const ATTENDANCE_JURISDICTIONS = ['CH', 'IT'] as const;
export type AttendanceJurisdiction = (typeof ATTENDANCE_JURISDICTIONS)[number];

export const ATTENDANCE_OVERTIME_MODES = ['time_bank_gleitzeit', 'payroll_payout'] as const;
export type AttendanceOvertimeMode = (typeof ATTENDANCE_OVERTIME_MODES)[number];

export const ATTENDANCE_SECO_REGIMES = [
  'full_art_73',
  'simplified_art_73b',
  'waiver_art_73a',
] as const;
export type AttendanceSecoRegime = (typeof ATTENDANCE_SECO_REGIMES)[number];

export const ATTENDANCE_TRACKING_MODES = [
  'standard_detailed',
  'simplified_daily_total',
  'exempt_waiver',
] as const;
export type AttendanceTrackingMode = (typeof ATTENDANCE_TRACKING_MODES)[number];

export const ATTENDANCE_GEOFENCE_ENFORCEMENT_MODES = [
  'disabled',
  'warn_only',
  'strict_block',
] as const;
export type AttendanceGeofenceEnforcementMode =
  (typeof ATTENDANCE_GEOFENCE_ENFORCEMENT_MODES)[number];

export const ATTENDANCE_AUDIT_LOG_ACTIONS = [
  'created',
  'rectified',
  'approved',
  'rejected',
] as const;
export type AttendanceAuditLogAction = (typeof ATTENDANCE_AUDIT_LOG_ACTIONS)[number];

export const ATTENDANCE_TIME_BANK_BUCKETS = ['gleitzeit', 'ueberzeit_arg'] as const;
export type AttendanceTimeBankBucket = (typeof ATTENDANCE_TIME_BANK_BUCKETS)[number];

export const ATTENDANCE_TIME_BANK_TRANSACTION_TYPES = [
  'daily_delta',
  'adjustment',
  'payroll_payout',
  'accrual',
  'usage',
  'manual_adjustment',
  'monthly_close',
] as const;
export type AttendanceTimeBankTransactionType =
  (typeof ATTENDANCE_TIME_BANK_TRANSACTION_TYPES)[number];

export const ATTENDANCE_TIMESHEET_STATUSES = [
  'open',
  'anomaly_pending',
  'validated',
  'closed_for_payroll',
] as const;
export type AttendanceTimesheetStatus = (typeof ATTENDANCE_TIMESHEET_STATUSES)[number];

/** The state of the shift the status endpoint reports (a derived value, not a backed enum). */
export const ATTENDANCE_CLOCK_STATES = ['clocked_out', 'working', 'on_break'] as const;
export type AttendanceClockState = (typeof ATTENDANCE_CLOCK_STATES)[number];

export const ATTENDANCE_EXPORT_FORMATS = ['csv', 'xlsx', 'json', 'pdf'] as const;
export type AttendanceExportFormat = (typeof ATTENDANCE_EXPORT_FORMATS)[number];

/** The envelope of every attendance answer. */
export interface AttendanceResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface AttendancePagedResponse<T> extends AttendanceResponse<T[]> {
  meta: { current_page: number; per_page: number; total: number; last_page: number };
}

/** RFC 7807 body of a domain refusal: `code` is the key of `ATTENDANCE.ERR.<code>`, `context` carries its parameters. */
export interface AttendanceProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
}

export interface AttendanceEmployeeSummary {
  id: string;
  employee_number: string | null;
  full_name: string;
  department_id: string | null;
}

export interface AttendanceProfile {
  /** Null while the employee has no saved profile (the establishment default is returned). */
  id: string | null;
  is_default: boolean;
  employee_id: string;
  employee?: AttendanceEmployeeSummary;
  jurisdiction: AttendanceJurisdiction;
  timezone: string;
  swiss_seco_regime: AttendanceSecoRegime | null;
  effective_regime: AttendanceSecoRegime | null;
  tracking_mode?: AttendanceTrackingMode;
  individual_waiver_signed: boolean;
  waiver_signed_at?: string | null;
  annual_gross_salary_chf: number | null;
  weekly_contractual_minutes: number;
  contractual_daily_minutes?: number;
  swiss_max_weekly_legal_minutes: number;
  is_cross_border_commuter: boolean;
  telework_max_percentage: number;
  meal_voucher_eligible: boolean;
  meal_voucher_min_worked_minutes: number;
  geofencing_required_onsite: boolean;
  allow_remote_smart_working: boolean;
  auto_deduct_mandatory_break: boolean;
  gps_consent_accepted_at?: string | null;
  badge_identifier: string | null;
}

/** The writable fields of `PUT /profiles/{employeeId}`. */
export interface AttendanceProfilePayload {
  jurisdiction?: AttendanceJurisdiction;
  swiss_seco_regime?: AttendanceSecoRegime | null;
  tracking_mode?: AttendanceTrackingMode;
  individual_waiver_signed?: boolean;
  annual_gross_salary_chf?: number | null;
  weekly_contractual_minutes?: number;
  swiss_max_weekly_legal_minutes?: number;
  is_cross_border_commuter?: boolean;
  telework_max_percentage?: number;
  meal_voucher_eligible?: boolean;
  meal_voucher_min_worked_minutes?: number;
  geofencing_required_onsite?: boolean;
  allow_remote_smart_working?: boolean;
  auto_deduct_mandatory_break?: boolean;
  badge_identifier?: string | null;
}

export interface AttendanceGeofenceSite {
  id: string;
  name: string;
  code: string;
  address: string | null;
  country_code: AttendanceJurisdiction;
  latitude: number;
  longitude: number;
  radius_meters: number;
  allowed_wifi_ssids: string[];
  has_kiosk_token: boolean;
  kiosk_token_issued_at: string | null;
  is_active: boolean;
}

export interface AttendanceGeofenceSitePayload {
  name: string;
  code: string;
  address: string | null;
  country_code: AttendanceJurisdiction;
  latitude: number;
  longitude: number;
  radius_meters: number;
  allowed_wifi_ssids: string[];
  is_active: boolean;
}

export interface AttendanceKioskTokenResult {
  site: AttendanceGeofenceSite;
  /** Shown once: the previous token stops working. */
  kiosk_token: string;
}

export interface AttendanceClockEvent {
  id: string;
  employee_id: string;
  work_date: string;
  occurred_at: string;
  occurred_at_local: string;
  timezone: string;
  event_type: AttendanceEventType;
  work_mode: AttendanceWorkMode;
  channel: AttendanceClockChannel;
  duration_minutes: number | null;
  geo_latitude: number | null;
  geo_longitude: number | null;
  geo_accuracy_meters: number | null;
  virtual_geofence_site_id: string | null;
  is_within_geofence: boolean | null;
  wifi_ssid_matched: boolean | null;
  badge_or_device_identifier: string | null;
  is_manual_correction: boolean;
  correction_request_id: string | null;
  anomaly_reason: string | null;
  recorded_by_user_id: string | null;
}

/** One finding of the labour law evaluators; `params` fill the `{placeholders}` of `ATTENDANCE.ANOMALY_<CODE>`. */
export interface AttendanceAnomaly {
  code: AttendanceAnomalyCode;
  severity: AttendanceAnomalySeverity;
  params: Record<string, string | number | boolean | null> | [];
}

export interface AttendanceTimesheet {
  id: string;
  employee_id: string;
  employee?: AttendanceEmployeeSummary;
  work_date: string;
  jurisdiction: AttendanceJurisdiction;
  seco_regime: AttendanceSecoRegime | null;
  work_mode: AttendanceWorkMode | null;
  first_clock_in_at: string | null;
  last_clock_out_at: string | null;
  scheduled_minutes: number;
  actual_worked_minutes: number;
  break_minutes: number;
  mandatory_unpaid_break_deducted_minutes: number;
  delta_flextime_minutes: number;
  swiss_ueberstunden_minutes: number;
  swiss_ueberzeit_minutes: number;
  italian_overtime_minutes: number;
  approved_overtime_minutes: number;
  overtime_compensation_mode: AttendanceOvertimeMode | null;
  night_shift_minutes: number;
  sunday_holiday_minutes: number;
  meal_voucher_eligible: boolean;
  compliance_status: AttendanceComplianceStatus;
  compliance_anomalies: AttendanceAnomaly[];
  status: AttendanceTimesheetStatus;
  validated_at: string | null;
  validated_by_user_id: string | null;
  validation_note: string | null;
  closed_at: string | null;
}

export interface AttendanceTimeBankLedger {
  employee_id: string;
  gleitzeit_balance_minutes: number;
  ueberzeit_arg_balance_minutes: number;
  ytd_year: number;
  telework_days_ytd: number;
  total_working_days_ytd: number;
  telework_percentage_ytd: number;
}

export interface AttendanceTeleworkQuota {
  applicable: boolean;
  telework_days: number;
  working_days: number;
  percentage: number;
  maximum_percentage: number;
  warning_percentage: number;
  year: number;
}

export interface AttendanceSettings {
  id: string | null;
  is_default: boolean;
  default_country_regime: AttendanceJurisdiction;
  standard_daily_minutes: number;
  standard_weekly_minutes: number;
  annual_overtime_cap_minutes: number;
  geofence_enforcement_mode: AttendanceGeofenceEnforcementMode;
  gps_privacy_disclosure_key: string;
  retention_lock_years: number;
}

export interface AttendanceSettingsPayload {
  default_country_regime?: AttendanceJurisdiction;
  standard_daily_minutes?: number;
  standard_weekly_minutes?: number;
  annual_overtime_cap_minutes?: number;
  geofence_enforcement_mode?: AttendanceGeofenceEnforcementMode;
  gps_privacy_disclosure_key?: string;
  retention_lock_years?: number;
}

export interface AttendanceStatus {
  employee: AttendanceEmployeeSummary;
  profile: AttendanceProfile;
  settings?: AttendanceSettings;
  state: AttendanceClockState;
  work_mode: AttendanceWorkMode | null;
  work_date: string;
  shift_started_at: string | null;
  current_interval_started_at: string | null;
  closed_worked_minutes: number;
  live_worked_minutes: number;
  break_minutes: number;
  required_break_minutes: number;
  remaining_break_minutes: number;
  allowed_actions: (AttendancePunchType | 'simplified_daily_entry')[];
  seco_regime: AttendanceSecoRegime | null;
  simplified_entry: boolean;
  events: AttendanceClockEvent[];
  timesheet: AttendanceTimesheet | null;
  time_bank: AttendanceTimeBankLedger;
  meal_vouchers_month: number;
  telework: AttendanceTeleworkQuota;
  geofencing_required_onsite: boolean;
  sites: AttendanceGeofenceSite[];
  server_time: string;
  timezone: string;
}

/** The position read at the punch moment only. */
export interface AttendancePosition {
  latitude: number;
  longitude: number;
  accuracy_meters: number | null;
}

export interface AttendanceClockPayload {
  event_type: AttendancePunchType;
  work_mode: AttendanceWorkMode;
  channel?: 'web' | 'mobile_app';
  latitude?: number;
  longitude?: number;
  accuracy_meters?: number;
  virtual_geofence_site_id?: string;
}

export interface AttendancePunchPayload {
  work_mode?: AttendanceWorkMode;
  channel?: 'web' | 'mobile_app';
  latitude?: number;
  longitude?: number;
  accuracy_meters?: number;
  wifi_ssid?: string;
  virtual_geofence_site_id?: string;
  badge_or_device_identifier?: string;
  device_info?: string;
  notes?: string;
}

export interface AttendanceClockResult {
  event: AttendanceClockEvent;
  duplicate: boolean;
  timesheet: AttendanceTimesheet | null;
}

export interface AttendanceSimplifiedPayload {
  work_date: string;
  duration_minutes: number;
  work_mode: AttendanceWorkMode;
  channel?: 'web' | 'mobile_app';
}

export interface AttendanceCorrection {
  id: string;
  employee_id: string;
  employee?: AttendanceEmployeeSummary;
  work_date: string;
  requested_event_type: AttendanceEventType;
  requested_timestamp: string | null;
  requested_duration_minutes: number | null;
  requested_work_mode: AttendanceWorkMode;
  reason_code: AttendanceCorrectionReason;
  notes: string | null;
  status: AttendanceCorrectionStatus;
  requested_by_user_id: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  resulting_event_id: string | null;
  created_at: string | null;
}

export interface AttendanceCorrectionPayload {
  employee_id?: string;
  work_date: string;
  requested_event_type: AttendanceEventType;
  /** Local wall clock of the establishment without offset: `Y-m-d\TH:i`. */
  requested_timestamp?: string;
  requested_duration_minutes?: number;
  requested_work_mode: AttendanceWorkMode;
  reason_code: AttendanceCorrectionReason;
  notes?: string | null;
}

export interface AttendanceMonthlyDay {
  date: string;
  /** ISO weekday: 1 Monday to 7 Sunday. */
  weekday: number;
  is_holiday: boolean;
  is_weekend: boolean;
  is_absent: boolean;
  scheduled_minutes: number;
  timesheet: AttendanceTimesheet | null;
  events: AttendanceClockEvent[];
  pending_corrections: AttendanceCorrection[];
}

export interface AttendanceMonthlyTotals {
  scheduled_minutes: number;
  worked_minutes: number;
  break_minutes: number;
  delta_flextime_minutes: number;
  ueberstunden_minutes: number;
  ueberzeit_minutes: number;
  italian_overtime_minutes: number;
  night_minutes: number;
  sunday_holiday_minutes: number;
  meal_vouchers: number;
  anomaly_days: number;
}

export interface AttendanceClosure {
  id: string;
  employee_id: string;
  year: number;
  month: number;
  jurisdiction: AttendanceJurisdiction;
  totals: Record<string, unknown>;
  payroll_payload: Record<string, unknown>;
  closed_by_user_id: string | null;
  closed_at: string;
}

export interface AttendanceMonthlyTimesheet {
  employee: AttendanceEmployeeSummary;
  profile: AttendanceProfile;
  year: number;
  month: number;
  days: AttendanceMonthlyDay[];
  totals: AttendanceMonthlyTotals;
  time_bank: AttendanceTimeBankLedger;
  closure: AttendanceClosure | null;
}

export interface AttendanceTimeBankTransaction {
  id: string;
  daily_attendance_timesheet_id: string | null;
  monthly_closure_id: string | null;
  bucket: AttendanceTimeBankBucket;
  type: AttendanceTimeBankTransactionType;
  minutes: number;
  balance_after_minutes: number;
  effective_date: string;
  reason_code: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
  notes?: string | null;
}

export interface AttendanceTimeBankLedgerFilters {
  bucket?: AttendanceTimeBankBucket;
  type?: AttendanceTimeBankTransactionType;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface AttendanceTimeBankAdjustmentPayload {
  bucket?: AttendanceTimeBankBucket;
  type?: 'accrual' | 'usage' | 'payroll_payout' | 'manual_adjustment' | 'monthly_close';
  minutes_delta: number;
  entry_date?: string;
  reason: string;
  notes?: string | null;
}

export interface AttendanceTimeBankAdjustmentResult {
  transaction: AttendanceTimeBankTransaction;
  ledger: AttendanceTimeBankLedger;
}

export interface AttendanceAuditLog {
  id: string;
  time_entry_id: string | null;
  employee_id: string;
  employee?: AttendanceEmployeeSummary;
  action: AttendanceAuditLogAction;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  reason: string | null;
  performed_by_user_id: string | null;
  performed_at: string;
  ip_address: string | null;
  user_agent: string | null;
}

export interface AttendanceAuditLogFilters {
  employee_id?: string;
  time_entry_id?: string;
  action?: AttendanceAuditLogAction;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface AttendanceDailyDetails {
  work_date: string;
  employee: AttendanceEmployeeSummary;
  profile: AttendanceProfile;
  timesheet: AttendanceTimesheet | null;
  events: AttendanceClockEvent[];
  corrections: AttendanceCorrection[];
  audit_logs: AttendanceAuditLog[];
}

export interface AttendanceTimeBankStatus {
  employee: AttendanceEmployeeSummary;
  ledger: AttendanceTimeBankLedger;
  transactions: AttendanceTimeBankTransaction[];
  meal_vouchers_month: number;
  telework: AttendanceTeleworkQuota;
}

export interface AttendancePendingCorrection {
  request: AttendanceCorrection;
  original_events: AttendanceClockEvent[];
}

export interface AttendanceOvertimeRow {
  employee: AttendanceEmployeeSummary;
  jurisdiction: AttendanceJurisdiction;
  worked_minutes: number;
  scheduled_minutes: number;
  delta_flextime_minutes: number;
  ueberstunden_minutes: number;
  ueberzeit_minutes: number;
  italian_overtime_minutes: number;
  overtime_minutes: number;
  approved_overtime_minutes: number;
  anomaly_days: number;
  pending_corrections: number;
  closed: boolean;
  closure_id: string | null;
  can_close: boolean;
}

export interface AttendanceApprovals {
  year: number;
  month: number;
  corrections: AttendancePendingCorrection[];
  anomalies: AttendanceTimesheet[];
  overtime: AttendanceOvertimeRow[];
}

export interface AttendanceAllocation {
  employee_id: string;
  mode: AttendanceOvertimeMode;
  approved_minutes?: number | null;
}

export interface AttendanceMonthlyClosePayload {
  year: number;
  month: number;
  employee_ids?: string[];
  default_mode: AttendanceOvertimeMode;
  allocations: AttendanceAllocation[];
}

export interface AttendanceClosedEmployee {
  employee_id: string;
  closure_id: string;
  approved_overtime_minutes: number;
  compensation_mode: AttendanceOvertimeMode;
  payout_minutes: number;
}

export interface AttendanceBlockedEmployee {
  employee_id: string;
  code: string;
  context: Record<string, unknown> | [];
}

export interface AttendanceMonthlyCloseResult {
  closed: AttendanceClosedEmployee[];
  blocked: AttendanceBlockedEmployee[];
}

export interface AttendanceAuditQuery {
  jurisdiction: AttendanceJurisdiction;
  from: string;
  to: string;
  employee_id?: string;
  department_id?: string;
  format: AttendanceExportFormat;
}

export interface AttendanceLulExportQuery {
  month: string;
  format: AttendanceExportFormat;
  employee_id?: string;
  department_id?: string;
}

export interface AttendanceSecoExportQuery {
  from: string;
  to: string;
  format: AttendanceExportFormat;
  employee_id?: string;
  department_id?: string;
}

/** A downloaded file: the content and the name the API gave it. */
export interface AttendanceDownload {
  blob: Blob;
  filename: string;
}

/** The live state of an employee on the presence board (derived from the last punch, not a backed enum). */
export const ATTENDANCE_PRESENCE_STATES = ['working', 'break', 'out'] as const;
export type AttendancePresenceState = (typeof ATTENDANCE_PRESENCE_STATES)[number];

export interface AttendancePresenceEmployee {
  employee_id: string;
  full_name: string;
  employee_number: string | null;
  department_id: string | null;
  state: AttendancePresenceState;
  /** When the current state began; null while the employee is out. */
  since: string | null;
  last_event_type: AttendancePunchType | null;
  is_within_geofence: boolean | null;
  virtual_geofence_site_id: string | null;
}

export interface AttendancePresence {
  employees: AttendancePresenceEmployee[];
  totals: Record<AttendancePresenceState, number>;
}

/** A punch entered by the personnel office for an employee; the reason is mandatory and goes to the audit log. */
export interface AttendanceManualEntryPayload {
  employee_id: string;
  event_type: AttendancePunchType;
  /** ISO 8601 instant. */
  occurred_at: string;
  work_mode?: AttendanceWorkMode;
  reason: string;
}

export interface AttendanceManualEntryResult {
  event: AttendanceClockEvent;
  timesheet: AttendanceTimesheet | null;
}

/**
 * Wire types of `/api/v1/hr/payroll-reconciliation/{year}/{month}` (read, lock, export). They follow
 * `docs/hcm-reconciliation-and-dashboard-contract.md` of web-api; the OpenAPI client has no generated types for these endpoints yet.
 */

export interface Envelope<T, M = undefined> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export type ClosingStatus = 'open' | 'closed' | 'reopened';
export type AnomalySeverity = 'blocking' | 'warning';
export type Jurisdiction = 'CH' | 'IT';

export const ANOMALY_CODES = [
  'missing_clock_out',
  'orphan_clock_out',
  'scheduled_without_record',
  'pending_leave_approval',
  'leave_overlap',
  'leave_overlaps_attendance',
  'daily_rest_violation',
  'daily_rest_reduced',
  'weekly_limit_exceeded',
  'weekly_48h_average_exceeded',
  'break_missing',
  'statutory_overtime_cap_exceeded',
  'overtime_annual_limit_exceeded',
  'overtime_monthly_limit_exceeded',
  'overtime_without_rule',
  'overtime_rule_without_wage_type',
  'no_time_account',
] as const;

export type AnomalyCode = (typeof ANOMALY_CODES)[number];

export interface OvertimeTier {
  rule_code: string;
  basis: 'daily' | 'weekly' | null;
  minutes: number;
  hours: string;
  premium_percent: string;
  wage_type_code: string | null;
}

/** Minutes plus the same figure as a decimal-hours string for every key (`worked_minutes` / `worked_hours`). */
export interface PayableHours {
  worked_minutes: number;
  worked_hours: string;
  ordinary_minutes: number;
  ordinary_hours: string;
  overtime_minutes: number;
  overtime_hours: string;
  night_minutes: number;
  night_hours: string;
  sunday_holiday_minutes: number;
  sunday_holiday_hours: string;
  paid_leave_minutes: number;
  paid_leave_hours: string;
  unpaid_leave_minutes: number;
  unpaid_leave_hours: string;
  sick_minutes: number;
  sick_hours: string;
  accident_minutes: number;
  accident_hours: string;
  credited_minutes: number;
  credited_hours: string;
  payable_minutes: number;
  payable_hours: string;
  target_minutes: number;
  target_hours: string;
  fte_target_minutes: number;
  fte_target_hours: string;
  balance_minutes: number;
  balance_hours: string;
  overtime_tiers: OvertimeTier[];
}

export interface ReconciliationSummary {
  employees: number;
  blocking_anomalies: number;
  warning_anomalies: number;
  can_lock: boolean;
  locked: boolean;
}

export interface ReconciliationEmployee {
  employee_id: string;
  user_id: string | null;
  employee_number: string;
  full_name: string;
  jurisdiction: Jurisdiction;
  fte_ratio: string;
  recording_mode: 'Detailed' | 'Simplified' | 'Waived' | 'none';
  anomalies: { blocking: number; warning: number };
  breakdown: PayableHours;
}

export interface Anomaly {
  code: AnomalyCode;
  severity: AnomalySeverity;
  employee_id: string;
  employee_name: string;
  date: string | null;
  details: Record<string, unknown>;
}

export interface Reconciliation {
  year: number;
  month: number;
  from: string;
  to: string;
  closing_status: ClosingStatus;
  closing_id: string | null;
  summary: ReconciliationSummary;
  totals: PayableHours;
  employees: ReconciliationEmployee[];
  anomalies: Anomaly[];
}

export interface AnomalyPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface ReconciliationMeta {
  anomalies: AnomalyPageMeta;
}

export interface AnomalyFilters {
  severity: AnomalySeverity | null;
  code: AnomalyCode | null;
  employeeId: string | null;
  page: number;
  perPage: number;
}

export interface LockPayload {
  acknowledge_blocking_anomalies?: boolean;
  override_reason?: string;
  transfer_to_payroll?: boolean;
}

export interface LockResult {
  id: string;
  year: number;
  month: number;
  status: string;
  time_period_closing_id: string;
  locked_at: string;
  locked_by: string;
  blocking_anomalies: number;
  warning_anomalies: number;
  overridden: boolean;
  override_reason: string | null;
  totals: PayableHours;
  employees: number;
}

export type ExportFormat = 'lul_csv' | 'lul_json' | 'lul_xml' | 'swissdec_elm';
export type ExportJurisdiction = Jurisdiction | 'all';

export interface ExportRequest {
  format: ExportFormat;
  jurisdiction: ExportJurisdiction | null;
}

/** A downloaded export: the file, the name the API proposed and whether it declares itself certified (Swissdec never is). */
export interface ExportFile {
  blob: Blob;
  filename: string;
  certified: boolean;
}

/** The problem details (RFC 7807) or Laravel validation body of a failed call, reduced to what the screen shows. */
export interface ProblemInfo {
  status: number;
  detail: string | null;
}

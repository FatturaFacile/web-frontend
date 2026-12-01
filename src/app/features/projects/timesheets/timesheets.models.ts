/** Wire models of the project timesheet, timer, approval and expense report endpoints of the projects API (Mod 080). */

export interface Envelope<T, M = never> {
  data: T;
  meta?: M;
}

export interface PageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export type PeriodStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Locked';
export type EntryApprovalStatus = 'Pending' | 'Approved' | 'Rejected';
export type BillingStatus = 'Unbilled' | 'ReadyToBill' | 'Billed' | 'WrittenOff';
export type ReconciliationStatus = 'Matched' | 'UnderLogged' | 'OverLogged' | 'MissingAttendance';

export interface WbsOption {
  id: string;
  code: string;
  name: string;
}

export interface TicketOption {
  id: string;
  number: string;
  title: string;
}

export interface ProjectOption {
  id: string;
  project_number: string;
  name: string;
  client_name: string | null;
  is_billable_default: boolean;
  wbs_nodes: WbsOption[];
  tickets: TicketOption[];
}

export interface ActivityTypeOption {
  code: string;
  label_key: string;
}

export interface ExpenseCategoryOption {
  code: ExpenseCategory;
  label_key: string;
  is_mileage: boolean;
}

export interface TimesheetOptions {
  projects: ProjectOption[];
  activity_types: ActivityTypeOption[];
  currencies: ExpenseCurrency[];
  expense_categories: ExpenseCategoryOption[];
  default_mileage_rate: string;
}

export interface TimesheetPeriod {
  id: string | null;
  week_iso: string;
  start_date: string;
  end_date: string;
  status: PeriodStatus;
  total_logged_hours: string;
  billable_hours: string;
  non_billable_hours: string;
  rejection_reason: string | null;
  line_manager_approved_by: string | null;
  line_manager_approved_at: string | null;
  is_editable: boolean;
}

export interface MatrixDay {
  date: string;
  weekday: number;
  is_holiday?: boolean;
}

export interface MatrixCell {
  entry_id: string | null;
  hours: string;
  description: string | null;
  approval_status: EntryApprovalStatus;
  billing_status: BillingStatus;
  internal_cost_rate: string | null;
  external_billing_rate: string | null;
  is_editable: boolean;
}

export interface MatrixRow {
  key: string;
  project_id: string;
  project_name: string;
  project_number: string;
  wbs_node_id: string | null;
  wbs_name: string | null;
  ticket_id: string | null;
  ticket_label: string | null;
  activity_type_code: string;
  is_billable: boolean;
  total_hours: string;
  cells: Record<string, MatrixCell>;
}

export interface AttendanceDay {
  attendance_hours: string;
  logged_hours: string;
  delta: string;
  status: ReconciliationStatus;
}

export interface MatrixAttendance {
  has_discrepancy: boolean;
  total: AttendanceDay;
  daily: Record<string, AttendanceDay>;
}

export interface MatrixTotals {
  daily: Record<string, string>;
  total: string;
  billable: string;
  non_billable: string;
  utilization_pct: string;
}

export interface WeeklyMatrix {
  period: TimesheetPeriod;
  days: MatrixDay[];
  rows: MatrixRow[];
  totals: MatrixTotals;
  attendance: MatrixAttendance;
}

export interface MatrixSaveCell {
  hours: number;
  description?: string | null;
}

export interface MatrixSaveRow {
  project_id: string;
  wbs_node_id: string | null;
  ticket_id: string | null;
  activity_type_code: string;
  is_billable: boolean;
  cells: Record<string, MatrixSaveCell>;
}

export interface MatrixSavePayload {
  week_iso: string;
  rows: MatrixSaveRow[];
}

export interface SubmitPayload {
  week_iso: string;
  acknowledge_discrepancy?: boolean;
  discrepancy_note?: string | null;
}

export interface ActiveTimer {
  id: string;
  project_id: string;
  project_name: string;
  project_number: string;
  wbs_node_id: string | null;
  wbs_name: string | null;
  ticket_id: string | null;
  activity_type_code: string;
  is_billable: boolean;
  description: string | null;
  started_at: string;
  accumulated_seconds: number;
  is_paused: boolean;
  elapsed_seconds: number;
  server_time: string;
  stopped_entry?: unknown | null;
}

export interface StartTimerPayload {
  project_id: string;
  wbs_node_id?: string | null;
  ticket_id?: string | null;
  activity_type_code: string;
  is_billable: boolean;
  description?: string | null;
}

export interface TimerStopResult {
  entry: unknown;
  timer: null;
}

export interface ReconciliationDay {
  date: string;
  attendance_hours: string;
  logged_hours: string;
  delta: string;
  status: ReconciliationStatus;
}

export interface ReconciliationWeek {
  week_iso: string;
  attendance_hours: string;
  logged_hours: string;
  delta: string;
  status: ReconciliationStatus;
  flags: string[];
}

export interface Reconciliation {
  employee_id: string;
  from: string;
  to: string;
  regime: 'CH' | 'IT';
  days: ReconciliationDay[];
  weeks: ReconciliationWeek[];
}

export interface PmInboxEntry {
  entry_id: string;
  project_id: string;
  project_name: string;
  wbs_name: string | null;
  employee_id: string;
  employee_name: string;
  work_date: string;
  hours: string;
  is_billable: boolean;
  description: string | null;
  revenue: string;
  cost: string;
  margin: string;
}

export interface PmInbox {
  entries: PmInboxEntry[];
  summary: { revenue: string; cost: string; margin: string };
}

export interface LineManagerPeriod {
  id: string;
  employee_id: string;
  employee_name: string;
  week_iso: string;
  total_logged_hours: string;
  billable_hours: string;
  non_billable_hours: string;
  status: PeriodStatus;
  attendance_status: ReconciliationStatus | null;
  attendance_delta: string | null;
}

export interface ApprovalInbox {
  pm: PmInbox;
  line_manager: { periods: LineManagerPeriod[]; expense_reports: ExpenseReport[] };
}

export type InboxScope = 'pm' | 'line_manager' | 'all';

export interface ApprovedCount {
  approved: number;
}

/* Expense reports. */

export type ExpenseCurrency = 'CHF' | 'EUR';
export type ExpenseStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Paid';
export type ExpenseCategory = 'TRAVEL' | 'MEALS' | 'LODGING' | 'MILEAGE' | 'MATERIALS' | 'OTHER';

export interface ExpenseItem {
  id: string;
  expense_date: string;
  project_id: string;
  wbs_node_id: string | null;
  category_code: ExpenseCategory;
  description: string;
  amount: string;
  currency: ExpenseCurrency;
  exchange_rate: string;
  vat_rate: string;
  vat_amount: string;
  is_billable: boolean;
  is_reimbursable: boolean;
  mileage_km: string | null;
  mileage_rate: string | null;
  receipt_path: string | null;
  receipt_url: string | null;
  billing_status: BillingStatus;
}

export interface ExpenseReport {
  id: string;
  employee_id: string;
  employee_name: string;
  title: string;
  period_start: string;
  period_end: string;
  currency: ExpenseCurrency;
  total_amount: string;
  billable_amount: string;
  reimbursable_amount: string;
  status: ExpenseStatus;
  rejection_reason: string | null;
  items: ExpenseItem[];
}

export interface ExpenseItemPayload {
  id?: string;
  expense_date: string;
  project_id: string;
  wbs_node_id: string | null;
  category_code: ExpenseCategory;
  description: string;
  amount?: number | null;
  currency?: ExpenseCurrency;
  exchange_rate?: number | null;
  vat_rate?: number | null;
  is_billable: boolean;
  is_reimbursable: boolean;
  mileage_km?: number | null;
  mileage_rate?: number | null;
}

export interface ExpenseReportPayload {
  title: string;
  period_start: string;
  period_end: string;
  currency: ExpenseCurrency;
  items: ExpenseItemPayload[];
}

export interface ExpenseReportFilters {
  status?: ExpenseStatus | null;
  mine?: boolean;
  page?: number;
}

/**
 * Wire types of `GET /api/v1/hr/hcm-dashboard` (HCM dashboard). They follow
 * `docs/hcm-reconciliation-and-dashboard-contract.md` of web-api; the OpenAPI client has no generated types for this endpoint yet.
 */

export interface Envelope<T, M = undefined> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export type ClosingStatus = 'open' | 'closed' | 'reopened';

export interface EmploymentTypeCount {
  employment_type: string;
  headcount: number;
}

export interface DepartmentCount {
  department_id: string | null;
  department_name: string;
  headcount: number;
}

export interface Headcount {
  total: number;
  active: number;
  probation: number;
  on_leave: number;
  suspended: number;
  terminated_last_12m: number;
  by_employment_type: EmploymentTypeCount[];
  by_department: DepartmentCount[];
}

export interface ExpiringList<T> {
  count: number;
  items: T[];
}

export interface ExpiringContract {
  contract_id: string;
  employee_id: string;
  full_name: string;
  contract_number: string;
  contract_type: string;
  end_date: string;
  days_remaining: number;
}

export interface ExpiringProbation {
  employee_id: string;
  employee_number: string;
  full_name: string;
  department_id: string | null;
  probation_end_date: string;
  days_remaining: number;
}

export type WorkPermitStatus = 'expired' | 'expiring' | 'validity_missing';

export interface ExpiringWorkPermit {
  employee_id: string;
  employee_name: string;
  permit_type: string;
  valid_until: string | null;
  days_left: number | null;
  status: WorkPermitStatus;
}

export type SafetySubjectType = 'certificate' | 'ppe' | 'medical_visit' | 'appointment';

/** Safety certificate, PPE replacement or medical visit coming due (the three lists share the shape). */
export interface ExpiringSafetyItem {
  subject_type: SafetySubjectType;
  subject_id: string;
  employee_id: string;
  employee_name: string | null;
  label: string;
  due_date: string;
  days_left: number;
}

export interface Expiring {
  contracts: ExpiringList<ExpiringContract>;
  probations: ExpiringList<ExpiringProbation>;
  work_permits: ExpiringList<ExpiringWorkPermit>;
  safety_certificates: ExpiringList<ExpiringSafetyItem>;
  ppe_replacements: ExpiringList<ExpiringSafetyItem>;
  medical_visits: ExpiringList<ExpiringSafetyItem>;
}

export type LeaveSource = 'leave_management' | 'human_resources';

export interface PendingLeaveItem {
  request_id: string;
  source: LeaveSource;
  employee_id: string;
  employee_name: string | null;
  leave_type: string | null;
  start_date: string;
  end_date: string;
  requested_days: string;
  submitted_at: string | null;
  days_waiting: number;
}

export interface PendingLeaveApprovals {
  count: number;
  oldest_days: number | null;
  items: PendingLeaveItem[];
}

export interface PayrollReadiness {
  year: number;
  month: number;
  closing_status: ClosingStatus;
  blocking_anomalies: number;
  warning_anomalies: number;
  ready: boolean;
}

export interface HcmDashboard {
  as_of: string;
  window_days: number;
  headcount: Headcount;
  expiring: Expiring;
  pending_leave_approvals: PendingLeaveApprovals;
  payroll_readiness: PayrollReadiness;
}

export interface HcmDashboardQuery {
  days?: number;
  year?: number;
  month?: number;
}

/** The six expiring lists, in the order the page shows them. */
export type ExpiringSection = keyof Expiring;

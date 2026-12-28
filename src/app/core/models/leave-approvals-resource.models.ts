/** DTOs of the `LEAVE_APPROVALS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface LmApprovalStep {
  id?: string;
  leave_request_id?: string;
  step_order?: number;
  label?: string | null;
  approver_kind?: string;
  approver_role?: string | null;
  approver_user_id?: string | null;
  decision?: string;
  decided_by_user_id?: string | null;
  on_behalf_of_user_id?: string | null;
  comment?: string | null;
  decided_at?: string | null;
}

export interface LmRequest {
  id?: string;
  request_number?: string;
  employee_id?: string;
  employee_name?: string | null;
  employee_number?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  policy_id?: string | null;
  ledger_id?: string | null;
  country?: string;
  leave_type?: string;
  start_date?: string;
  end_date?: string;
  half_day_or_hourly_duration?: string | null;
  duration_unit?: string;
  requested_days?: number;
  requested_hours?: number;
  status?: string;
  inps_medical_certificate_protocol_number?: string | null;
  suva_claim_number?: string | null;
  inail_claim_number?: string | null;
  medical_certificate_doc_id?: string | null;
  certificate_issue_date?: string | null;
  is_accident_occupational?: boolean | null;
  is_fault_absence?: boolean;
  is_pregnancy_related?: boolean;
  ijm_ktg_waiting_days?: number | null;
  ipg_eo_allowance_code?: string | null;
  legge_104_beneficiary_ref?: string | null;
  indemnity_breakdown?: LmIndemnity | null;
  staffing_check_result?: LmStaffingCheck | null;
  workflow_instance_id?: string | null;
  is_locked?: boolean;
  approved_at?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
  approval_steps?: LmApprovalStep[];
}

export interface LmIndemnity {
  country?: string;
  regime?: string;
  total_calendar_days?: number;
  employer_waiting_days?: number;
  employer_indemnity_percent?: number;
  tier1_insurer_days?: number;
  tier1_insurer_percent?: number;
  tier2_insurer_days?: number;
  tier2_insurer_percent?: number;
  notes?: string;
}

export interface LmStaffingCheck {
  breached?: boolean;
  department_id?: string | null;
  department_name?: string | null;
  total_active_employees?: number;
  min_present_count?: number;
  min_present_percent?: number;
  effective_min_required?: number;
  enforce_hard_block?: boolean;
  critical_days?: LmCriticalDay[];
}

export interface LmCriticalDay {
  date?: string;
  present_count?: number;
  absent_count?: number;
  required_min?: number;
}

export interface CreateRequestDecisionRequest {
  decision: 'approve' | 'reject';
  comment?: string;
}

export interface LmChain {
  id?: string;
  name?: string;
  leave_type?: string;
  country?: string | null;
  is_active?: boolean;
  steps?: LmChainStep[];
}

export interface LmChainStep {
  step_order?: number;
  label?: string | null;
  approver_kind?: string;
  approver_role?: string | null;
  approver_user_id?: string | null;
}

export interface CreateApprovalChainRequest {
  name: string;
  leave_type:
    | 'AnnualVacation_Ferie_Ferien'
    | 'IT_PermessiROL'
    | 'IT_ExFestivita'
    | 'SickLeave_Malattia'
    | 'Accident_Infortunio_SUVA_INAIL'
    | 'MaternityPaternity_Congedo'
    | 'IT_Legge104_Permessi'
    | 'CH_MilitaryCivilService_EO_APG'
    | 'PaidSpecialLeave_MarriageBereavement'
    | 'UnpaidLeave';
  country?: 'CH' | 'IT';
  steps: {
    label?: string;
    approver_kind: 'line_manager' | 'role' | 'user';
    approver_role?: 'owner' | 'admin' | 'hr' | 'payroll' | 'department_manager';
    approver_user_id?: string;
  }[];
  is_active?: boolean;
}

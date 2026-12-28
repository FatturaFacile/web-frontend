import { ResourcePageQuery } from './resource.model';

/** DTOs of the `HCM_DOSSIER_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface HcmEmployeesQuery extends ResourcePageQuery {
  search?: string;
}

export interface EmployeeDossier {
  id?: string;
  tenant_id?: string | null;
  legal_entity_id?: string | null;
  employee_code?: string;
  first_name?: string;
  last_name?: string;
  work_email?: string;
  status?: string;
  department_id?: string | null;
  tax_residency_country?: string | null;
  domicile_address?: string | null;
  domicile_postal_code?: string | null;
  domicile_city?: string | null;
  domicile_municipality_code?: string | null;
  is_within_20km_border_zone?: boolean;
  marital_status?: string | null;
  dependent_children_count?: number;
  swiss_ahv_number?: string | null;
  italian_codice_fiscale?: string | null;
  iban?: string | null;
  bic_swift?: string | null;
  bank_name?: string | null;
  medical_fitness_notes?: string | null;
  disciplinary_notes?: string | null;
  access_level?: string;
  active_contract?: DossierContract | null;
  permit_profile?: DossierPermit | null;
}

export interface DossierContract {
  id?: string;
  contract_number?: string;
  contract_type?: string;
  fte_percentage?: number;
  weekly_hours?: number;
  work_location?: string | null;
  currency?: string;
  base_annual_salary?: number | null;
  monthly_gross_salary?: number | null;
  hourly_rate?: number | null;
  ch_quellensteuer_tariff_code?: string | null;
  it_ccnl_name?: string | null;
  it_ccnl_level?: string | null;
}

export interface DossierPermit {
  id?: string;
  permit_type?: string;
  issuing_canton?: string | null;
  permit_expiry_date?: string | null;
  cross_border_regime?: string;
  weekly_return_confirmed?: boolean;
  telework_percentage_ytd?: number;
  telework_alert_level?: string;
}

export interface CreateHcmEmployeeRequest {
  first_name: string;
  last_name: string;
  work_email: string;
  employee_number?: string;
  nationality?: string;
  hire_date?: string;
  tax_residency_country?: string;
  domicile_address?: string;
  domicile_postal_code?: string;
  domicile_city?: string;
  domicile_municipality_code?: string;
  is_within_20km_border_zone?: boolean;
  marital_status?: string;
  dependent_children_count?: number;
  swiss_ahv_number?: string;
  italian_codice_fiscale?: string;
  iban?: string;
  bic_swift?: string;
  bank_name?: string;
  reason?: string;
}

export interface UpdateHcmEmployeeRequest {
  first_name?: string;
  last_name?: string;
  work_email?: string;
  employee_number?: string;
  nationality?: string;
  hire_date?: string;
  tax_residency_country?: string;
  domicile_address?: string;
  domicile_postal_code?: string;
  domicile_city?: string;
  domicile_municipality_code?: string;
  is_within_20km_border_zone?: boolean;
  marital_status?: string;
  dependent_children_count?: number;
  swiss_ahv_number?: string;
  italian_codice_fiscale?: string;
  iban?: string;
  bic_swift?: string;
  bank_name?: string;
  reason?: string;
}

export interface DossierHistory {
  id?: string;
  contract_id?: string | null;
  change_type?: string;
  effective_date?: string;
  recorded_at?: string;
  recorded_by_user_id?: string | null;
  reason?: string | null;
  previous_snapshot?: unknown | null;
  new_snapshot?: unknown | null;
}

export interface DocumentDelivery {
  id?: string;
  employee_id?: string;
  batch_id?: string | null;
  document_type?: string;
  period_year?: number;
  period_month?: number | null;
  file_hash_sha256?: string;
  file_size_bytes?: number;
  matched_identifier_type?: string;
  published_at?: string | null;
  viewed_at?: string | null;
  downloaded_at?: string | null;
}

export interface PermitProfile {
  id?: string;
  employee_id?: string;
  permit_type?: string;
  permit_number?: string | null;
  issuing_canton?: string | null;
  issue_date?: string | null;
  permit_expiry_date?: string | null;
  renewal_submitted_at?: string | null;
  cross_border_regime?: string;
  first_cross_border_employment_date?: string | null;
  weekly_return_confirmed?: boolean;
  weekly_return_last_verified_at?: string | null;
  remote_work_days_cap_percent?: number;
  annual_working_days_baseline?: number;
  remote_work_days_used_ytd?: number;
  telework_percentage_ytd?: number;
  telework_alert_level?: string;
}

export interface UpdateHcmEmployeePermitProfileRequest {
  permit_type:
    'Permit_G_CrossBorder' | 'Permit_L_ShortTerm' | 'Permit_B_Residence' | 'Permit_C_Settlement';
  permit_number?: string;
  issuing_canton?: string;
  issue_date?: string;
  permit_expiry_date?: string;
  renewal_submitted_at?: string;
  cross_border_regime?:
    'NotApplicable' | 'OldFrontaliere_Pre17July2023' | 'NewFrontaliere_Post17July2023';
  first_cross_border_employment_date?: string;
  weekly_return_confirmed?: boolean;
  remote_work_days_cap_percent?: number | string;
  annual_working_days_baseline?: number;
}

export interface RemoteWorkSummary {
  days_used_ytd?: number;
  annual_baseline?: number;
  cap_percent?: number;
  percentage_ytd?: number;
  alert_level?: string;
  logs?: RemoteWorkLog[];
}

export interface RemoteWorkLog {
  id?: string;
  employee_id?: string;
  work_date?: string;
  day_fraction?: number;
  source?: string;
  notes?: string | null;
}

export interface CreateHcmEmployeeRemoteWorkLogRequest {
  work_date: string;
  day_fraction?: number | string;
  notes?: string;
}

export interface CreateHcmEmployeeAmendmentRequest {
  effective_date: string;
  change_type?: string;
  reason?: string;
  contract_number?: string;
  contract_type?: 'permanent' | 'fixed_term' | 'apprenticeship' | 'contractor' | 'internship';
  fte_percentage?: number | string;
  weekly_hours?: number | string;
  base_annual_salary?: number | string;
  monthly_gross_salary?: number | string;
  hourly_rate?: number | string;
  currency?: 'CHF' | 'EUR';
  instalments_count?: number;
  work_location?: string;
  ch_quellensteuer_tariff_code?: string;
  ch_bvg_lpp_plan?: string;
  ch_uvg_laa_category?: string;
  ch_ktg_ijm_rate?: number | string;
  it_ccnl_name?: string;
  it_ccnl_level?: string;
  it_tfr_destination?: string;
  it_inps_matricola?: string;
  it_inail_pat_code?: string;
  it_irpef_municipal_surcharge_rate?: number | string;
}

export interface EmploymentContract {
  id?: string;
  employee_id?: string;
  contract_number?: string;
  contract_type?: string;
  job_title?: string;
  job_grade_id?: string | null;
  collective_agreement?: string | null;
  level_code?: string | null;
  start_date?: string;
  end_date?: string | null;
  probation_end_date?: string | null;
  weekly_hours?: number;
  fte_percentage?: number;
  base_annual_salary?: number;
  hourly_rate?: number;
  loaded_hourly_cost?: number;
  currency?: string;
  status?: string;
  is_active?: boolean;
  superseded_by_contract_id?: string | null;
  terms?: unknown | null;
  notes?: string | null;
  notice_period_value?: number | null;
  notice_period_unit?: string | null;
  notice_period_employer_value?: number | null;
  notice_period_employer_unit?: string | null;
  notice_period_employee_value?: number | null;
  notice_period_employee_unit?: string | null;
  notice_period_basis?: string | null;
  notice_end_date?: string | null;
  installments_per_year?: number;
  monthly_gross_salary?: number | null;
  work_location?: string | null;
  ch_withholding_tax_applicable?: boolean;
  ch_quellensteuer_tariff_code?: string | null;
  ch_bvg_lpp_plan?: string | null;
  ch_uvg_laa_category?: string | null;
  ch_ktg_ijm_rate?: number | null;
  it_tfr_destination?: string | null;
  it_inps_matricola?: string | null;
  it_inail_pat_code?: string | null;
  it_irpef_municipal_surcharge_rate?: number | null;
  salary_components?: SalaryComponent[];
}

export interface SalaryComponent {
  id?: string;
  contract_id?: string;
  wage_type_code?: string;
  description?: string;
  amount?: number;
  frequency?: string;
  valid_from?: string;
  valid_to?: string | null;
}

export interface DeliveryProof {
  delivery: DocumentDelivery;
  access_logs: DocumentAccessLog[];
}

export interface DocumentAccessLog {
  id?: string;
  actor_user_id?: string | null;
  action?: string;
  ip_address?: string | null;
  user_agent?: string | null;
  occurred_at?: string;
}

export interface TenantMember {
  id?: string;
  name?: string;
  email?: string;
  is_active?: boolean;
  locked?: boolean;
  locked_until?: string | null;
  failed_attempts?: number;
  role?: string;
  suspended?: boolean;
  permissions?: string[];
  modules?: Record<string, string>;
  custom_role_id?: string | null;
  team_ids?: string[];
  created_at?: string | null;
}

export interface HrTimeBankBalanceQuery {
  employee_id?: string;
}

export interface TimeBankBalance {
  employee_id?: string;
  balance_minutes?: number;
  ledger_minutes?: number;
  expired_minutes?: number;
  expiring?: TimeBankExpiring[];
  cap_minutes?: number | null;
  expiry_months?: number | null;
}

export interface TimeBankExpiring {
  minutes: number;
  expires_on: string;
}

export interface UpdateHrTimeBankSettingRequest {
  cap_minutes: number;
  expiry_months: number;
}

export interface RecordHrTimeBankOpeningBalanceRequest {
  employee_id: string;
  minutes: number;
  as_of: string;
  reason: string;
}

export interface TimeBankEntry {
  id?: string;
  employee_id?: string;
  entry_type?: string;
  minutes?: number;
  hours?: number;
  effective_date?: string;
  expires_on?: string | null;
  source_key?: string | null;
  capped_minutes?: number;
  reason?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
  created_at?: string | null;
}

export interface RecordHrTimeBankTimeOffRequest {
  employee_id: string;
  date: string;
  minutes: number;
  reason?: string;
}

export interface PayslipBatch {
  id?: string;
  tenant_id?: string | null;
  legal_entity_id?: string | null;
  uploaded_by_user_id?: string | null;
  original_filename?: string;
  document_type?: string;
  period_year?: number;
  period_month?: number | null;
  status?: string;
  total_pages?: number;
  matched_pages?: number;
  unmatched_pages?: number;
  unmatched_pages_report?: UnmatchedPage[];
  created_at?: string | null;
  deliveries?: DocumentDelivery[] | null;
}

export interface UnmatchedPage {
  page: number;
  snippet: string;
}

export interface SplitAndPublishHcmPayslipBatchesRequest {
  file: File;
  document_type?: 'Payslip_Cedolino' | 'IT_CertificazioneUnica_CU' | 'CH_Lohnausweis';
  period_year: number;
  period_month?: number;
}

export interface AssignUnmatchedHcmPayslipBatchRequest {
  page: number;
  employee_id: string;
}

export interface ProfileChangeRequest {
  id?: string;
  employee_id?: string;
  employee_name?: string | null;
  requested_by_user_id?: string | null;
  field_group?: string;
  proposed_payload?: unknown | null;
  status?: string;
  reviewed_by_user_id?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  created_at?: string | null;
}

export interface ReviewHcmChangeRequestRequest {
  status: 'approved' | 'rejected';
  rejection_reason?: string;
}

export interface BorderMunicipality {
  id?: string;
  istat_code?: string;
  municipality_name?: string;
  province_code?: string;
  canton_code?: string;
  is_within20_km?: boolean;
  agreement_list_version?: string;
}

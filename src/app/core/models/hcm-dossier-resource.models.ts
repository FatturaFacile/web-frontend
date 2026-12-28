import { ResourcePageQuery } from './resource.model';

/** DTOs of the `HCM_DOSSIER_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface EmployeesQuery extends ResourcePageQuery {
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

export interface CreateEmployeeRequest {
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

export interface UpdateEmployeeRequest {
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

export interface UpdateEmployeePermitProfileRequest {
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

export interface CreateEmployeeRemoteWorkLogRequest {
  work_date: string;
  day_fraction?: number | string;
  notes?: string;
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

export interface SplitAndPublishPayslipBatchesRequest {
  file: File;
  document_type?: 'Payslip_Cedolino' | 'IT_CertificazioneUnica_CU' | 'CH_Lohnausweis';
  period_year: number;
  period_month?: number;
}

export interface AssignUnmatchedPayslipBatchRequest {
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

export interface ReviewChangeRequestRequest {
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

export type HcmAccessLevel = 'hr_sensitive' | 'manager_team' | 'ess_self' | 'none';

export type SwissPermitType =
  | 'Citizen_CH'
  | 'Permit_C'
  | 'Permit_B'
  | 'Permit_G_CrossBorder'
  | 'Permit_L'
  | 'Meldeverfahren_90Days';

export type CrossBorderRegime =
  | 'NotApplicable'
  | 'OldFrontaliere_Pre17July2023'
  | 'NewFrontaliere_Post17July2023';

export type HcmDocumentType =
  | 'Payslip_Cedolino'
  | 'IT_CertificazioneUnica_CU'
  | 'CH_Lohnausweis'
  | 'EmploymentContract'
  | 'PermitScan';

export interface ActiveContractSummary {
  id: string;
  contract_number: string | null;
  contract_type: string;
  fte_percentage: number;
  weekly_hours: number;
  work_location: string | null;
  currency: string;
  base_annual_salary: number | string | null;
  monthly_gross_salary: number | string | null;
  hourly_rate: number | string | null;
  ch_quellensteuer_tariff_code: string | null;
  it_ccnl_name: string | null;
  it_ccnl_level: string | null;
}

export interface PermitProfileSummary {
  id: string;
  permit_type: SwissPermitType;
  issuing_canton: string | null;
  permit_expiry_date: string | null;
  cross_border_regime: CrossBorderRegime;
  weekly_return_confirmed: boolean;
  telework_percentage_ytd: number;
  telework_alert_level: 'ok' | 'warning' | 'critical';
}

export interface EmployeeDossier {
  id: string;
  tenant_id: string;
  legal_entity_id: string | null;
  employee_code: string;
  first_name: string;
  last_name: string;
  status: string;
  department_id: string | null;
  tax_residency_country: string | null;
  domicile_city: string | null;
  domicile_municipality_code: string | null;
  is_within_20km_border_zone: boolean;
  swiss_ahv_number: string | null;
  italian_codice_fiscale: string | null;
  iban: string | null;
  medical_fitness_notes: string | null;
  disciplinary_notes: string | null;
  access_level: HcmAccessLevel;
  active_contract: ActiveContractSummary | null;
  permit_profile: PermitProfileSummary | null;
}

export interface EmployeeDocumentDelivery {
  id: string;
  document_type: HcmDocumentType;
  period_year: number;
  period_month: number | null;
  matched_identifier_type: string;
  published_at: string | null;
  viewed_at: string | null;
  viewed_ip: string | null;
  downloaded_at: string | null;
  downloaded_ip: string | null;
}

export interface PayslipSplitBatch {
  id: string;
  original_filename: string;
  document_type: HcmDocumentType;
  period_year: number;
  period_month: number | null;
  total_pages: number;
  matched_pages: number;
  unmatched_pages: number;
  status: string;
  unmatched_pages_report: Array<{ page: number; snippet: string }> | null;
}

export interface ComplianceAlertsResponse {
  expiring_permits: unknown[];
  expiring_contracts: unknown[];
  telework_alerts: unknown[];
  pending_change_requests: number;
}

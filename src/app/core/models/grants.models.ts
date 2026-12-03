/** Grants, R&D tax credits, Transizione 5.0 (IT) and Innosuisse projects (CH): Mod 385. Every text of the screens comes from the dictionary (GRANTS.*). */

export type GrProjectType =
  | 'Transition50_IT'
  | 'Industria40_IT'
  | 'RdTaxCredit_IT'
  | 'Innosuisse_CH'
  | 'SefriHorizon_CH'
  | 'RegionalGrant_CUP';
export type GrProjectStatus = 'draft' | 'approved' | 'active' | 'completed' | 'closed';
export type GrContributionType = 'RD_IT' | 'Innosuisse_InKind_CH' | 'SefriHorizon_CH';
export type GrTimesheetStatus = 'draft' | 'submitted' | 'signed' | 'certified';
export type GrComplianceStatus =
  'compliant' | 'missing_cup' | 'missing_clause' | 'missing_both' | 'regularized';
export type GrQuotaStatus = 'locked' | 'available' | 'partially_used' | 'exhausted';
export type GrEnergyTier = 'none' | 'tier_1' | 'tier_2' | 'tier_3';
export type GrPvTier = 'none' | 'tier_130' | 'tier_140' | 'tier_150';
export type GrGseStatus = 'not_submitted' | 'submitted' | 'accepted' | 'rejected';
export type GrDossierStatus = 'draft' | 'ex_ante' | 'active' | 'closed';
export type GrLight = 'green' | 'amber' | 'red';
export type GrPillarKey = 'order' | 'invoices' | 'delivery' | 'appraisal' | 'f24_oic16';
export type GrSignatureRole = 'researcher' | 'pm';
export type GrRegularizationDocument = 'TD20' | 'supplier_integration' | 'credit_debit_note';

export interface GrPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface GrEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: GrPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`GRANTS.ERR.<code>`), `detail` is localised by the API. */
export interface GrProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

export interface GrCatalogRow {
  code: string;
  label_key: string;
  value: number | null;
  currency: string | null;
  jurisdiction: string | null;
  text: string | null;
}

export interface GrProjectTypeInfo {
  code: GrProjectType;
  requires_cup: boolean;
  swiss: boolean;
  f24_tax_code: string | null;
  installments: number;
}

export interface GrCatalogs {
  innosuisse_caps: GrCatalogRow[];
  f24_tax_codes: GrCatalogRow[];
  academic_partners: GrCatalogRow[];
  statutory_clauses: GrCatalogRow[];
  project_types: GrProjectTypeInfo[];
  enums: Record<string, string[]>;
}

export interface GrDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: GrCatalogs;
}

export interface GrProject {
  id: string;
  company_id: string | null;
  code: string;
  title: string;
  project_type: GrProjectType;
  cup_code: string | null;
  granting_authority: string;
  external_portal_ref: string | null;
  statutory_clause_template: string | null;
  start_date: string | null;
  end_date: string | null;
  currency: string;
  total_approved_budget: number;
  approved_grant_amount: number;
  cash_contribution_budget: number;
  in_kind_contribution_budget: number;
  double_dipping_strict_lock: boolean;
  status: GrProjectStatus;
}

export interface GrProjectPayload {
  code: string;
  title: string;
  project_type: GrProjectType;
  cup_code: string | null;
  granting_authority: string;
  external_portal_ref: string | null;
  statutory_clause_template: string | null;
  start_date: string | null;
  end_date: string | null;
  total_approved_budget: number | null;
  approved_grant_amount: number | null;
  cash_contribution_budget: number | null;
  in_kind_contribution_budget: number | null;
  double_dipping_strict_lock: boolean;
}

export interface GrProjectFilters {
  project_type?: GrProjectType | '';
  status?: GrProjectStatus | '';
  search?: string;
  page?: number;
  per_page?: number;
}

export interface GrPillarState {
  light: GrLight;
  reason: string;
}

export interface GrPillarsState {
  pillars: Record<GrPillarKey, GrPillarState>;
  overall: GrLight;
  evaluated_at: string;
}

export interface GrDossier {
  id: string;
  project_id: string;
  fixed_asset_id: string | null;
  iot_device_id: string | null;
  investment_amount: number;
  pv_investment_amount: number;
  energy_reduction_facility_pct: number | null;
  energy_reduction_process_pct: number | null;
  energy_savings_tep: number | null;
  energy_reduction_tier: GrEnergyTier;
  pv_module_enea_registry_tier: GrPvTier;
  pv_bonus_amount: number;
  calculated_tax_credit_rate: number;
  calculated_tax_credit_amount: number;
  gse_ex_ante_protocol: string | null;
  gse_ex_ante_date: string | null;
  gse_ex_ante_status: GrGseStatus;
  interconnection_date: string | null;
  interconnection_verified: boolean;
  gse_ex_post_protocol: string | null;
  gse_ex_post_date: string | null;
  gse_ex_post_status: GrGseStatus;
  auditor_certification_ref: string | null;
  auditor_certification_date: string | null;
  auditor_certified: boolean;
  compliance_pillars_state: GrPillarsState | null;
  status: GrDossierStatus;
  closed_at: string | null;
  project?: { id: string; code: string; title: string; cup_code: string | null };
}

export interface GrDossierPayload {
  fixed_asset_id: string | null;
  iot_device_id: string | null;
  investment_amount: number;
  pv_investment_amount: number | null;
  energy_reduction_facility_pct: number | null;
  energy_reduction_process_pct: number | null;
  energy_savings_tep: number | null;
  pv_module_enea_registry_tier: GrPvTier;
}

export interface GrBracket {
  upper_limit: number;
  amount: number;
  rate_pct: number;
  credit: number;
}

export interface GrQuotaPreview {
  installment_year: number;
  installment_number: number;
  amount: number;
}

export interface GrSimulation {
  tier: GrEnergyTier;
  pv_bonus_amount: number;
  eligible_basis: number;
  credit_amount: number;
  credit_rate_pct: number;
  brackets: GrBracket[];
  quotas: GrQuotaPreview[];
}

export interface GrGsePayload {
  protocol: string;
  date: string;
  status: GrGseStatus;
}

export interface GrInterconnectionPayload {
  date: string;
  verified: boolean;
  iot_device_id: string | null;
}

export interface GrAuditorPayload {
  reference: string;
  date: string;
  certified: boolean;
}

export interface GrMatchedField {
  field: string;
  value: string;
  matched: boolean;
}

export interface GrRegularizationDraft {
  steps: string[];
  draft: { cup: string | null; causale: string | null };
  generated_at: string;
}

export interface GrInvoiceCheck {
  id: string;
  project_id: string;
  dossier_id: string | null;
  purchase_order_id: string | null;
  inbound_invoice_id: string | null;
  invoice_number: string | null;
  supplier_name: string | null;
  expected_cup_code: string | null;
  expected_statutory_clause: string | null;
  cup_found: boolean;
  clause_found: boolean;
  xml_matched_fields: GrMatchedField[] | null;
  xml_snippet: string | null;
  compliance_status: GrComplianceStatus;
  regularization_document_type: GrRegularizationDocument | null;
  regularization_notes: string | null;
  regularization_draft: GrRegularizationDraft | null;
  resolved_at: string | null;
  created_at: string | null;
}

export interface GrScanPayload {
  project_id: string;
  xml: string;
  dossier_id?: string | null;
  purchase_order_id?: string | null;
  inbound_invoice_id?: string | null;
}

export interface GrInvoiceFilters {
  project_id?: string;
  compliance_status?: GrComplianceStatus | '';
  open_only?: boolean;
  page?: number;
  per_page?: number;
}

export interface GrCostBreakdown {
  gross_salary: number;
  social_contributions: number;
  tfr_accrual: number;
  extra_month_accruals: number;
  total_cost: number;
  worked_hours: number;
  hourly_cost: number;
}

export interface GrTimesheet {
  id: string;
  project_id: string;
  employee_id: string;
  period_year: number;
  period_month: number;
  contribution_type: GrContributionType;
  role_category: string | null;
  hours_logged: number;
  total_employee_worked_hours_month: number;
  actual_hourly_employer_cost: number;
  cost_breakdown: GrCostBreakdown | null;
  innosuisse_max_hourly_cap: number | null;
  applied_hourly_rate: number;
  total_eligible_cost: number;
  double_dipping_verified: boolean;
  researcher_signed_at: string | null;
  researcher_signature_hash: string | null;
  pm_signed_at: string | null;
  pm_signature_hash: string | null;
  status: GrTimesheetStatus;
}

export interface GrTimesheetPayload {
  project_id: string;
  employee_id: string;
  period_year: number;
  period_month: number;
  contribution_type: GrContributionType;
  role_category: string | null;
  hours_logged: number;
  worked_hours?: number | null;
  gross_salary?: number | null;
  social_contributions?: number | null;
}

export interface GrMatrixRow {
  id: string;
  employee_id: string;
  contribution_type: GrContributionType;
  role_category: string | null;
  hours_logged: number;
  hours_all_projects: number;
  worked_hours: number;
  remaining_hours: number;
  attendance_pct: number;
  actual_hourly_employer_cost: number;
  innosuisse_max_hourly_cap: number | null;
  applied_hourly_rate: number;
  cap_applied: boolean;
  total_eligible_cost: number;
  double_dipping_verified: boolean;
  status: GrTimesheetStatus;
  researcher_signed: boolean;
  pm_signed: boolean;
}

export interface GrDeferredIncome {
  id: string;
  dossier_id: string;
  fixed_asset_id: string;
  fiscal_year: number;
  asset_depreciation_rate_pct: number;
  asset_depreciation_amount: number;
  grant_revenue_recognized_amount: number;
  remaining_deferred_income_balance: number;
  is_posted: boolean;
}

export interface GrQuota {
  id: string;
  project_id: string;
  dossier_id: string | null;
  tax_code: string;
  installment_year: number;
  installment_number: number;
  total_installments: number;
  allocated_quota_amount: number;
  utilized_amount: number;
  available_balance: number;
  unlock_condition_met: boolean;
  status: GrQuotaStatus;
}

export interface GrSyncResult {
  dossier: GrDossier;
  deferred_income: GrDeferredIncome[];
  quotas: GrQuota[];
}

export interface GrMilestone {
  id: string;
  code: string;
  title: string;
  due_date: string | null;
  status: string;
  cash_budget: number;
  in_kind_budget: number;
  cash_paid: number;
}

export interface GrPartnerPayment {
  id: string;
  project_id: string;
  milestone_id: string | null;
  partner_code: string;
  invoice_ref: string | null;
  amount: number;
  paid_at: string | null;
}

export interface GrPartnerPaymentPayload {
  milestone_id: string | null;
  partner_code: string;
  invoice_ref: string | null;
  amount: number;
  paid_at: string | null;
}

export interface GrBalance {
  cash_budget: number;
  cash_paid: number;
  cash_balance: number;
  in_kind_budget: number;
  in_kind_booked: number;
  in_kind_balance: number;
}

export interface GrDashboardAsset {
  dossier_id: string;
  project_id: string;
  project_code: string;
  project_title: string;
  fixed_asset_id: string | null;
  investment_amount: number;
  tax_credit_amount: number;
  status: GrDossierStatus;
  pillars: Record<GrPillarKey, GrPillarState>;
  overall: GrLight;
}

export interface GrSwissProject extends GrBalance {
  project_id: string;
  code: string;
  title: string;
}

export interface GrDashboard {
  kpis: {
    subsidized_investments: number;
    accrued_tax_credits: number;
    available_f24_ceiling: number;
    locked_f24_ceiling: number;
    blocked_compliance_alerts: number;
    open_invoice_anomalies: number;
    unverified_timesheets: number;
    ch_in_kind_booked: number;
    ch_in_kind_budget: number;
    ch_cash_paid: number;
    ch_cash_budget: number;
  };
  assets: GrDashboardAsset[];
  swiss_projects: GrSwissProject[];
  projects_total: number;
}

export const GR_PILLARS: readonly GrPillarKey[] = [
  'order',
  'invoices',
  'delivery',
  'appraisal',
  'f24_oic16',
];
export const GR_PROJECT_TYPES: readonly GrProjectType[] = [
  'Transition50_IT',
  'Industria40_IT',
  'RdTaxCredit_IT',
  'Innosuisse_CH',
  'SefriHorizon_CH',
  'RegionalGrant_CUP',
];
export const GR_PV_TIERS: readonly GrPvTier[] = ['none', 'tier_130', 'tier_140', 'tier_150'];
export const GR_GSE_STATUSES: readonly GrGseStatus[] = [
  'not_submitted',
  'submitted',
  'accepted',
  'rejected',
];
export const GR_REGULARIZATION_DOCUMENTS: readonly GrRegularizationDocument[] = [
  'TD20',
  'supplier_integration',
  'credit_debit_note',
];

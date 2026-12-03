/**
 * Wire types of the intellectual property module (Mod 384: IP portfolio, annuities, inventor awards, licensing royalties and
 * Patent Box CH / IT), served under `/api/v1/ip`. Amounts and rates travel as numbers; dates as `YYYY-MM-DD`.
 */

export const IP_TYPES = [
  'PATENT',
  'UTILITY_MODEL',
  'INDUSTRIAL_DESIGN',
  'TRADEMARK',
  'DOMAIN_NAME',
  'TRADE_SECRET_KNOWHOW',
  'COPYRIGHT_SOFTWARE',
] as const;
export type IpType = (typeof IP_TYPES)[number];

export const IP_STATUSES = [
  'DRAFT',
  'FILED',
  'PUBLISHED',
  'GRANTED_REGISTERED',
  'OPPOSED',
  'LAPSED_EXPIRED',
  'ABANDONED',
] as const;
export type IpStatus = (typeof IP_STATUSES)[number];

export const IP_OFFICES = [
  'IPI_CH',
  'UIBM_IT',
  'EPO',
  'EUIPO',
  'WIPO_PCT',
  'WIPO_MADRID',
  'USPTO',
  'CNIPA',
  'OTHER',
] as const;
export type IpOffice = (typeof IP_OFFICES)[number];

export const IP_OPPOSITION_STATUSES = [
  'NONE',
  'PENDING_ACTIVE',
  'PENDING_DEFENSIVE',
  'RESOLVED',
] as const;
export type IpOppositionStatus = (typeof IP_OPPOSITION_STATUSES)[number];

export const IP_MARK_TYPES = ['WORD', 'FIGURATIVE', 'COMBINED', '3D', 'SOUND'] as const;
export type IpMarkType = (typeof IP_MARK_TYPES)[number];

export const IP_FEE_TYPES = [
  'PATENT_ANNUITY',
  'TRADEMARK_RENEWAL',
  'DESIGN_RENEWAL',
  'PRIORITY_EXTENSION',
  'PCT_NATIONAL_ENTRY',
  'EPO_VALIDATION',
] as const;
export type IpFeeType = (typeof IP_FEE_TYPES)[number];

export const IP_ANNUITY_STATUSES = [
  'UPCOMING',
  'DUE_SOON',
  'IN_GRACE_PERIOD',
  'PAID',
  'WAIVED_ABANDONED',
  'LAPSED',
] as const;
export type IpAnnuityStatus = (typeof IP_ANNUITY_STATUSES)[number];

export const IP_CURRENCIES = ['CHF', 'EUR', 'USD'] as const;
export type IpCurrency = (typeof IP_CURRENCIES)[number];

export const IP_AWARD_REGIMES = ['IT_ART_64_CPI', 'CH_ART_332_CO', 'CONTRACTUAL'] as const;
export type IpAwardRegime = (typeof IP_AWARD_REGIMES)[number];

export const IP_INVENTION_CATEGORIES = [
  'SERVICE_INVENTION',
  'COMPANY_INVENTION',
  'OCCASIONAL_INVENTION',
] as const;
export type IpInventionCategory = (typeof IP_INVENTION_CATEGORIES)[number];

export const IP_AWARD_STATUSES = ['CALCULATED', 'APPROVED', 'PAID'] as const;
export type IpAwardStatus = (typeof IP_AWARD_STATUSES)[number];

export const IP_DIRECTIONS = ['LICENSING_IN', 'LICENSING_OUT'] as const;
export type IpDirection = (typeof IP_DIRECTIONS)[number];

export const IP_EXCLUSIVITIES = ['EXCLUSIVE', 'NON_EXCLUSIVE', 'SOLE'] as const;
export type IpExclusivity = (typeof IP_EXCLUSIVITIES)[number];

export const IP_ROYALTY_BASES = [
  'NET_SALES_PERCENTAGE',
  'TIERED_VOLUME_REVENUE',
  'FIXED_PER_UNIT',
] as const;
export type IpRoyaltyBasis = (typeof IP_ROYALTY_BASES)[number];

export const IP_TIER_MODES = ['PROGRESSIVE', 'WHOLE_VOLUME'] as const;
export type IpTierMode = (typeof IP_TIER_MODES)[number];

export const IP_BILLING_FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL'] as const;
export type IpBillingFrequency = (typeof IP_BILLING_FREQUENCIES)[number];

export const IP_GUARANTEE_PERIODS = ['QUARTERLY', 'ANNUAL'] as const;
export type IpGuaranteePeriod = (typeof IP_GUARANTEE_PERIODS)[number];

export const IP_WITHHOLDING_REGIMES = [
  'NONE',
  'CDI_CH_IT_5_PERCENT',
  'EU_INTEREST_ROYALTIES_DIRECTIVE',
  'CUSTOM',
] as const;
export type IpWithholdingRegime = (typeof IP_WITHHOLDING_REGIMES)[number];

export const IP_AGREEMENT_STATUSES = [
  'DRAFT',
  'ACTIVE',
  'SUSPENDED',
  'EXPIRED',
  'TERMINATED',
] as const;
export type IpAgreementStatus = (typeof IP_AGREEMENT_STATUSES)[number];

export const IP_STATEMENT_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'INVOICED',
  'SETTLED',
  'DISPUTED',
] as const;
export type IpStatementStatus = (typeof IP_STATEMENT_STATUSES)[number];

export const IP_TAX_REGIMES = [
  'CH_LAID_ART_24A_CANTONAL',
  'IT_DL_146_2021_SUPER_DEDUCTION_110',
] as const;
export type IpTaxRegime = (typeof IP_TAX_REGIMES)[number];

export const IP_DOSSIER_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'READY_FOR_TIMESTAMP',
  'TIMESTAMPED_ARCHIVED',
] as const;
export type IpDossierStatus = (typeof IP_DOSSIER_STATUSES)[number];

/** Status of a country on the coverage map. */
export const IP_COVERAGE_STATES = ['GRANTED', 'PENDING', 'EXPIRING', 'NONE'] as const;
export type IpCoverageState = (typeof IP_COVERAGE_STATES)[number];

export const IP_TIMELINE_TYPES = [
  'PRIORITY_DATE',
  'FILING',
  'PRIORITY_DEADLINE',
  'PCT_NATIONAL_PHASE',
  'PUBLICATION',
  'GRANT',
  'OPPOSITION_DEADLINE',
  'EXPIRATION',
] as const;
export type IpTimelineType = (typeof IP_TIMELINE_TYPES)[number];

export const IP_RECAPTURE_STATUSES = ['ACCUMULATING', 'UNLOCKED', 'EXPIRED'] as const;
export type IpRecaptureStatus = (typeof IP_RECAPTURE_STATUSES)[number];

/** Nice classification classes 1 to 45 (goods 1-34, services 35-45). */
export const IP_NICE_CLASSES: readonly number[] = Array.from(
  { length: 45 },
  (_, index) => index + 1,
);

/** Codes of the RFC 7807 problems the module answers with (`intellectualProperty.error.<code>`). */
export const IP_ERROR_CODES = [
  'family_not_found',
  'filing_not_found',
  'annuity_not_found',
  'award_not_found',
  'agreement_not_found',
  'statement_not_found',
  'ledger_not_found',
  'unknown_sku',
  'unknown_family',
  'nice_class_requires_trademark',
  'attorney_not_found',
  'asset_not_found',
  'counterparty_not_found',
  'employee_not_found',
  'expense_invoice_not_found',
  'annuity_closed',
  'inventor_required',
  'contribution_exceeds_total',
  'award_paid',
  'award_invalid_transition',
  'invalid_tiers',
  'agreement_locked',
  'agreement_has_statements',
  'agreement_invalid_transition',
  'agreement_needs_tiers',
  'agreement_not_active',
  'invalid_period',
  'period_outside_agreement',
  'period_overlaps_statement',
  'statement_not_draft',
  'statement_invalid_transition',
  'dossier_sealed',
  'dossier_not_ready',
  'dossier_tampered',
] as const;
export type IpErrorCode = (typeof IP_ERROR_CODES)[number];

// --- Envelopes ---

export interface IpEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface IpPageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface IpPage<T> extends IpEnvelope<T[], IpPageMeta> {
  meta: IpPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `intellectualProperty.error.<code>`. */
export interface IpProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

/** Amounts per currency. PHP serialises an empty map as `[]`, so read it with `moneyEntries`. */
export type IpMoneyMap = Record<string, number> | never[];

// --- Dictionary ---

export interface IpDictionaryParameters {
  alert_days: number[] | null;
  grace_period_months: number | null;
  withholding: Record<string, number> | null;
  nexus_uplift: number | null;
  ch_max_relief_pct: number | null;
  it_super_deduction_rate: number | null;
  it_recapture_years: number | null;
}

export interface IpDictionary {
  lists: Record<string, string[]>;
  nice_classes: number[];
  parameters: IpDictionaryParameters;
}

// --- Dashboard, coverage map, traceability ---

export interface IpAlertWindow {
  d90: number;
  d60: number;
  d30: number;
  grace: number;
}

export interface IpUpcomingDeadline {
  id: string;
  filing_id: string;
  application_number: string | null;
  country_code: string | null;
  fee_type: IpFeeType;
  cycle: number;
  due_date: string;
  grace_period_end_date: string;
  payment_status: IpAnnuityStatus;
  amount: number;
  currency: string;
}

export interface IpDashboard {
  active_families: number;
  total_families: number;
  alert_window: IpAlertWindow;
  protected_revenue: IpMoneyMap;
  quarter: { start: string; end: string };
  quarterly_net_royalties: { receivable: IpMoneyMap; payable: IpMoneyMap };
  patent_box_savings: { fiscal_year: number; amounts: IpMoneyMap };
  upcoming_deadlines: IpUpcomingDeadline[];
}

export interface IpCoverageFiling {
  id: string;
  family_code: string | null;
  family_title: string | null;
  office: IpOffice;
  application_number: string;
  registration_grant_number: string | null;
  status: IpStatus;
  expiration_date: string | null;
}

export interface IpCoverageCountry {
  country_code: string;
  status: IpCoverageState;
  filings: IpCoverageFiling[];
}

export interface IpTraceabilityRow {
  family_id: string;
  code: string;
  title: string;
  ip_type: IpType;
  status: IpStatus;
  skus: string[];
  asset_ids: string[];
  asset_value: number;
  protected_revenue: IpMoneyMap;
  oecd_nexus_ratio: number | null;
}

// --- Families and filings ---

export interface IpFamily {
  id: string;
  code: string;
  title: string;
  abstract: string | null;
  ip_type: IpType;
  status: IpStatus;
  earliest_priority_date: string | null;
  priority_country_code: string | null;
  priority_application_number: string | null;
  rd_project_id: string | null;
  protected_product_skus: string[] | null;
  oecd_nexus_ratio: number | null;
  metadata: Record<string, unknown> | null;
  filings_count?: number;
  /** Only on the detail. */
  protected_revenue?: IpMoneyMap;
  created_at?: string;
  updated_at?: string;
}

export interface IpFamilyPayload {
  code?: string | null;
  title: string;
  abstract?: string | null;
  ip_type: IpType;
  status?: IpStatus | null;
  earliest_priority_date?: string | null;
  priority_country_code?: string | null;
  priority_application_number?: string | null;
  rd_project_id?: string | null;
}

export interface IpFamilyFilters {
  ip_type?: IpType | null;
  status?: IpStatus | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

export interface IpFiling {
  id: string;
  ip_family_id: string;
  jurisdiction_office: IpOffice;
  country_code: string;
  application_number: string;
  filing_date: string;
  publication_number: string | null;
  publication_date: string | null;
  registration_grant_number: string | null;
  registration_grant_date: string | null;
  expiration_date: string | null;
  priority_deadline_12m_6m: string | null;
  pct_national_phase_deadline_30m_31m: string | null;
  nice_class_numbers: number[] | null;
  trademark_mark_type: IpMarkType | null;
  watch_service_active: boolean;
  opposition_deadline: string | null;
  opposition_status: IpOppositionStatus;
  patent_attorney_contact_id: string | null;
  intangible_asset_id: string | null;
  status: IpStatus;
  notes: string | null;
  family?: { id: string; code: string; title: string; ip_type: IpType };
  /** Only on the detail. */
  schedule?: IpAnnuity[];
}

export interface IpFilingPayload {
  jurisdiction_office: IpOffice;
  country_code: string;
  application_number: string;
  filing_date: string;
  publication_number?: string | null;
  publication_date?: string | null;
  registration_grant_number?: string | null;
  registration_grant_date?: string | null;
  expiration_date?: string | null;
  nice_class_numbers?: number[] | null;
  trademark_mark_type?: IpMarkType | null;
  watch_service_active?: boolean;
  opposition_deadline?: string | null;
  opposition_status?: IpOppositionStatus | null;
  patent_attorney_contact_id?: string | null;
  intangible_asset_id?: string | null;
  status?: IpStatus | null;
  notes?: string | null;
}

export interface IpFilingFilters {
  family_id?: string | null;
  office?: IpOffice | null;
  country?: string | null;
  status?: IpStatus | null;
}

export interface IpTimelineEvent {
  type: IpTimelineType;
  date: string;
  label_key: string;
  filing_id: string | null;
  passed: boolean;
}

// --- Annuities ---

export interface IpAnnuity {
  id: string;
  ip_national_filing_id: string;
  annuity_year_or_cycle: number;
  fee_type: IpFeeType;
  due_date: string;
  grace_period_end_date: string;
  official_fee_amount: number;
  attorney_fee_amount: number;
  late_surcharge_amount: number;
  total_due_amount: number;
  currency: string;
  payment_status: IpAnnuityStatus;
  paid_date: string | null;
  expense_invoice_id: string | null;
  filing?: {
    id: string;
    ip_family_id: string;
    jurisdiction_office: IpOffice;
    country_code: string;
    application_number: string;
  };
}

export interface IpAnnuityFilters {
  status?: IpAnnuityStatus | null;
  filing_id?: string | null;
  family_id?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface IpPayPayload {
  paid_date: string;
  expense_invoice_id?: string | null;
}

// --- Inventor awards ---

export interface IpAwardPayload {
  legal_regime: IpAwardRegime;
  invention_category: IpInventionCategory;
  patent_value: number;
  annual_salary?: number | null;
  company_contribution_pct?: number | null;
  contribution_percentage: number;
  salary_inclusion_pct?: number | null;
  employee_id?: string | null;
  external_inventor_name?: string | null;
  currency?: IpCurrency | null;
}

export interface IpAwardBasis {
  regime: IpAwardRegime;
  category: IpInventionCategory;
  patent_value: number;
  annual_salary: number;
  company_contribution_pct: number;
  inventor_contribution_pct: number;
  fair_value: number;
  category_factor: number;
  salary_inclusion_pct: number;
  salary_offset: number;
  salary_cap: number | null;
  capped: boolean;
}

export interface IpAwardPreview {
  award_amount: number;
  basis: IpAwardBasis;
}

export interface IpAward {
  id: string;
  ip_family_id: string;
  employee_id: string | null;
  external_inventor_name: string | null;
  contribution_percentage: number;
  legal_regime: IpAwardRegime;
  invention_category: IpInventionCategory;
  award_calculation_basis: IpAwardBasis | null;
  award_amount: number;
  currency: string;
  payment_status: IpAwardStatus;
  paid_date: string | null;
}

// --- Licensing agreements ---

export interface IpRoyaltyTier {
  min: number;
  max: number | null;
  rate_percent: number | null;
  fixed_unit_amount: number | null;
}

export interface IpDeductibleItems {
  returns: boolean;
  unconditional_discounts: boolean;
  freight: boolean;
}

export interface IpAgreement {
  id: string;
  contract_code: string;
  title: string;
  direction: IpDirection;
  counterparty_id: string;
  ip_family_ids: string[] | null;
  covered_product_skus: string[] | null;
  territory_codes: string[] | null;
  exclusivity: IpExclusivity;
  effective_date: string;
  expiration_date: string | null;
  royalty_basis: IpRoyaltyBasis;
  tier_mode: IpTierMode;
  royalty_rate_tiers: IpRoyaltyTier[] | null;
  deductible_items_config: Partial<IpDeductibleItems> | null;
  billing_frequency: IpBillingFrequency;
  minimum_guarantee_amount: number;
  minimum_guarantee_period: IpGuaranteePeriod | null;
  upfront_advance_amount: number;
  advance_recoupment_balance: number;
  withholding_tax_regime: IpWithholdingRegime;
  withholding_tax_rate: number;
  currency: IpCurrency;
  status: IpAgreementStatus;
}

export interface IpAgreementPayload {
  contract_code?: string | null;
  title: string;
  direction: IpDirection;
  counterparty_id: string;
  ip_family_ids?: string[];
  covered_product_skus?: string[];
  territory_codes?: string[];
  exclusivity: IpExclusivity;
  effective_date: string;
  expiration_date?: string | null;
  royalty_basis: IpRoyaltyBasis;
  tier_mode?: IpTierMode | null;
  royalty_rate_tiers: IpRoyaltyTier[];
  deductible_items_config?: IpDeductibleItems;
  billing_frequency: IpBillingFrequency;
  minimum_guarantee_amount?: number | null;
  minimum_guarantee_period?: IpGuaranteePeriod | null;
  upfront_advance_amount?: number | null;
  withholding_tax_regime: IpWithholdingRegime;
  withholding_tax_rate?: number | null;
  currency: IpCurrency;
}

export interface IpAgreementFilters {
  direction?: IpDirection | null;
  status?: IpAgreementStatus | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

// --- Royalty statements ---

export interface IpTierBreakdownRow {
  tier: number;
  from: number;
  to: number | null;
  base: number;
  rate_percent: number | null;
  fixed_unit_amount: number | null;
  amount: number;
}

export interface IpStatementFigures {
  gross_sales_amount: number;
  deductions_amount: number;
  net_royalty_base_amount: number;
  units_sold: number;
  tier_breakdown: IpTierBreakdownRow[];
  calculated_royalty_amount: number;
  advance_recouped_amount: number;
  net_royalty_after_recoupment: number;
  minimum_guarantee_target: number;
  minimum_guarantee_shortfall_amount: number;
  total_payable_or_receivable_gross: number;
  withholding_tax_rate: number;
  withholding_tax_amount: number;
  net_settlement_amount: number;
}

export interface IpSourceFigures {
  gross: number;
  returns: number;
  discounts: number;
  freight: number;
  units: number;
}

export interface IpSourceData {
  erp: IpSourceFigures & {
    invoices?: number;
    skipped_other_currency?: number;
    by_sku?: Record<string, { gross: number; units: number }>;
  };
  /** Only the figures typed by hand. */
  reported: Partial<IpSourceFigures>;
  used: IpSourceFigures;
}

export interface IpStatementPreview {
  period: { start: string; end: string; months: number } | null;
  statement: IpStatementFigures | null;
  source_data: IpSourceData | null;
}

export interface IpStatement extends IpStatementFigures {
  id: string;
  agreement_id: string;
  statement_number: string;
  period_start: string;
  period_end: string;
  currency: string;
  generated_invoice_id: string | null;
  generated_invoice_type: 'sales' | 'passive' | null;
  source_data: IpSourceData | null;
  status: IpStatementStatus;
  confirmed_at: string | null;
}

export interface IpStatementPayload {
  agreement_id: string;
  period_start: string;
  period_end: string;
  gross_sales_amount?: number | null;
  returns?: number | null;
  unconditional_discounts?: number | null;
  freight?: number | null;
  units_sold?: number | null;
}

export interface IpStatementFilters {
  agreement_id?: string | null;
  status?: IpStatementStatus | null;
  page?: number;
  per_page?: number;
}

// --- Patent Box ---

export interface IpPatentBoxCosts {
  qualifying_rd_internal_costs: number;
  qualifying_rd_unrelated_outsourced_costs: number;
  non_qualifying_related_party_rd_costs: number;
  ip_acquisition_costs: number;
}

export interface IpPatentBoxSwiss {
  nexus_qualifying_profit: number;
  relief_pct: number;
  tax_exempt_ip_income: number;
  estimated_tax_saving: number;
  rd_super_deduction_total: number;
  rd_super_deduction_extra: number;
}

export interface IpRecaptureRow {
  fiscal_year: number;
  qualifying_costs: number;
  status: IpRecaptureStatus;
  unlock_year: number | null;
}

export interface IpPatentBoxItalian {
  tracking: IpRecaptureRow[];
  unlocked_costs: number;
  super_deduction_amount: number;
  accumulating_costs: number;
  expired_costs: number;
  estimated_tax_saving: number;
}

export interface IpPatentBoxCompute {
  ip_family_id: string;
  fiscal_year: number;
  tax_regime: IpTaxRegime;
  currency: string;
  costs: IpPatentBoxCosts;
  sources: {
    internal: { origin: string; rd_project_id: string | null };
    acquisition: { origin: string };
    income: { origin: string };
    expenses: number;
  };
  oecd_nexus_ratio: number;
  eligible_ip_gross_income: number;
  eligible_ip_net_profit: number;
  ch: IpPatentBoxSwiss | null;
  it: IpPatentBoxItalian | null;
  grant_year: number | null;
  estimated_tax_saving_amount: number;
}

/** Manual overrides of the cost buckets and the income; an absent field takes the automatic value. */
export interface IpPatentBoxPayload {
  ip_family_id: string;
  fiscal_year: number;
  tax_regime: IpTaxRegime;
  currency?: IpCurrency | null;
  qualifying_rd_internal_costs?: number | null;
  qualifying_rd_unrelated_outsourced_costs?: number | null;
  non_qualifying_related_party_rd_costs?: number | null;
  ip_acquisition_costs?: number | null;
  eligible_ip_gross_income?: number | null;
  eligible_ip_net_profit?: number | null;
  ch_cantonal_relief_percentage?: number | null;
}

export interface IpLedger extends IpPatentBoxCosts {
  id: string;
  ip_family_id: string;
  fiscal_year: number;
  tax_regime: IpTaxRegime;
  oecd_nexus_ratio: number;
  eligible_ip_gross_income: number;
  eligible_ip_net_profit: number;
  ch_cantonal_relief_percentage: number | null;
  ch_tax_exempt_ip_income: number;
  ch_rd_super_deduction_extra_amount: number;
  it_super_deduction_110_amount: number;
  it_recapture_8yr_tracking: IpRecaptureRow[] | null;
  estimated_tax_saving_amount: number;
  currency: string;
  penalty_protection_dossier_status: IpDossierStatus;
  digital_timestamp_hash: string | null;
  digital_timestamp_at: string | null;
  digital_timestamp_provider: string | null;
  digital_timestamp_qualified: boolean;
  /** Only on the detail. */
  dossier_snapshot?: Record<string, unknown> | null;
  family?: { id: string; code: string; title: string };
}

export interface IpLedgerFilters {
  family_id?: string | null;
  fiscal_year?: number | null;
  tax_regime?: IpTaxRegime | null;
}

export interface IpVerifyResult {
  valid: boolean;
  expected_hash: string | null;
  actual_hash: string | null;
  status: IpDossierStatus;
  timestamp_at: string | null;
  provider: string | null;
  qualified: boolean;
}

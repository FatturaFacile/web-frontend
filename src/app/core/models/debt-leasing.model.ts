/**
 * Models of the debt and leasing module (Mod 147): loans and mortgages (IT / CH), leasing (OIC 12 / IFRS 16 / FER 13), bank
 * guarantees and the net financial position (PFN). Amounts and rates are numeric strings, as the API sends them.
 */

export const DL_LOAN_TYPES = [
  'chirographic_loan',
  'mortgage_it',
  'swiss_fixed_rate_mortgage',
  'swiss_saron_mortgage',
] as const;
export type DlLoanType = (typeof DL_LOAN_TYPES)[number];

export const DL_MORTGAGE_RANKS = ['none', 'first_rank', 'second_rank'] as const;
export type DlMortgageRank = (typeof DL_MORTGAGE_RANKS)[number];

export const DL_INTEREST_TYPES = [
  'fixed',
  'floating_euribor_3m',
  'floating_euribor_6m',
  'floating_saron_compound',
] as const;
export type DlInterestType = (typeof DL_INTEREST_TYPES)[number];

export const DL_AMORTIZATION_METHODS = [
  'french_constant_installment',
  'italian_constant_principal',
  'swiss_direct_indirect',
] as const;
export type DlAmortizationMethod = (typeof DL_AMORTIZATION_METHODS)[number];

export const DL_AMORTIZATION_MODES = ['direct', 'indirect'] as const;
export type DlAmortizationMode = (typeof DL_AMORTIZATION_MODES)[number];

export const DL_DAY_COUNT_CONVENTIONS = ['act_360', 'act_365', 'thirty_e_360'] as const;
export type DlDayCountConvention = (typeof DL_DAY_COUNT_CONVENTIONS)[number];

export const DL_INSTALLMENT_FREQUENCIES = [
  'monthly',
  'quarterly',
  'semi_annual',
  'annual',
] as const;
export type DlInstallmentFrequency = (typeof DL_INSTALLMENT_FREQUENCIES)[number];

export const DL_LOAN_STATUSES = [
  'draft',
  'active',
  'renegotiated',
  'early_settled',
  'closed',
] as const;
export type DlLoanStatus = (typeof DL_LOAN_STATUSES)[number];

export const DL_INSTALLMENT_STATUSES = [
  'scheduled',
  'posted_to_ledger',
  'paid',
  'overdue',
] as const;
export type DlInstallmentStatus = (typeof DL_INSTALLMENT_STATUSES)[number];

export const DL_LEASING_METHODS = [
  'patrimonial_ifrs16_swiss_gaap',
  'financial_commitment_oic12',
] as const;
export type DlLeasingMethod = (typeof DL_LEASING_METHODS)[number];

export const DL_LEASING_STATUSES = ['active', 'redeemed', 'terminated', 'expired'] as const;
export type DlLeasingStatus = (typeof DL_LEASING_STATUSES)[number];

/** Statuses a lease can be closed with (`POST leasing/{id}/close`). */
export const DL_LEASING_CLOSE_STATUSES = ['redeemed', 'terminated', 'expired'] as const;
export type DlLeasingCloseStatus = (typeof DL_LEASING_CLOSE_STATUSES)[number];

export const DL_GUARANTEE_PURPOSES = [
  'public_tender_deposit',
  'performance_bond',
  'lease_deposit',
  'customs_guarantee',
  'advance_payment_bond',
] as const;
export type DlGuaranteePurpose = (typeof DL_GUARANTEE_PURPOSES)[number];

export const DL_GUARANTEE_STATUSES = [
  'active',
  'expiring_soon',
  'pending_release',
  'released_returned',
  'called_escussed',
] as const;
export type DlGuaranteeStatus = (typeof DL_GUARANTEE_STATUSES)[number];

export const DL_COMMISSION_FREQUENCIES = ['monthly', 'quarterly', 'semi_annual', 'annual'] as const;
export type DlCommissionFrequency = (typeof DL_COMMISSION_FREQUENCIES)[number];

export const DL_BENCHMARKS = ['saron', 'euribor_3m', 'euribor_6m', 'tegm_it'] as const;
export type DlBenchmark = (typeof DL_BENCHMARKS)[number];

export const DL_ALERT_TYPES = [
  'expiry_approaching',
  'expired_not_released',
  'renewal_notice_deadline',
  'release_request_due',
  'facility_utilization_high',
  'facility_exceeded',
] as const;
export type DlAlertType = (typeof DL_ALERT_TYPES)[number];

export type DlSeverity = 'info' | 'warning' | 'critical';

/** Codes of the legal-rule violations the strategies return (`violations` of the compliance, `context.violations` of a refusal). */
export const DL_VIOLATION_CODES = [
  'saron_mortgage_requires_saron_index',
  'fixed_mortgage_requires_fixed_rate',
  'saron_index_requires_saron_mortgage',
  'invalid_duration',
  'loan_type_not_swiss',
  'loan_type_not_italian',
  'swiss_mortgage_requires_rank',
  'second_rank_requires_amortization',
  'second_rank_amortization_exceeds_15_years',
  'second_rank_amortization_after_retirement',
  'swiss_amortization_not_allowed',
  'duration_not_multiple_of_frequency',
] as const;

/** Codes of the compliance findings (usury, second rank amortization deadline, indirect amortization). */
export const DL_FINDING_CODES = [
  'second_rank_amortization_deadline',
  'indirect_amortization_pillar',
  'tegm_reference_missing',
  'usury_threshold_exceeded',
  'usury_threshold_close',
  'usury_threshold_respected',
] as const;

/** Codes of the domain errors the API reports (`debt_and_leasing.errors`). */
export const DL_ERROR_CODES = [
  'fiscal_period',
  'posting_failed',
  'nothing_to_post',
  'loan_rules_violated',
  'missing_fixing',
  'schedule_missing',
  'schedule_locked',
  'irr_not_solvable',
  'invalid_lease_terms',
  'loan_not_active',
  'lease_not_active',
  'installment_already_posted',
  'previous_installments_unposted',
  'no_installment_to_post',
  'maxicanone_not_applicable',
  'fiscal_year_outside_contract',
  'maxicanone_already_posted',
  'maxicanone_previous_year_missing',
  'unposted_installments_before_date',
  'posted_installments_after_date',
  'nothing_to_renegotiate',
  'new_rate_required',
  'loan_closed',
  'loan_terms_locked',
  'loan_not_draft',
  'invalid_lease_status',
  'lease_not_oic12',
  'guarantee_closed',
  'facility_currency_mismatch',
  'facility_ceiling_exceeded',
  'called_amount_exceeds_guarantee',
  'commission_already_posted',
  'installment_not_posted',
  'facility_currency_locked',
] as const;

export type DlBucket =
  'up_to_12_months' | 'one_to_two_years' | 'two_to_five_years' | 'over_five_years';
export const DL_BUCKETS: readonly DlBucket[] = [
  'up_to_12_months',
  'one_to_two_years',
  'two_to_five_years',
  'over_five_years',
];

// --- Envelope and problems ---

export interface DlPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface DlEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: DlPageMeta;
}

/** RFC 7807 problem of a refusal: `code` picks the dictionary key, `context` carries the parameters (and the violations). */
export interface DlProblem {
  code?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

export interface DlListFilters {
  page?: number;
  per_page?: number;
  status?: string;
  loan_type?: string;
  accounting_method?: string;
  purpose?: string;
  facility_id?: string;
  expiring_before?: string;
  bank_partner_id?: string;
  search?: string;
  benchmark?: string;
  from?: string;
  to?: string;
}

// --- Dictionary ---

export interface DlRules {
  second_rank_max_amortization_months: number;
  saron_default_lookback_days: number;
  expiring_soon_days: number;
  rol_cap_percent: string;
}

export interface DlDictionary {
  loan_types: DlLoanType[];
  mortgage_ranks: DlMortgageRank[];
  interest_types: DlInterestType[];
  amortization_methods: DlAmortizationMethod[];
  amortization_modes: DlAmortizationMode[];
  day_count_conventions: DlDayCountConvention[];
  installment_frequencies: DlInstallmentFrequency[];
  loan_statuses: DlLoanStatus[];
  installment_statuses: DlInstallmentStatus[];
  leasing_accounting_methods: DlLeasingMethod[];
  leasing_statuses: DlLeasingStatus[];
  guarantee_purposes: DlGuaranteePurpose[];
  guarantee_statuses: DlGuaranteeStatus[];
  commission_billing_frequencies: DlCommissionFrequency[];
  benchmarks: DlBenchmark[];
  rules: DlRules;
}

// --- Net financial position ---

export interface DlPfnTotals {
  short_term_debt: string;
  long_term_debt: string;
  lease_liabilities: string;
  gross_debt: string;
  cash_and_equivalents: string;
  cash: string;
  liquid_financial_assets: string;
  net_financial_position: string;
  weighted_average_cost_of_debt_percent: string;
  fixed_share_percent: string;
  floating_share_percent: string;
  off_balance_sheet_guarantees: string;
  off_balance_sheet_lease_commitments: string;
}

export interface DlPfnCurrencyRow {
  currency: string;
  rate_to_reporting: string | null;
  short_term_debt: string;
  long_term_debt: string;
  lease_liabilities: string;
  cash: string;
  liquid_financial_assets: string;
  pfn: string;
}

export interface DlPfnInstitutionRow {
  institution_id: string;
  institution: string | null;
  amount: string;
}

export interface DlPfn {
  as_of: string;
  reporting_currency: string;
  totals: DlPfnTotals;
  by_currency: DlPfnCurrencyRow[];
  by_institution: DlPfnInstitutionRow[];
  by_rate_type: { fixed: string; variable: string };
  composition: { loans: string; mortgages: string; leasing: string };
  maturity_ladder: { bucket: DlBucket; amount: string }[];
  unconverted_currencies: string[];
}

export interface DlPfnFilters {
  as_of?: string;
  currency?: string;
  liquid_financial_assets?: Record<string, string>;
}

// --- Reference rates ---

export interface DlReferenceRate {
  id: string;
  benchmark: DlBenchmark;
  category: string | null;
  fixing_date: string;
  rate_percent: string;
  source: string | null;
}

export interface DlReferenceRateInput {
  benchmark: DlBenchmark;
  category?: string | null;
  fixing_date: string;
  rate_percent: string;
  source?: string | null;
}

export interface DlReferenceRatesResult {
  saved: number;
  recalculated_loans: number;
}

// --- Loans and mortgages ---

export interface DlLoan {
  id: string;
  code: string;
  description: string | null;
  contract_number: string | null;
  bank_partner_id: string;
  bank_name: string | null;
  ledger_account_id: string | null;
  interest_expense_account_id: string | null;
  fees_expense_account_id: string | null;
  payment_bank_account_id: string | null;
  jurisdiction: 'IT' | 'CH';
  loan_type: DlLoanType;
  mortgage_rank: DlMortgageRank;
  currency: string;
  principal_amount: string;
  residual_principal: string;
  disbursement_date: string;
  first_installment_date: string;
  maturity_date: string;
  duration_months: number;
  installment_frequency: DlInstallmentFrequency;
  interest_type: DlInterestType;
  base_rate_percent: string;
  spread_bps: string;
  floor_rate_percent: string | null;
  cap_rate_percent: string | null;
  saron_lookback_days: number;
  saron_observation_shift: boolean;
  amortization_method: DlAmortizationMethod;
  amortization_mode: DlAmortizationMode;
  amortizing_amount: string | null;
  amortization_months: number | null;
  borrower_retirement_date: string | null;
  day_count_convention: DlDayCountConvention;
  ancillary_fees_per_installment: string;
  upfront_costs: string;
  early_settlement_penalty_percent: string;
  taeg_isc_percent: string | null;
  tegm_usury_threshold_percent: string | null;
  usury_exceeded: boolean;
  status: DlLoanStatus;
  renegotiated_from_id: string | null;
  settled_at: string | null;
  schedule_generated_at: string | null;
  notes: string | null;
}

/** Payload of `POST loans` / `PUT loans/{id}`. */
export interface DlLoanPayload {
  bank_partner_id: string;
  code: string;
  description?: string | null;
  contract_number?: string | null;
  ledger_account_id?: string | null;
  interest_expense_account_id?: string | null;
  fees_expense_account_id?: string | null;
  payment_bank_account_id?: string | null;
  loan_type: DlLoanType;
  mortgage_rank?: DlMortgageRank | null;
  currency: string;
  principal_amount: string;
  disbursement_date: string;
  first_installment_date: string;
  duration_months: number;
  installment_frequency: DlInstallmentFrequency;
  interest_type: DlInterestType;
  base_rate_percent?: string | null;
  spread_bps?: string | null;
  floor_rate_percent?: string | null;
  cap_rate_percent?: string | null;
  saron_lookback_days?: number | null;
  saron_observation_shift?: boolean | null;
  amortization_method: DlAmortizationMethod;
  amortization_mode?: DlAmortizationMode | null;
  amortizing_amount?: string | null;
  amortization_months?: number | null;
  borrower_retirement_date?: string | null;
  day_count_convention: DlDayCountConvention;
  ancillary_fees_per_installment?: string | null;
  upfront_costs?: string | null;
  early_settlement_penalty_percent?: string | null;
  notes?: string | null;
}

export interface DlInstallment {
  id: string;
  owner_type: 'loan' | 'leasing';
  owner_id: string;
  installment_number: number;
  due_date: string;
  period_start_date: string;
  period_end_date: string;
  day_count_days: number;
  applied_annual_rate_percent: string;
  opening_principal: string;
  principal_share: string;
  interest_share: string;
  ancillary_fees: string;
  total_installment_amount: string;
  closing_principal: string;
  indirect_amortization_contribution: string;
  maxicanone_deferral_quota: string;
  is_recalculated: boolean;
  payment_status: DlInstallmentStatus;
  journal_entry_id: string | null;
  posted_at: string | null;
  paid_at: string | null;
  cashflow_synced_at: string | null;
}

export interface DlPostInstallmentPayload {
  installment_number?: number | null;
  posting_date?: string | null;
  post_installment?: boolean;
  post_maxicanone_deferral?: boolean;
  fiscal_year?: number | null;
}

export interface DlFinding {
  code: string;
  severity: DlSeverity;
  params: Record<string, string | number>;
}

export interface DlCompliance {
  violations: string[];
  findings: DlFinding[];
  effective_rate_percent: string | null;
  usury_threshold_percent: string | null;
}

// --- Simulation, early settlement and renegotiation ---

export interface DlSimulationPayload {
  target_date: string;
  penalty_percent?: string | null;
  new_rate_percent?: string | null;
  rate_shift_bps?: string | null;
  new_remaining_installments?: number | null;
  renegotiation_cost?: string | null;
}

export interface DlPayoff {
  target_date: string;
  last_paid_installment: number;
  residual_principal: string;
  accrued_interest: string;
  penalty_amount: string;
  total_payoff: string;
  future_interest_avoided: string;
  remaining_installments: number;
}

export interface DlEarlySettlement extends DlPayoff {
  penalty_percent: string;
}

export interface DlRenegotiationSide {
  installments: number;
  total_interest: string;
  total_paid: string;
  next_installment: string;
}

export interface DlRenegotiation {
  residual_principal: string;
  current: DlRenegotiationSide;
  renegotiated: DlRenegotiationSide & { schedule: DlInstallment[] };
  interest_delta: string;
  installment_delta: string;
  new_rate_percent: string;
  renegotiation_cost: string;
  break_even_installments: number | null;
}

export interface DlSimulation {
  loan_id: string;
  currency: string;
  current_rate_percent: string;
  early_settlement: DlEarlySettlement;
  renegotiation: DlRenegotiation | null;
}

export interface DlLoanChangeResult {
  loan: DlLoan;
  payoff: DlPayoff | null;
}

// --- Art. 96 TUIR ---

export interface DlRolYearInput {
  fiscal_year: number;
  rol: string;
  interest_income?: string | null;
  interest_expense?: string | null;
}

export interface DlRolPayload {
  years: DlRolYearInput[];
  opening_excess_interest?: string | null;
  opening_surplus?: { fiscal_year: number; amount: string }[];
}

export interface DlRolYear {
  fiscal_year: number;
  rol: string;
  rol_capacity: string;
  interest_expense: string;
  interest_income: string;
  opening_excess_interest: string;
  surplus_used: string;
  deductible_interest: string;
  non_deductible_interest: string;
  closing_excess_interest: string;
  surplus_generated: string;
  closing_surplus: string;
}

export interface DlRolResult {
  years: DlRolYear[];
  scheduled_interest: Record<string, string>;
}

// --- Leasing ---

export interface DlLeasing {
  id: string;
  contract_number: string;
  description: string | null;
  lessor_company_id: string;
  lessor_name: string | null;
  linked_asset_id: string | null;
  lease_liability_account_id: string | null;
  interest_expense_account_id: string | null;
  lease_cost_account_id: string | null;
  prepaid_account_id: string | null;
  asset_acquisition_account_id: string | null;
  payment_bank_account_id: string | null;
  currency: string;
  asset_value: string;
  initial_down_payment_maxicanone: string;
  monthly_installments_count: number;
  periodic_installment_amount: string;
  final_redemption_buyout_amount: string;
  installment_frequency: DlInstallmentFrequency;
  implicit_interest_rate_tir: string | null;
  start_date: string;
  end_date: string;
  total_contract_days: number;
  useful_life_months: number | null;
  accounting_method: DlLeasingMethod;
  status: DlLeasingStatus;
  schedule_generated_at: string | null;
  notes: string | null;
}

/** Payload of `POST leasing` / `PUT leasing/{id}`. */
export interface DlLeasingPayload {
  lessor_company_id: string;
  linked_asset_id?: string | null;
  lease_liability_account_id?: string | null;
  interest_expense_account_id?: string | null;
  lease_cost_account_id?: string | null;
  prepaid_account_id?: string | null;
  asset_acquisition_account_id?: string | null;
  payment_bank_account_id?: string | null;
  contract_number: string;
  description?: string | null;
  currency: string;
  asset_value: string;
  initial_down_payment_maxicanone?: string | null;
  monthly_installments_count: number;
  periodic_installment_amount: string;
  final_redemption_buyout_amount?: string | null;
  installment_frequency?: DlInstallmentFrequency | null;
  start_date: string;
  useful_life_months?: number | null;
  accounting_method: DlLeasingMethod;
  notes?: string | null;
}

export interface DlLeasingPostResult {
  installment: DlInstallment | null;
  maxicanone: {
    fiscal_year: number;
    movement_amount: string;
    deferred_end_of_year: string;
    journal_entry_id: string | null;
  } | null;
}

export interface DlMaxicanoneRow {
  fiscal_year: number;
  days: number;
  competence_amount: string;
  cumulative_competence: string;
  deferred_asset_end_of_year: string;
  posted: boolean;
  movement_amount: string | null;
  journal_entry_id: string | null;
}

export interface DlMaxicanone {
  applicable: boolean;
  total_contract_days: number;
  maxicanone: string;
  rows: DlMaxicanoneRow[];
}

/** Money columns of a Nota Integrativa row (art. 2427 n. 22 c.c.): patrimonial against financial method. */
export const DL_NOTA_COLUMNS = [
  'implicit_asset_value',
  'depreciation_of_year',
  'cumulative_depreciation',
  'net_book_value',
  'implicit_liability',
  'financial_charges',
  'installments_paid',
  'maxicanone_competence',
  'deferred_maxicanone',
  'patrimonial_cost',
  'financial_method_cost',
  'pre_tax_result_delta',
  'cumulative_result_delta',
  'equity_effect_gross',
  'tax_effect',
  'equity_effect_net',
] as const;
export type DlNotaColumn = (typeof DL_NOTA_COLUMNS)[number];

export type DlNotaRow = { fiscal_year: number } & Record<DlNotaColumn, string>;

export interface DlNotaContract {
  leasing_id: string;
  contract_number: string;
  currency: string;
  implicit_rate_percent: string;
  rows: DlNotaRow[];
}

export interface DlNotaIntegrativa {
  tax_rate_percent: string;
  fiscal_year: number | null;
  contracts: DlNotaContract[];
  totals: DlNotaRow[];
}

export interface DlNotaFilters {
  fiscal_year?: number;
  tax_rate_percent?: string;
}

// --- Bank guarantees ---

export interface DlGuarantee {
  id: string;
  guarantee_number: string;
  guarantee_purpose: DlGuaranteePurpose;
  description: string | null;
  issuer_bank_or_insurance_id: string;
  issuer_name: string | null;
  beneficiary_partner_id: string;
  beneficiary_name: string | null;
  credit_facility_line_id: string | null;
  facility_code: string | null;
  commission_expense_account_id: string | null;
  currency: string;
  guaranteed_amount: string;
  commission_rate_percent: string;
  commission_billing_frequency: DlCommissionFrequency;
  minimum_commission_amount: string;
  issue_date: string;
  expiry_date: string;
  project_completion_expected_date: string | null;
  auto_renewal_flag: boolean;
  auto_renewal_notice_days: number;
  renewal_notice_deadline: string | null;
  released_returned_at: string | null;
  called_at: string | null;
  called_amount: string | null;
  status: DlGuaranteeStatus;
  notes: string | null;
}

/** Payload of `POST guarantees` / `PUT guarantees/{id}`. */
export interface DlGuaranteePayload {
  issuer_bank_or_insurance_id: string;
  beneficiary_partner_id: string;
  credit_facility_line_id?: string | null;
  commission_expense_account_id?: string | null;
  guarantee_number: string;
  guarantee_purpose: DlGuaranteePurpose;
  description?: string | null;
  currency: string;
  guaranteed_amount: string;
  commission_rate_percent?: string | null;
  commission_billing_frequency?: DlCommissionFrequency | null;
  minimum_commission_amount?: string | null;
  issue_date: string;
  expiry_date: string;
  project_completion_expected_date?: string | null;
  auto_renewal_flag?: boolean | null;
  auto_renewal_notice_days?: number | null;
  notes?: string | null;
}

export interface DlTransitionPayload {
  event_date?: string | null;
  called_amount?: string | null;
  notes?: string | null;
}

export interface DlFacility {
  id: string;
  code: string;
  description: string | null;
  issuer_bank_id: string;
  issuer_name: string | null;
  currency: string;
  ceiling_amount: string;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  used_amount: string;
  available_amount: string;
  utilization_percent: string;
}

export interface DlFacilityPayload {
  issuer_bank_id: string;
  code: string;
  description?: string | null;
  currency: string;
  ceiling_amount: string;
  valid_from?: string | null;
  valid_until?: string | null;
  is_active?: boolean | null;
}

export interface DlCommission {
  id: string;
  bank_guarantee_id: string;
  period_start_date: string;
  period_end_date: string;
  due_date: string;
  base_amount: string;
  rate_percent: string;
  commission_amount: string;
  status: string;
  journal_entry_id: string | null;
}

export interface DlCommissionForecastItem {
  id: string;
  guarantee_number: string;
  currency: string;
  due_date: string;
  commission_amount: string;
}

export interface DlCommissionForecast {
  total: string;
  by_month: Record<string, string>;
  items: DlCommissionForecastItem[];
}

export interface DlAlert {
  id: string;
  bank_guarantee_id: string | null;
  credit_facility_line_id: string | null;
  alert_type: DlAlertType;
  severity: DlSeverity;
  due_date: string;
  params: Record<string, string | number>;
  status: string;
  acknowledged_at: string | null;
}

export interface DlAlertCheckResult {
  guarantees_checked: number;
  alerts_created: number;
  status_changes: number;
  facilities_checked: number;
}

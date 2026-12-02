/**
 * Wire types of the corporate insurance and claims module (Mod 225: policy register, covered assets and fleet matrix, competence deferrals, year-end
 * premium adjustment, claim dossiers), served under `/api/v1/corporate-insurance`. Resources send amounts as JSON numbers; the calculation and extraction
 * payloads send decimal strings, so every amount is typed `CiMoney`. Dates travel as `YYYY-MM-DD`.
 */

export type CiMoney = number | string;

export const CI_POLICY_CATEGORIES = [
  'RCT_RCO',
  'PRODUCT_LIABILITY',
  'PROPERTY_ALL_RISKS',
  'ELECTRONICS',
  'CYBER_RISK',
  'FLEET_RCA_KASKO',
  'GOODS_IN_TRANSIT',
  'TRADE_CREDIT',
  'D_AND_O',
  'LAINF_UVG',
  'IGM_KTG',
  'OTHER',
] as const;
export type CiPolicyCategory = (typeof CI_POLICY_CATEGORIES)[number];

export const CI_POLICY_STATUSES = ['DRAFT', 'ACTIVE', 'EXPIRED', 'CANCELLED'] as const;
export type CiPolicyStatus = (typeof CI_POLICY_STATUSES)[number];

export const CI_PAYMENT_FREQUENCIES = ['ANNUAL', 'SEMI_ANNUAL', 'QUARTERLY', 'MONTHLY'] as const;
export type CiPaymentFrequency = (typeof CI_PAYMENT_FREQUENCIES)[number];

export const CI_JURISDICTIONS = ['CH', 'IT'] as const;
export type CiJurisdiction = (typeof CI_JURISDICTIONS)[number];

export const CI_CURRENCIES = ['CHF', 'EUR'] as const;
export type CiCurrency = (typeof CI_CURRENCIES)[number];

export const CI_ADJUSTMENT_BASES = [
  'REVENUE_BY_GEO',
  'PAYROLL_BY_RISK_CLASS',
  'AVERAGE_INVENTORY_VALUE',
  'ASSET_VALUE',
] as const;
export type CiAdjustmentBasis = (typeof CI_ADJUSTMENT_BASES)[number];

export const CI_ADJUSTMENT_STATUSES = [
  'DRAFT',
  'CERTIFIED',
  'SUBMITTED',
  'INVOICED_SETTLED',
] as const;
export type CiAdjustmentStatus = (typeof CI_ADJUSTMENT_STATUSES)[number];

export const CI_COVERED_ASSET_TYPES = ['fixed_asset', 'vehicle', 'site'] as const;
export type CiCoveredAssetType = (typeof CI_COVERED_ASSET_TYPES)[number];

export const CI_DEFERRAL_STATUSES = ['pending', 'posted'] as const;
export type CiDeferralStatus = (typeof CI_DEFERRAL_STATUSES)[number];

export const CI_CLAIM_DIRECTIONS = [
  'ACTIVE_DAMAGE_SUFFERED',
  'PASSIVE_THIRD_PARTY_LIABILITY',
] as const;
export type CiClaimDirection = (typeof CI_CLAIM_DIRECTIONS)[number];

export const CI_CLAIM_STATUSES = [
  'OPEN',
  'UNDER_APPRAISAL',
  'APPROVED',
  'PARTIALLY_SETTLED',
  'CLOSED',
  'REJECTED',
] as const;
export type CiClaimStatus = (typeof CI_CLAIM_STATUSES)[number];

export const CI_CLAIM_COST_TYPES = [
  'REPAIR_INTERNAL',
  'REPAIR_SUPPLIER_INVOICE',
  'APPRAISAL_FEE',
  'SETTLEMENT_RECEIPT',
  'OTHER',
] as const;
export type CiClaimCostType = (typeof CI_CLAIM_COST_TYPES)[number];
/** The cost types a user can add by hand (the settlement receipt is written by the indemnity posting). */
export const CI_MANUAL_COST_TYPES = CI_CLAIM_COST_TYPES.filter(
  (type): type is Exclude<CiClaimCostType, 'SETTLEMENT_RECEIPT'> => type !== 'SETTLEMENT_RECEIPT',
);

export const CI_GEOGRAPHIC_ZONES = ['CH', 'IT', 'EU', 'USA_CANADA', 'REST_OF_WORLD'] as const;
export type CiGeographicZone = (typeof CI_GEOGRAPHIC_ZONES)[number];

export const CI_RISK_CLASSES = ['BLUE_COLLAR', 'WHITE_COLLAR'] as const;
export type CiRiskClass = (typeof CI_RISK_CLASSES)[number];

export const CI_ATTACHMENT_KINDS = [
  'photo',
  'appraisal',
  'invoice',
  'authority_report',
  'other',
] as const;
export type CiAttachmentKind = (typeof CI_ATTACHMENT_KINDS)[number];

export const CI_TAX_KINDS = ['INSURANCE_TAX', 'STAMP_DUTY'] as const;
export type CiTaxKind = (typeof CI_TAX_KINDS)[number];

export const CI_VAT_EXEMPTIONS = ['ART_10_N_2_DPR_633_72', 'ART_21_CPV_2_N_18_LIVA'] as const;
export type CiVatExemption = (typeof CI_VAT_EXEMPTIONS)[number];

export const CI_ADJUSTMENT_DIRECTIONS = ['payable', 'credit'] as const;
export type CiAdjustmentDirection = (typeof CI_ADJUSTMENT_DIRECTIONS)[number];

/** Error codes of the API (`code` of the problem); the text is `corporate_insurance.error.<code>`. */
export const CI_ERROR_CODES = [
  'policy_not_found',
  'policy_closed',
  'policy_period_invalid',
  'policy_has_claims',
  'policy_has_postings',
  'asset_not_found',
  'asset_already_covered',
  'cover_not_found',
  'schedule_exists',
  'deferral_already_posted',
  'premium_missing',
  'fiscal_period',
  'adjustment_not_found',
  'adjustment_exists',
  'adjustment_not_draft',
  'adjustment_not_certified',
  'adjustment_not_submitted',
  'accrual_already_posted',
  'adjustment_without_delta',
  'policy_not_adjustable',
  'override_unknown_component',
  'override_notes_required',
  'claim_not_found',
  'claim_outside_cover',
  'claim_closed',
  'claim_not_deletable',
  'claim_not_appraised',
  'appraisal_missing',
  'claim_not_approved',
  'settlement_exceeds_expected',
  'cost_not_found',
  'cost_not_removable',
  'attachment_not_found',
] as const;
export type CiErrorCode = (typeof CI_ERROR_CODES)[number];

// --- Envelope ---

export interface CiEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface CiPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface CiPage<T> extends CiEnvelope<T[], CiPageMeta> {
  meta: CiPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `corporate_insurance.error.<code>`. */
export interface CiProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

// --- Dictionaries ---

export interface CiOption {
  value: string;
  label: string;
}

export interface CiTaxPresets {
  rates: Record<string, Record<string, number>>;
  kinds: Record<string, CiTaxKind>;
  vat_exemptions: Record<string, CiVatExemption>;
}

export interface CiCatalogs {
  tax_presets: CiTaxPresets;
  alert_thresholds: number[];
  default_notice_days: number;
  coverage_categories: Record<string, string[]>;
}

export interface CiDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: CiCatalogs & Record<string, unknown>;
}

// --- Policies ---

export interface CiSubLimit {
  label: string;
  amount: number;
}

export interface CiRenewal {
  notice_deadline: string;
  days_to_deadline: number;
  days_to_expiration: number;
  alert_level: number | null;
  lapsed: boolean;
  tacit_renewal: boolean;
}

export interface CiPolicy {
  id: string;
  policy_number: string;
  internal_protocol: string;
  category: CiPolicyCategory;
  status: CiPolicyStatus;
  insurer_id: string | null;
  insurer_name: string;
  broker_id: string | null;
  broker_name: string | null;
  broker_email: string | null;
  broker_phone: string | null;
  effective_date: string;
  expiration_date: string;
  tacit_renewal: boolean;
  cancellation_notice_days: number;
  alert_thresholds: number[];
  renewal: CiRenewal;
  provisional_premium: number;
  payment_frequency: CiPaymentFrequency;
  currency: CiCurrency;
  fiscal_jurisdiction: CiJurisdiction;
  tax_kind: CiTaxKind;
  tax_rate: number;
  tax_amount: number;
  gross_premium: number;
  vat_exemption_code: CiVatExemption | null;
  ceiling_amount: number | null;
  sub_limits: CiSubLimit[];
  deductible_fixed: number;
  uncovered_percentage: number;
  uncovered_min: number;
  uncovered_max: number | null;
  is_adjustable: boolean;
  adjustment_basis: CiAdjustmentBasis | null;
  adjustment_rate_per_mille: number | null;
  adjustment_rate_overrides: Record<string, number>;
  minimum_guaranteed_premium: number | null;
  inception_journal_entry_id: string | null;
  notes: string | null;
  assets_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface CiPolicyFilters {
  q?: string | null;
  status?: CiPolicyStatus | null;
  category?: CiPolicyCategory | null;
  fiscal_jurisdiction?: CiJurisdiction | null;
  expiring_within_days?: number | null;
  page?: number;
  per_page?: number;
}

export interface CiPolicyPayload {
  policy_number: string;
  category: CiPolicyCategory;
  status?: CiPolicyStatus | null;
  insurer_id?: string | null;
  insurer_name: string;
  broker_id?: string | null;
  broker_name?: string | null;
  broker_email?: string | null;
  broker_phone?: string | null;
  effective_date: string;
  expiration_date: string;
  tacit_renewal: boolean;
  cancellation_notice_days: number;
  alert_thresholds: number[];
  provisional_premium: number;
  payment_frequency: CiPaymentFrequency;
  currency: CiCurrency;
  fiscal_jurisdiction: CiJurisdiction;
  tax_rate?: number | null;
  ceiling_amount?: number | null;
  sub_limits: CiSubLimit[];
  deductible_fixed: number;
  uncovered_percentage: number;
  uncovered_min: number;
  uncovered_max?: number | null;
  is_adjustable: boolean;
  adjustment_basis?: CiAdjustmentBasis | null;
  adjustment_rate_per_mille?: number | null;
  adjustment_rate_overrides: Record<string, number>;
  minimum_guaranteed_premium?: number | null;
  notes?: string | null;
}

/** A policy whose cancellation notice deadline is near (`GET /policies/expiring-alerts`). */
export interface CiExpiringAlert extends CiRenewal {
  policy: CiPolicy;
}

// --- Dashboard ---

export interface CiPremiumTotal {
  currency: CiCurrency;
  net: CiMoney;
  gross: CiMoney;
}

export interface CiClaimsReserve {
  currency: CiCurrency;
  reserve: CiMoney;
  expected_indemnity: CiMoney;
}

export interface CiUpcomingPolicy extends CiRenewal {
  policy_id: string;
  policy_number: string;
  insurer_name: string;
}

export interface CiDashboard {
  as_of: string;
  active_policies: number;
  annual_premiums: CiPremiumTotal[];
  cancellation_deadlines: Record<'90' | '60' | '30' | 'lapsed', number>;
  upcoming_policies: CiUpcomingPolicy[];
  uninsured_assets: number;
  uninsured_by_type: Record<string, number>;
  open_claims: number;
  claims_reserve: CiClaimsReserve[];
}

// --- Covered assets ---

export interface CiCoveredAsset {
  id: string;
  policy_id: string;
  asset_type: CiCoveredAssetType;
  asset_id: string;
  asset_label: string | null;
  declared_value: number;
  sub_limit: number | null;
  coverage_start: string;
  coverage_end: string | null;
}

export interface CiSuggestedPolicy {
  id: string;
  policy_number: string;
  category: CiPolicyCategory;
  insurer_name: string;
}

/** An active asset or vehicle without a cover in force (`GET /policies/uncovered-assets-gap`). */
export interface CiGapRow {
  asset_type: CiCoveredAssetType;
  asset_id: string;
  asset_label: string;
  suggested_value: CiMoney;
  currency: CiCurrency | null;
  acquired_on: string | null;
  newly_acquired: boolean;
  required_categories: string[];
  suggested_policies: CiSuggestedPolicy[];
}

export interface CiAssetLinkPayload {
  asset_type: CiCoveredAssetType;
  asset_id: string;
  declared_value?: number | null;
  sub_limit?: number | null;
  coverage_start?: string | null;
  coverage_end?: string | null;
}

export interface CiAttachAssetsPayload {
  assets: CiAssetLinkPayload[];
}

// --- Deferrals ---

export interface CiDeferralRow {
  id: string;
  policy_id: string;
  period_start: string;
  period_end: string;
  fiscal_year: number;
  days: number;
  total_days: number;
  amount: number;
  status: CiDeferralStatus;
  journal_entry_id: string | null;
  posted_at: string | null;
}

export interface CiDeferralYear {
  fiscal_year: number;
  posted: CiMoney;
  pending: CiMoney;
}

export interface CiDeferralSummary {
  posted_amount: CiMoney;
  pending_amount: CiMoney;
  total_amount: CiMoney;
  by_fiscal_year: CiDeferralYear[];
}

export interface CiDeferralPlan {
  rows: CiDeferralRow[];
  summary: CiDeferralSummary;
}

export interface CiGenerateDeferralPayload {
  total_cost?: number | null;
  regenerate?: boolean;
  book_inception?: boolean;
}

export interface CiPostDeferralsPayload {
  as_of?: string | null;
  policy_id?: string | null;
  fiscal_year?: number | null;
}

export interface CiPostDeferralsResult {
  posted: number;
  skipped: number;
  amount: CiMoney;
  entries: { schedule_id: string; journal_entry_id: string; amount: CiMoney }[];
}

// --- Premium adjustments ---

export interface CiAdjustmentComponent {
  key: string;
  base: CiMoney;
  rate_per_mille: CiMoney;
  premium: CiMoney;
}

export interface CiExtractedAsset {
  asset_type: CiCoveredAssetType;
  asset_id: string;
  asset_label: string | null;
  declared_value: CiMoney;
  book_value: CiMoney;
}

export interface CiExtraction {
  fiscal_year: number;
  period_start: string;
  period_end: string;
  currency: CiCurrency;
  revenue_by_zone: Record<string, CiMoney>;
  payroll: {
    by_risk_class: Record<string, CiMoney>;
    gross_total: CiMoney;
    occupational_accident_basis: CiMoney;
    non_occupational_basis: CiMoney;
    employees: number;
    payslips: number;
  };
  inventory: { average_value: CiMoney; snapshots: number };
  assets: { items: CiExtractedAsset[]; total_declared_value: CiMoney; total_book_value: CiMoney };
}

export interface CiCalculation {
  components: CiAdjustmentComponent[];
  declared_base: CiMoney;
  computed_premium: CiMoney;
  minimum_applied: boolean;
  final_premium: CiMoney;
  provisional_premium_paid: CiMoney;
  adjustment_delta: CiMoney;
  tax_rate: CiMoney;
  tax_amount: CiMoney;
  gross_delta: CiMoney;
  direction: CiAdjustmentDirection;
}

export interface CiAdjustmentPreview {
  policy_id: string;
  extraction: CiExtraction;
  calculation: CiCalculation;
}

export interface CiAdjustment extends CiCalculation {
  id: string;
  policy_id: string;
  fiscal_year: number;
  status: CiAdjustmentStatus;
  extracted_data: CiExtraction | null;
  manual_overrides: Record<string, CiMoney>;
  override_notes: string | null;
  currency: CiCurrency;
  extracted_at: string | null;
  certified_at: string | null;
  submitted_at: string | null;
  settled_at: string | null;
  settlement_reference: string | null;
  accrual_journal_entry_id: string | null;
  accrual_posting_date: string | null;
  accrual_posted_at: string | null;
  policy?: {
    id: string;
    policy_number: string;
    insurer_name: string;
    category: CiPolicyCategory;
    fiscal_jurisdiction: CiJurisdiction;
    adjustment_basis: CiAdjustmentBasis | null;
  };
  created_at: string | null;
}

export interface CiAdjustmentFilters {
  policy_id?: string | null;
  fiscal_year?: number | null;
  status?: CiAdjustmentStatus | null;
  page?: number;
  per_page?: number;
}

export interface CiExtractPayload {
  policy_id: string;
  fiscal_year: number;
  manual_overrides?: Record<string, number>;
  provisional_premium_paid?: number | null;
}

export interface CiAdjustmentPayload {
  policy_id?: string;
  fiscal_year?: number;
  manual_overrides: Record<string, number>;
  override_notes?: string | null;
  provisional_premium_paid?: number | null;
  re_extract?: boolean;
}

export interface CiAdjustmentStepPayload {
  settlement_reference?: string | null;
  posting_date?: string | null;
}

// --- Claims ---

export interface CiAuthorityReport {
  authority?: string | null;
  number?: string | null;
  date?: string | null;
}

export interface CiClaimAttachment {
  id: string;
  name: string;
  kind: CiAttachmentKind;
  mime: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by?: string | null;
}

export interface CiClaimCost {
  id: string;
  claim_id: string;
  cost_type: CiClaimCostType;
  description: string;
  cost_date: string;
  amount: number;
  supplier_id: string | null;
  cost_center_id: string | null;
  document_reference: string | null;
  journal_entry_id: string | null;
}

export interface CiClaim {
  id: string;
  policy_id: string;
  claim_number: string | null;
  dossier_code: string;
  direction: CiClaimDirection;
  status: CiClaimStatus;
  asset_type: CiCoveredAssetType | null;
  asset_id: string | null;
  asset_label: string | null;
  event_date: string;
  notified_at: string | null;
  description: string;
  location: string | null;
  authority_report: CiAuthorityReport;
  attachments: CiClaimAttachment[];
  currency: CiCurrency;
  initial_damage_estimate: number;
  cost_center_id: string | null;
  repair_order_reference: string | null;
  appraisal_recognized_amount: number | null;
  appraisal_date: string | null;
  loss_adjuster_name: string | null;
  deductible_applied: number;
  uncovered_applied: number;
  net_indemnity_expected: number;
  indemnity_collected: number;
  indemnity_outstanding: number;
  repair_cost_total: number;
  appraisal_fee_total: number;
  receivable_journal_entry_id: string | null;
  approved_at: string | null;
  closed_at: string | null;
  rejection_reason: string | null;
  policy?: { id: string; policy_number: string; insurer_name: string; category: CiPolicyCategory };
  costs?: CiClaimCost[];
  created_at: string | null;
}

export interface CiClaimFilters {
  q?: string | null;
  direction?: CiClaimDirection | null;
  status?: CiClaimStatus | null;
  policy_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface CiClaimPayload {
  policy_id?: string;
  direction?: CiClaimDirection;
  claim_number?: string | null;
  asset_type?: CiCoveredAssetType | null;
  asset_id?: string | null;
  event_date: string;
  notified_at?: string | null;
  description: string;
  location?: string | null;
  authority_report?: CiAuthorityReport | null;
  currency?: CiCurrency | null;
  initial_damage_estimate: number;
  cost_center_id?: string | null;
  repair_order_reference?: string | null;
  loss_adjuster_name?: string | null;
}

export interface CiAppraisePayload {
  recognized_amount: number;
  appraisal_date?: string | null;
  loss_adjuster_name?: string | null;
}

export interface CiClaimDecisionPayload {
  approved_on?: string | null;
  rejection_reason?: string | null;
}

export interface CiClaimCostPayload {
  cost_type: Exclude<CiClaimCostType, 'SETTLEMENT_RECEIPT'>;
  description: string;
  cost_date: string;
  amount: number;
  supplier_id?: string | null;
  cost_center_id?: string | null;
  document_reference?: string | null;
}

export interface CiSettleIndemnityPayload {
  amount: number;
  received_date?: string | null;
  bank_account_id?: string | null;
  document_reference?: string | null;
}

export interface CiSettlementBreakdown {
  recognized: CiMoney;
  deductible: CiMoney;
  uncovered: CiMoney;
  retained: CiMoney;
  limit: CiMoney | null;
  limit_applied: boolean;
  net_indemnity: CiMoney;
}

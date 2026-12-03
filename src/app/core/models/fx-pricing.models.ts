/**
 * Dynamic multi-currency price lists (Issue #455): wire shapes of `/api/v1/fx-pricing`.
 * Money, rates and percentages are exact decimal STRINGS on the wire; the client never does arithmetic on them.
 */

// --- Enumerations (the values of the dictionary `enums`) ---

export const FXP_CURRENCIES = ['CHF', 'EUR', 'USD', 'GBP'] as const;
export type FxpCurrency = (typeof FXP_CURRENCIES)[number];

export const FXP_PEG_SOURCES = ['BASE_PRICE_LIST', 'LAST_PURCHASE_COST', 'STANDARD_COST'] as const;
export type FxpPegSource = (typeof FXP_PEG_SOURCES)[number];

export const FXP_FX_SOURCES = ['SNB_BNS', 'ECB_BCE', 'ESTV_AFC', 'MANUAL'] as const;
export type FxpFxSource = (typeof FXP_FX_SOURCES)[number];

export const FXP_ROUNDING_STRATEGIES = [
  'SWISS_5_RAPPEN',
  'PSYCHOLOGICAL_90',
  'PSYCHOLOGICAL_95',
  'PSYCHOLOGICAL_99',
  'HALF_UP_2_DECIMALS',
  'INDUSTRIAL_4_DECIMALS',
  'CUSTOM_STEP',
] as const;
export type FxpRoundingStrategy = (typeof FXP_ROUNDING_STRATEGIES)[number];

export const FXP_ROUNDING_DIRECTIONS = ['NEAREST', 'UP', 'DOWN'] as const;
export type FxpRoundingDirection = (typeof FXP_ROUNDING_DIRECTIONS)[number];

export const FXP_CORRIDOR_STATUSES = ['IN_CORRIDOR', 'WARNING', 'BREACH_PROPOSAL_READY'] as const;
export type FxpCorridorStatus = (typeof FXP_CORRIDOR_STATUSES)[number];

export const FXP_BREACH_DIRECTIONS = ['ABOVE_UPPER', 'BELOW_LOWER'] as const;
export type FxpBreachDirection = (typeof FXP_BREACH_DIRECTIONS)[number];

export const FXP_PROPOSAL_STATUSES = ['PENDING', 'APPLIED', 'DISMISSED'] as const;
export type FxpProposalStatus = (typeof FXP_PROPOSAL_STATUSES)[number];

export const FXP_DOCUMENT_TYPES = ['QUOTE', 'SALES_ORDER'] as const;
export type FxpDocumentType = (typeof FXP_DOCUMENT_TYPES)[number];

export const FXP_ALERT_STATUSES = ['BLOCKED', 'APPROVED_OVERRIDE', 'REJECTED'] as const;
export type FxpAlertStatus = (typeof FXP_ALERT_STATUSES)[number];

export const FXP_MARGIN_STATUSES = ['OK', 'BREACHED', 'UNAVAILABLE'] as const;
export type FxpMarginStatus = (typeof FXP_MARGIN_STATUSES)[number];

export const FXP_REPRICE_ACTIONS = [
  'UPDATE',
  'KEEP_OVERRIDE',
  'RECALCULATE_OVERRIDE',
  'NO_BASE',
] as const;
export type FxpRepriceAction = (typeof FXP_REPRICE_ACTIONS)[number];

export const FXP_THRESHOLD_SOURCES = [
  'LINE_OVERRIDE',
  'PRODUCT_POLICY',
  'CATEGORY_POLICY',
  'PRICE_LIST',
  'TENANT_DEFAULT',
  'SYSTEM_DEFAULT',
] as const;
export type FxpThresholdSource = (typeof FXP_THRESHOLD_SOURCES)[number];

export const FXP_COST_BASES = ['LAST_PURCHASE_COST', 'STANDARD_COST'] as const;
export type FxpCostBasis = (typeof FXP_COST_BASES)[number];

export const FXP_NO_MARGIN_REASONS = ['no_product', 'no_cost', 'no_rate'] as const;
export type FxpNoMarginReason = (typeof FXP_NO_MARGIN_REASONS)[number];

/** Languages of the quote PDF (the clause preview). */
export const FXP_CLAUSE_LOCALES = ['it', 'de', 'fr', 'en'] as const;
export type FxpClauseLocale = (typeof FXP_CLAUSE_LOCALES)[number];

/** Outcomes of the on-demand corridor evaluation. */
export const FXP_EVALUATION_OUTCOMES = [
  'EVALUATED',
  'ALREADY_EVALUATED',
  'NO_RATE',
  'INACTIVE',
] as const;
export type FxpEvaluationOutcome = (typeof FXP_EVALUATION_OUTCOMES)[number];

// --- Envelope and problems ---

export interface FxpPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface FxpEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: FxpPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`FXP.ERR.<code>`), `detail` is localised by the API. */
export interface FxpProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Dictionary and spot rate ---

export interface FxpDictionary {
  enums: {
    currencies: FxpCurrency[];
    peg_sources: FxpPegSource[];
    fx_sources: FxpFxSource[];
    rounding_strategies: FxpRoundingStrategy[];
    rounding_directions: FxpRoundingDirection[];
    corridor_statuses: FxpCorridorStatus[];
    breach_directions: FxpBreachDirection[];
    proposal_statuses: FxpProposalStatus[];
    margin_document_types: FxpDocumentType[];
    margin_alert_statuses: FxpAlertStatus[];
    margin_line_statuses: FxpMarginStatus[];
  };
  defaults: {
    corridor_tolerance_pct: string;
    breach_days_threshold: number;
    min_margin_percentage: string;
    override_reason_min_length: number;
    clause_template_key: string;
  };
  company_currency: string;
  permissions: {
    approve_margin_override: boolean;
  };
}

export interface FxpSpotRate {
  from: string;
  to: string;
  rate: string;
  effective_date: string;
  source: string;
  path: string;
}

// --- Rounding ---

export interface FxpPriceTier {
  from: string | number | null;
  to: string | number | null;
  strategy: FxpRoundingStrategy;
  step_value: string | number | null;
  decimal_places: number | null;
  direction: FxpRoundingDirection | null;
}

export interface FxpRoundingProfile {
  id: string;
  code: string;
  name: string;
  /** Dictionary key of the name of a shipped profile (`FXP.ROUNDING.<CODE>`). */
  name_key: string | null;
  /** A currency code or `*` for every currency. */
  currency_code: string;
  strategy: FxpRoundingStrategy;
  direction: FxpRoundingDirection;
  step_value: string | null;
  decimal_places: number | null;
  price_tiers: FxpPriceTier[];
  is_default: boolean;
  is_active: boolean;
  /** Shipped (tenant-less) profiles are read-only. */
  is_global: boolean;
  created_at: string | null;
}

export interface FxpRoundingProfilePayload {
  code: string;
  name: string;
  currency_code: string;
  strategy: FxpRoundingStrategy;
  direction: FxpRoundingDirection | null;
  step_value: number | null;
  decimal_places: number | null;
  price_tiers: FxpPriceTierPayload[];
  is_default: boolean;
  is_active: boolean;
}

export interface FxpPriceTierPayload {
  from: number | null;
  to: number | null;
  strategy: FxpRoundingStrategy;
  step_value: number | null;
  decimal_places: number | null;
  direction: FxpRoundingDirection | null;
}

/** The live rounding tester: a stored profile or the rules typed in the form. */
export interface FxpRoundingPreviewPayload {
  amount: number;
  rounding_profile_id?: string | null;
  strategy?: FxpRoundingStrategy | null;
  direction?: FxpRoundingDirection | null;
  step_value?: number | null;
  decimal_places?: number | null;
  price_tiers?: FxpPriceTierPayload[];
}

export interface FxpRoundingPreview {
  raw: string;
  rounded: string;
  delta: string;
  delta_percent: string;
  applied_strategy: FxpRoundingStrategy;
  tier_applied: boolean;
}

export interface FxpRoundingProfileFilters {
  currency?: string;
  strategy?: string;
  active?: boolean | '';
  search?: string;
  page?: number;
  per_page?: number;
}

// --- Corridor ---

export interface FxpCorridorRule {
  id: string;
  currency_price_list_id: string;
  reference_fx_rate: string;
  lower_tolerance_pct: string;
  upper_tolerance_pct: string;
  lower_bound: string;
  upper_bound: string;
  consecutive_breach_days_threshold: number;
  current_breach_streak_days: number;
  last_breach_direction: FxpBreachDirection | null;
  last_evaluated_at: string | null;
  last_evaluated_rate_date: string | null;
  last_spot_rate: string | null;
  auto_propose_recalculation: boolean;
  is_active: boolean;
}

export interface FxpCorridorPayload {
  reference_fx_rate: number;
  lower_tolerance_pct: number;
  upper_tolerance_pct: number;
  consecutive_breach_days_threshold: number;
  auto_propose_recalculation: boolean;
  is_active: boolean;
}

export interface FxpBreachProposal {
  id: string;
  currency_price_list_id: string;
  fx_corridor_rule_id: string;
  detected_spot_rate: string;
  reference_rate: string;
  deviation_pct: string;
  breach_days: number;
  status: FxpProposalStatus;
  proposed_new_fx_rate: string;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  created_at: string | null;
  price_list?: {
    id: string;
    code: string;
    name: string;
    base_currency: FxpCurrency;
    target_currency: FxpCurrency;
  };
}

export interface FxpCorridorEvaluation {
  outcome: FxpEvaluationOutcome;
  price_list_id: string;
  spot_rate: string | null;
  spot_rate_date: string | null;
  reference_fx_rate: string;
  lower_bound: string;
  upper_bound: string;
  deviation_pct: string | null;
  breach_streak_days: number;
  breach_direction: FxpBreachDirection | null;
  proposal_id: string | null;
}

export interface FxpProposalFilters {
  status?: FxpProposalStatus;
  price_list_id?: string;
  page?: number;
  per_page?: number;
}

// --- Price lists ---

export interface FxpPriceList {
  id: string;
  code: string;
  name: string;
  name_key: string | null;
  base_price_list_id: string | null;
  base_price_list_name?: string | null;
  peg_source_type: FxpPegSource;
  base_currency: FxpCurrency;
  target_currency: FxpCurrency;
  pegged_fx_rate: string;
  fx_source: FxpFxSource;
  markup_percentage: string | null;
  rounding_profile_id: string | null;
  rounding_profile?: FxpRoundingProfile | null;
  min_margin_percentage: string | null;
  fx_clause_enabled: boolean;
  fx_clause_threshold_pct: string | null;
  fx_clause_template_key: string | null;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
  last_repriced_at: string | null;
  items_count?: number;
  corridor?: FxpCorridorRule | null;
  corridor_status?: FxpCorridorStatus | null;
  pending_proposal: FxpBreachProposal | null;
  created_at: string | null;
}

export interface FxpPriceListPayload {
  code: string;
  name: string;
  peg_source_type: FxpPegSource;
  base_price_list_id: string | null;
  base_currency: FxpCurrency;
  target_currency: FxpCurrency;
  pegged_fx_rate: number;
  fx_source: FxpFxSource;
  markup_percentage: number | null;
  rounding_profile_id: string | null;
  min_margin_percentage: number | null;
  fx_clause_enabled: boolean;
  fx_clause_threshold_pct: number | null;
  fx_clause_template_key: string | null;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
}

export interface FxpPriceListFilters {
  currency?: string;
  peg_source?: string;
  corridor_status?: string;
  active?: boolean | '';
  search?: string;
  page?: number;
  per_page?: number;
}

export interface FxpClausePreview {
  title: string;
  body: string;
  rate_line: string;
  source: string;
  threshold: string;
  price_list_code: string;
}

// --- Items ---

/** The margin of an item or a document line (the margin guard evaluation). */
export interface FxpMargin {
  line_id: string | null;
  product_id: string | null;
  margin_status: FxpMarginStatus;
  currency: string;
  net_selling_price: string | null;
  purchase_cost_original: string | null;
  purchase_currency: string | null;
  spot_fx_rate: string | null;
  spot_fx_rate_date: string | null;
  spot_fx_rate_source: string | null;
  converted_purchase_cost: string | null;
  calculated_margin_pct: string | null;
  required_min_margin_pct: string | null;
  threshold_source: FxpThresholdSource | null;
  cost_basis: FxpCostBasis | null;
  reason: FxpNoMarginReason | null;
}

export interface FxpPriceListItem {
  id: string;
  currency_price_list_id: string;
  product_id: string;
  sku?: string | null;
  product_name?: string | null;
  unit_price: string;
  calculated_raw_price: string | null;
  is_manual_override: boolean;
  min_margin_override_pct: string | null;
  last_synced_fx_rate: string | null;
  last_synced_at: string | null;
  margin?: FxpMargin;
}

export interface FxpItemFilters {
  search?: string;
  overrides_only?: boolean;
  page?: number;
  per_page?: number;
}

export interface FxpItemPayload {
  product_id: string;
  unit_price: number;
  min_margin_override_pct?: number | null;
}

export interface FxpItemUpdatePayload {
  unit_price?: number;
  min_margin_override_pct?: number | null;
}

export interface FxpGeneratePayload {
  product_ids?: string[];
  overwrite_overrides?: boolean;
}

export interface FxpGenerateSummary {
  created: number;
  updated: number;
  skipped_overrides: number;
  without_base: number;
}

// --- Guided repricing ---

export interface FxpRepricePayload {
  new_fx_rate?: number | null;
  preserve_manual_overrides?: boolean;
  proposal_id?: string | null;
}

export interface FxpRepriceRow {
  item_id: string;
  product_id: string;
  sku: string | null;
  product_name: string | null;
  is_manual_override: boolean;
  action: FxpRepriceAction;
  old_price: string | null;
  new_raw_price: string | null;
  new_price: string | null;
  calculated_price: string | null;
  delta_pct: string | null;
  margin_before_pct: string | null;
  margin_after_pct: string | null;
  required_min_margin_pct: string | null;
  margin_breach_after: boolean;
}

export interface FxpRepriceSummary {
  total: number;
  auto_updated: number;
  overrides_preserved: number;
  overrides_recalculated: number;
  without_base: number;
  margin_breaches_after: number;
  average_delta_pct: string | null;
}

export interface FxpRepricePreview {
  price_list_id: string;
  currency_pair: string;
  current_fx_rate: string;
  new_fx_rate: string;
  deviation_pct: string;
  preserve_manual_overrides: boolean;
  summary: FxpRepriceSummary;
  rows: FxpRepriceRow[];
}

export interface FxpRepriceResult {
  price_list: FxpPriceList;
  price_list_id: string;
  new_fx_rate: string;
  summary: FxpRepriceSummary;
}

// --- Margin guard ---

export interface FxpMarginDocumentLine extends FxpMargin {
  alert_id: string | null;
  alert_status: FxpAlertStatus | null;
}

export interface FxpMarginDocument {
  status: FxpMarginStatus;
  blocking_alerts: number;
  lines: FxpMarginDocumentLine[];
}

export interface FxpMarginLinePayload {
  product_id: string;
  currency: string;
  unit_price: number;
  discount_percentage?: number | null;
  price_list_id?: string | null;
}

export interface FxpMarginAlert {
  id: string;
  document_type: FxpDocumentType;
  document_id: string;
  document_line_id: string | null;
  product_id: string | null;
  currency_code: string;
  selling_unit_price: string;
  purchase_cost_original: string | null;
  purchase_currency_code: string | null;
  spot_fx_rate_used: string | null;
  converted_purchase_cost: string | null;
  calculated_margin_pct: string | null;
  required_min_margin_pct: string | null;
  status: FxpAlertStatus;
  resolved_by_user_id: string | null;
  resolved_at: string | null;
  override_reason: string | null;
  created_at: string | null;
}

export interface FxpUnlockResult {
  unlocked: number;
  alerts: FxpMarginAlert[];
}

export interface FxpAlertFilters {
  document_type?: FxpDocumentType;
  document_id?: string;
  status?: FxpAlertStatus;
  page?: number;
  per_page?: number;
}

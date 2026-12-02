/** Securities, FX hedging (OIC 32 / Swiss GAAP FER 27) and group treasury (Mod 166). Amounts and rates are decimal strings. */

export interface FxEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: { current_page: number; per_page: number; total: number; last_page: number };
}

export type FxInstrumentType = 'fx_forward_outright' | 'fx_swap' | 'fx_option_collar';
export type FxHedgePurpose = 'cash_flow_hedge' | 'fair_value_hedge' | 'speculative_non_hedge';
export type FxContractStatus =
  'draft' | 'active' | 'partially_allocated' | 'settled' | 'expired' | 'cancelled';
export type FxCommercialItemType =
  'customer_invoice' | 'supplier_invoice' | 'sales_order' | 'purchase_order';
export type FxAssetClass =
  'time_deposit' | 'government_bond' | 'corporate_bond' | 'money_market_fund' | 'equity';
export type FxSecurityTransactionType =
  'buy' | 'sell' | 'coupon_receipt' | 'maturity_redemption' | 'year_end_valuation';
export type FxPoolingType = 'physical_zero_balancing' | 'target_balancing' | 'notional_pooling';
export type FxDayCount = 'act_360' | 'act_365' | 'thirty_360';
export type FxPoolStatus = 'draft' | 'active' | 'suspended' | 'closed';
export type FxSafeHarbourStatus = 'compliant' | 'breach' | 'not_applicable' | 'missing_rate';
export type FxSafeHarbourDirection = 'loan_from_related' | 'advance_to_related';
export type FxSafeHarbourEnforcement = 'warn' | 'block';
export type FxHedgeRatioStatus =
  'no_exposure' | 'under_hedged' | 'within_policy' | 'over_hedged' | 'reporting_currency';

export interface FxOptions {
  instrument_types: FxInstrumentType[];
  hedge_purposes: FxHedgePurpose[];
  contract_statuses: FxContractStatus[];
  commercial_item_types: FxCommercialItemType[];
  asset_classes: FxAssetClass[];
  security_transaction_types: FxSecurityTransactionType[];
  coupon_frequencies: string[];
  pooling_types: FxPoolingType[];
  day_count_conventions: FxDayCount[];
  safe_harbour_directions: FxSafeHarbourDirection[];
  safe_harbour_enforcements: FxSafeHarbourEnforcement[];
  financing_categories: string[];
  rate_sources: string[];
  account_roles: string[];
  currencies: string[];
  sensitivity_presets: string[];
  hedge_policy: { min_ratio: string; max_ratio: string };
  effectiveness_corridor: { low: string; high: string };
}

export interface FxExposureRow {
  month: string;
  bank_balance: string;
  receivables: string;
  sales_orders: string;
  payables: string;
  purchase_orders: string;
  net_exposure: string;
  forward_coverage: string;
  uncovered_exposure: string;
  hedge_ratio: string | null;
  status: FxHedgeRatioStatus;
}

export interface FxExposureBlock {
  is_reporting: boolean;
  rows: FxExposureRow[];
  totals: FxExposureRow;
  to_reporting_rate: string | null;
}

export interface FxExposureAlert {
  currency: string;
  month: string;
  status: FxHedgeRatioStatus;
  hedge_ratio: string | null;
  net_exposure: string;
  uncovered_exposure: string;
}

export interface FxExposureMatrix {
  as_of: string;
  reporting_currency: string;
  months: string[];
  currencies: Record<string, FxExposureBlock>;
  summary: {
    net_exposure_reporting: string;
    forward_coverage_reporting: string;
    uncovered_exposure_reporting: string;
    hedge_ratio_overall: string | null;
    currencies_without_rate: string[];
  };
  policy: { min_ratio: string; max_ratio: string };
  alerts: FxExposureAlert[];
}

export interface FxSensitivityCurrency {
  shock_percent: string;
  unhedged_pnl: string;
  hedged_pnl: string;
  hedge_effect: string;
  margin_impact_unhedged: string;
  margin_impact_hedged: string;
}

export interface FxSensitivityResult {
  as_of: string;
  reporting_currency: string;
  shocks: Record<string, string>;
  presets: string[];
  currencies: Record<string, FxSensitivityCurrency>;
  totals: {
    unhedged_pnl: string;
    hedged_pnl: string;
    hedge_effect: string;
    margin_impact_unhedged: string;
    margin_impact_hedged: string;
    gross_margin_base: string;
    margin_percent_unhedged: string | null;
    margin_percent_hedged: string | null;
    variance_hedged_vs_unhedged: string;
  };
}

export interface FxContract {
  id: string;
  company_id: string | null;
  contract_code: string;
  bank_counterparty_id: string | null;
  bank_counterparty_name: string | null;
  instrument_type: FxInstrumentType;
  hedge_purpose: FxHedgePurpose;
  buy_currency: string;
  sell_currency: string;
  notional_amount: string;
  forward_strike_rate: string;
  spot_rate_at_inception: string | null;
  swap_points: string;
  option_cap_rate: string | null;
  option_floor_rate: string | null;
  trade_date: string;
  value_date: string;
  maturity_date: string;
  status: FxContractStatus;
  jurisdiction: string;
  reporting_currency: string;
  hedged_item_description: string | null;
  hedge_documentation: string | null;
  allocated_notional: string;
  settled_notional: string;
  mark_to_market_fair_value: string;
  carrying_amount: string;
  last_mtm_valuation_date: string | null;
  effective_portion_mtm: string;
  ineffective_portion_mtm: string;
  allocated_percentage: number;
  remaining_notional: string;
}

export interface FxContractPayload {
  contract_code?: string | null;
  bank_counterparty_name?: string | null;
  instrument_type: FxInstrumentType;
  hedge_purpose: FxHedgePurpose;
  buy_currency: string;
  sell_currency: string;
  notional_amount: string;
  forward_strike_rate?: string | null;
  spot_rate_at_inception?: string | null;
  swap_points?: string | null;
  option_cap_rate?: string | null;
  option_floor_rate?: string | null;
  trade_date: string;
  value_date: string;
  maturity_date: string;
  hedged_item_description?: string | null;
  hedge_documentation?: string | null;
}

export interface FxAllocation {
  id: string;
  contract_id: string;
  item_type: FxCommercialItemType;
  item_id: string;
  item_reference: string | null;
  item_currency: string;
  item_due_date: string | null;
  allocated_amount: string;
  allocated_notional: string;
  locked_rate: string;
  status: 'open' | 'settled' | 'cancelled';
  settled_amount: string;
  settlement_date: string | null;
  settlement_spot_rate: string | null;
  hedged_value_reporting: string | null;
  unhedged_value_reporting: string | null;
  realized_result: string | null;
}

export interface FxValuation {
  id: string;
  contract_id: string;
  valuation_date: string;
  spot_rate: string;
  forward_rate: string;
  discount_factor: string;
  fair_value_sell_currency: string;
  fair_value: string;
  carrying_amount: string;
  hypothetical_fair_value: string;
  effective_portion: string;
  ineffective_portion: string;
  offset_ratio: string | null;
  within_corridor: boolean | null;
  market_observable: boolean;
  hierarchy_level: string;
  reporting_currency: string;
}

export interface FxEntryLine {
  role: string;
  debit: string;
  credit: string;
  description: string;
}

export interface FxAccountingEntry {
  id: string;
  contract_id: string;
  allocation_id: string | null;
  event_type: 'valuation' | 'settlement' | 'recycling';
  entry_date: string;
  standard: string;
  jurisdiction: string;
  description: string;
  lines: FxEntryLine[];
  total_amount: string;
  status: 'proposed' | 'posted';
  journal_entry_id: string | null;
  posted_at: string | null;
}

export interface FxMtmResult {
  contract: FxContract;
  valuation: FxValuation;
  entry: FxAccountingEntry | null;
  effectiveness: { offset_ratio: string | null; within_corridor: boolean | null };
}

export interface FxSettleResult {
  contract: FxContract;
  allocation: FxAllocation | null;
  result: Record<string, string>;
  entries: FxAccountingEntry[];
}

export interface FxHolding {
  id: string;
  custody_bank_account_id: string | null;
  isin_code: string;
  security_name: string;
  issuer_name: string | null;
  currency: string;
  asset_class: FxAssetClass;
  quantity_nominal: string;
  average_purchase_price: string;
  current_market_price: string;
  price_date: string | null;
  accrued_coupon_rateo: string;
  coupon_rate: string | null;
  coupon_frequency: string;
  purchase_date: string | null;
  maturity_date: string | null;
  unrealized_pnl: string;
  realized_pnl: string;
  income_received: string;
  status: string;
  market_value: string;
}

export interface FxHoldingPayload {
  isin_code: string;
  security_name: string;
  issuer_name?: string | null;
  currency: string;
  asset_class: FxAssetClass;
  coupon_rate?: string | null;
  coupon_frequency?: string | null;
  purchase_date?: string | null;
  maturity_date?: string | null;
  custody_bank_account_id?: string | null;
}

export interface FxSecurityTransaction {
  id: string;
  holding_id: string;
  transaction_type: FxSecurityTransactionType;
  trade_date: string;
  quantity: string;
  price: string;
  gross_amount: string;
  fees: string;
  accrued_interest: string;
  withholding_tax: string;
  net_amount: string;
  realized_pnl: string;
  notes: string | null;
}

export interface FxTransactionPayload {
  transaction_type: FxSecurityTransactionType;
  trade_date: string;
  quantity?: string | null;
  price?: string | null;
  amount?: string | null;
  fees?: string | null;
  accrued_interest?: string | null;
  withholding_tax?: string | null;
  notes?: string | null;
}

export interface FxSecuritiesBucket {
  positions: number;
  market_value: string;
  accrued_rateo: string;
  cost: string;
  unrealized_pnl: string;
  realized_pnl: string;
  annual_income: string;
  income_received: string;
  yield_percent: string | null;
}

export interface FxSecuritiesOverview {
  as_of: string;
  reporting_currency: string;
  positions: number;
  totals: Omit<FxSecuritiesBucket, 'positions'> & { total_value: string };
  by_currency: Record<string, FxSecuritiesBucket>;
  by_asset_class: Record<string, FxSecuritiesBucket>;
  currencies_without_rate: string[];
}

export interface FxRateRule {
  reference_rate: string;
  reference_rate_percent: string;
  spread_bps: number;
  floor_percent?: string;
}

export interface FxCashPool {
  id: string;
  group_holding_company_id: string;
  pool_code: string;
  pool_name: string;
  currency: string;
  header_master_account_id: string;
  pooling_type: FxPoolingType;
  target_balance_amount: string;
  intercompany_lending_rate_rule: FxRateRule;
  intercompany_borrowing_rate_rule: FxRateRule;
  day_count_convention: FxDayCount;
  safe_harbour_enforcement: FxSafeHarbourEnforcement;
  status: FxPoolStatus;
  lending_rate: string;
  borrowing_rate: string;
}

export interface FxCashPoolPayload {
  pool_code?: string | null;
  pool_name: string;
  group_holding_company_id: string;
  currency: string;
  header_master_account_id: string;
  pooling_type: FxPoolingType;
  target_balance_amount?: string | null;
  day_count_convention?: FxDayCount;
  safe_harbour_enforcement?: FxSafeHarbourEnforcement;
  intercompany_lending_rate_rule: FxRateRule;
  intercompany_borrowing_rate_rule: FxRateRule;
}

export interface FxParticipantPayload {
  subsidiary_company_id: string;
  subsidiary_bank_account_id: string;
  intercompany_current_account_id?: string | null;
  jurisdiction?: string | null;
  target_floor?: string | null;
  target_ceiling?: string | null;
}

export interface FxSafeHarbourVerdict {
  status: FxSafeHarbourStatus;
  applied_rate: string;
  reference_rate: string | null;
  delta: string | null;
  hidden_distribution_base: string;
  withholding_tax_rate: string;
  withholding_tax_amount: string;
  withholding_tax_grossed_up: string;
  message_code: string;
  circular_reference: string | null;
}

export interface FxSafeHarbourBadge {
  status: FxSafeHarbourStatus;
  lending: FxSafeHarbourVerdict | null;
  borrowing: FxSafeHarbourVerdict | null;
}

export interface FxTreeParticipant {
  participant_id: string;
  company_id: string;
  company_name: string | null;
  jurisdiction: string;
  bank_account_id: string;
  iban: string | null;
  bank_name: string | null;
  balance: string;
  intercompany_balance: string;
  target_floor: string | null;
  target_ceiling: string | null;
  is_active: boolean;
  safe_harbour: FxSafeHarbourBadge;
}

export interface FxPoolTree {
  pool: {
    id: string;
    pool_code: string;
    pool_name: string;
    currency: string;
    status: FxPoolStatus;
    pooling_type: FxPoolingType;
    target_balance_amount: string;
    day_count_convention: FxDayCount;
    safe_harbour_enforcement: FxSafeHarbourEnforcement;
    lending_rate: string;
    borrowing_rate: string;
  };
  as_of: string;
  root: {
    company_id: string;
    company_name: string | null;
    jurisdiction: string | null;
    bank_account_id: string;
    iban: string | null;
    bank_name: string | null;
    balance: string;
    children: FxTreeParticipant[];
  };
  totals: { participants_balance: string; pool_balance: string; safe_harbour_breaches: number };
}

export interface FxSweepTransfer {
  participant_id: string;
  account_iban: string | null;
  balance_before: string;
  transfer_amount: string;
  balance_after: string;
  direction: string;
  is_virtual: boolean;
  intercompany_balance_before: string;
  intercompany_movement: string;
  intercompany_balance_after: string;
  applied_rate: string | null;
  daily_interest: string;
  safe_harbour_status: FxSafeHarbourStatus;
  safe_harbour: FxSafeHarbourVerdict | null;
}

export interface FxSweepResult {
  run_id: string | null;
  pool_id: string;
  sweep_date: string;
  simulated: boolean;
  status: string;
  pooling_type: FxPoolingType;
  currency: string;
  transfers: FxSweepTransfer[];
  totals: {
    upstream_total: string;
    downstream_total: string;
    net_to_master: string;
    master_balance_before: string;
    master_balance_after: string;
    daily_interest_net: string;
  };
  safe_harbour_breaches: number;
}

export interface FxSweepRow {
  id: string;
  participant_id: string;
  sweep_date: string;
  status: string;
  direction: string;
  is_virtual: boolean;
  balance_before: string;
  transfer_amount: string;
  balance_after: string;
  applied_rate: string | null;
  safe_harbour_status: string;
}

export interface FxScalarInterval {
  from: string;
  to: string;
  days: number;
  balance: string;
  numbers: string;
  side: 'credit' | 'debit' | 'none';
}

export interface FxScalarStatement {
  pool_id: string;
  participant_id: string;
  period_start: string;
  period_end: string;
  currency: string;
  day_count_convention: FxDayCount;
  credit_rate: string;
  debit_rate: string;
  opening_balance: string;
  movements: {
    value_date: string;
    movement_amount: string;
    balance_after: string;
    entry_type: string;
  }[];
  intervals: FxScalarInterval[];
  creditor_numbers: string;
  debtor_numbers: string;
  credit_interest: string;
  debit_interest: string;
  net_interest: string;
  closing_balance: string;
}

export interface FxLiquidationLine {
  participant_id: string;
  note_type: 'credit_note' | 'debit_note';
  note_number: string;
  creditor_numbers: string;
  debtor_numbers: string;
  credit_rate: string;
  debit_rate: string;
  credit_interest: string;
  debit_interest: string;
  net_interest: string;
  withholding_tax: { rate_percent: string; amount: string; basis_code: string };
  safe_harbour_status: FxSafeHarbourStatus;
  safe_harbour: Record<string, FxSafeHarbourVerdict>;
}

export interface FxLiquidationResult {
  liquidation_id: string | null;
  journal_entry_id: string | null;
  pool_id: string;
  year: number;
  quarter: number;
  period_start: string;
  period_end: string;
  simulated: boolean;
  status: string;
  currency: string;
  lines: FxLiquidationLine[];
  totals: { credit_interest: string; debit_interest: string; net_interest: string };
  safe_harbour_breaches: number;
}

export interface FxSafeHarbourRate {
  id: string;
  fiscal_year: number;
  currency: string;
  direction: FxSafeHarbourDirection;
  category: string;
  min_lending_rate: string | null;
  max_borrowing_rate: string | null;
  circular_reference: string | null;
  notes: string | null;
  tenant_id: string | null;
}

export interface FxSafeHarbourRatePayload {
  fiscal_year: number;
  currency: string;
  direction: FxSafeHarbourDirection;
  category?: string | null;
  min_lending_rate?: string | null;
  max_borrowing_rate?: string | null;
  circular_reference?: string | null;
}

export interface FxFinding {
  id: string;
  subject_type: string;
  subject_id: string;
  rule: string;
  status: string;
  applied_rate: string | null;
  reference_rate: string | null;
  delta: string | null;
  hidden_distribution_base: string;
  withholding_tax_amount: string;
  blocked: boolean | null;
  created_at: string | null;
}

export interface FxComplianceReport {
  year: number;
  jurisdiction: string;
  standard: string;
  reporting_currency: string;
  disclosure: Record<string, unknown>;
  safe_harbour: {
    breaches: number;
    missing_rates: number;
    blocked: number;
    withholding_tax_at_risk: string;
    rates: {
      currency: string;
      direction: string;
      category: string;
      min_lending_rate: string | null;
      max_borrowing_rate: string | null;
      circular_reference: string | null;
    }[];
  };
}

export interface FxAccountMapping {
  role: string;
  statement_reference: string | null;
  suggested_code: string | null;
  label_key: string | null;
  account_id: string | null;
  account_code: string | null;
  account_name: string | null;
}

export interface FxMarketRate {
  id: string;
  rate_date: string;
  base_currency: string;
  quote_currency: string;
  tenor_days: number;
  rate: string;
  swap_points: string;
  source: string;
  is_manual: boolean;
}

/** DTOs of the `FX_MARKET_RATES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface MarketRate {
  id?: string;
  rate_date?: string;
  base_currency?: string;
  quote_currency?: string;
  tenor_days?: number;
  rate?: number;
  swap_points?: number;
  source?: string;
  is_manual?: boolean;
  tenant_id?: string | null;
}

export interface CreateMarketRateRequest {
  rate_date: string;
  base_currency: string;
  quote_currency: string;
  rate: number | string;
  tenor_days?: number;
  swap_points?: number | string;
}

export interface ImportMarketRatesRequest {
  source: 'ecb' | 'snb';
  rate_date: string;
  quotes: unknown;
}

export interface CashPool {
  id?: string;
  group_holding_company_id?: string;
  pool_code?: string;
  pool_name?: string;
  currency?: string;
  header_master_account_id?: string;
  pooling_type?: string;
  target_balance_amount?: number;
  intercompany_lending_rate_rule?: RateRule;
  intercompany_borrowing_rate_rule?: RateRule;
  day_count_convention?: string;
  quarter_liquidation_schedule?: unknown | null;
  safe_harbour_enforcement?: string;
  status?: string;
  created_at?: string | null;
  lending_rate?: number;
  borrowing_rate?: number;
}

export interface RateRule {
  reference_rate?: string;
  reference_rate_percent?: number;
  spread_bps?: number;
  floor_percent?: number | null;
}

export interface CashPoolDetail {
  pool: CashPool;
  participants: Participant[];
}

export interface Participant {
  id?: string;
  pool_id?: string;
  subsidiary_company_id?: string;
  subsidiary_bank_account_id?: string;
  intercompany_current_account_id?: string | null;
  jurisdiction?: string;
  target_floor?: number | null;
  target_ceiling?: number | null;
  is_active?: boolean;
}

export interface Liquidation {
  id?: string;
  pool_id?: string;
  fiscal_year?: number;
  quarter?: number;
  period_start?: string;
  period_end?: string;
  status?: string;
  total_credit_interest?: number;
  total_debit_interest?: number;
  safe_harbour_breaches?: number;
  journal_entry_id?: string | null;
  posted_at?: string | null;
  lines?: LiquidationLine[];
}

export interface LiquidationLine {
  id?: string;
  participant_id?: string;
  note_type?: string;
  note_number?: string;
  creditor_numbers?: number;
  debtor_numbers?: number;
  credit_rate?: number;
  debit_rate?: number;
  credit_interest?: number;
  debit_interest?: number;
  net_interest?: number;
  withholding_tax_amount?: number;
  safe_harbour_status?: string;
  safe_harbour_detail?: unknown | null;
}

export interface UpdateCashPoolRequest {
  pool_code?: string;
  pool_name: string;
  group_holding_company_id: string;
  currency: string;
  header_master_account_id: string;
  pooling_type: 'physical_zero_balancing' | 'target_balancing' | 'notional_pooling';
  target_balance_amount?: number | string;
  day_count_convention?: 'act_360' | 'act_365' | 'thirty_360';
  safe_harbour_enforcement?: 'warn' | 'block';
  intercompany_lending_rate_rule?: unknown;
  intercompany_borrowing_rate_rule?: unknown;
}

export interface UpdateCashPoolParticipantRequest {
  intercompany_current_account_id?: string;
  jurisdiction?: string;
  target_floor?: number | string;
  target_ceiling?: number | string;
  is_active?: boolean;
}

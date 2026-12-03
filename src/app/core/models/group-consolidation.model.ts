/** Wire models of the multi-company, multi-currency group consolidation (Mod 383): perimeters, ownership tree, translation, eliminations and statements. */

export type ConsStandard = 'oic_17' | 'swiss_gaap_fer_30' | 'ifrs_10';
export type ConsStatus = 'draft' | 'translated' | 'eliminated' | 'finalized';
export type ConsMethod = 'full_100' | 'proportional' | 'equity_method';
export type ConsNature = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type ConsPhase =
  | 'phase_1_reciprocal'
  | 'phase_1_in_transit_fx'
  | 'phase_2_upi_inventory'
  | 'phase_2_upi_fixed_assets'
  | 'phase_2_deferred_tax'
  | 'phase_3_equity_investment'
  | 'phase_3_goodwill_amortization'
  | 'phase_3_minority_interest'
  | 'gaap_adjustment';
export type ConsIcTag =
  | 'ic_receivable'
  | 'ic_payable'
  | 'ic_loan_receivable'
  | 'ic_loan_payable'
  | 'ic_interest_income'
  | 'ic_interest_expense'
  | 'ic_revenue'
  | 'ic_purchase'
  | 'ic_dividend_income'
  | 'ic_dividend_paid'
  | 'ic_in_transit';
export type ConsRateType = 'closing' | 'average' | 'historical' | 'opening';
export type ConsLotKind = 'inventory' | 'fixed_asset';
export type ConsGoodwillPolicy = 'amortize' | 'impairment_only';
export type ConsSeverity = 'error' | 'warning' | 'info';
export type ConsReconStatus = 'matched' | 'within_tolerance' | 'in_transit' | 'variance';
export type ConsPackageSource = 'internal' | 'csv' | 'xlsx' | 'json';
export type ConsLotSource = 'manual' | 'wms' | 'intercompany' | 'import';
export type ConsExportFormat = 'xlsx' | 'xbrl';

export interface ConsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ConsPaged<T> extends ConsEnvelope<T[]> {
  meta: { current_page: number; per_page: number; total: number; last_page: number };
}

export interface ConsOption {
  value: string;
  label_key: string;
}

export interface ConsCompany {
  tenant_id: string;
  name: string;
  country: string;
  currency: string;
}

export interface ConsDictionary {
  standards: ConsOption[];
  currencies: string[];
  node_currencies: string[];
  methods: ConsOption[];
  natures: ConsOption[];
  phases: ConsOption[];
  statuses: ConsOption[];
  ic_tags: ConsOption[];
  rate_types: ConsOption[];
  lot_kinds: ConsOption[];
  goodwill_policies: ConsOption[];
  sections: ConsOption[];
  countries: string[];
  companies: ConsCompany[];
}

export interface ConsPerimeter {
  id: string;
  code: string;
  name: string;
  holding_tenant_id: string;
  presentation_currency: string;
  accounting_standard: ConsStandard;
  fiscal_year: number;
  period_start: string;
  period_end: string;
  status: ConsStatus;
  fx_tolerance: string;
  in_transit_tolerance: string;
  nodes_count: number;
  executed_at: string | null;
  finalized_at: string | null;
  created_at: string | null;
}

export interface ConsPerimeterPayload {
  code: string;
  name: string;
  holding_tenant_id: string;
  presentation_currency: string;
  accounting_standard: ConsStandard;
  fiscal_year: number;
  period_start: string;
  period_end: string;
  fx_tolerance: string;
  in_transit_tolerance: string;
}

export interface ConsNode {
  id: string;
  perimeter_id: string;
  parent_node_id: string | null;
  code: string;
  name: string;
  company_tenant_id: string | null;
  is_external: boolean;
  country: string;
  functional_currency: string;
  direct_ownership_pct: string;
  effective_ownership_pct: string;
  nci_pct: string;
  consolidation_method: ConsMethod;
  acquisition_date: string | null;
  acquisition_cost: string;
  net_equity_at_acquisition: string;
  fair_value_stepup: string;
  goodwill_policy: ConsGoodwillPolicy;
  goodwill_amortization_years: number | null;
  tax_rate_pct: string;
  has_package: boolean;
  package_source: ConsPackageSource | null;
  package_balanced: boolean | null;
}

export interface ConsNodePayload {
  parent_node_id: string | null;
  code: string;
  name: string;
  company_tenant_id: string | null;
  country: string;
  functional_currency: string;
  direct_ownership_pct: string;
  consolidation_method: ConsMethod;
  acquisition_date: string | null;
  acquisition_cost: string;
  net_equity_at_acquisition: string;
  fair_value_stepup: string;
  goodwill_policy: ConsGoodwillPolicy;
  goodwill_amortization_years: number | null;
  tax_rate_pct: string;
}

export interface ConsTreeNode extends ConsNode {
  children: ConsTreeNode[];
}

export interface ConsTreeIssue {
  code: string;
  node_id: string | null;
  params?: Record<string, string | number>;
}

export interface ConsTreeResponse extends ConsEnvelope<ConsTreeNode[]> {
  meta: { valid: boolean; issues: ConsTreeIssue[] };
}

export interface ConsFxRate {
  node_id: string | null;
  currency: string;
  rate_type: ConsRateType;
  rate: string;
  rate_date: string | null;
}

export interface ConsPackageLine {
  id: string;
  account_code: string;
  account_name: string;
  group_account_code: string | null;
  nature: ConsNature;
  debit: string;
  credit: string;
  balance: string;
  opening_balance: string | null;
  counterparty_node_id: string | null;
  ic_tag: ConsIcTag | null;
}

export interface ConsPackage {
  id: string;
  node_id: string;
  source: ConsPackageSource;
  currency: string;
  imported_at: string;
  lines_count: number;
  total_debit: string;
  total_credit: string;
  is_balanced: boolean;
  lines: ConsPackageLine[];
}

export interface ConsMapping {
  node_id: string | null;
  source_account_code: string;
  group_account_code: string;
  ic_tag: ConsIcTag | null;
  counterparty_node_id: string | null;
}

export interface ConsCoaAccount {
  code: string;
  label_key: string;
  nature: ConsNature;
  section: string;
  cash_flow_class: string | null;
  reserved: string | null;
}

export interface ConsCoaPreset {
  standard: ConsStandard;
  accounts: ConsCoaAccount[];
}

export interface ConsCheck {
  code: string;
  severity: ConsSeverity;
  ok: boolean;
  node_id: string | null;
  params: Record<string, string | number>;
}

export interface ConsValidation {
  ready: boolean;
  checks: ConsCheck[];
}

export interface ConsExecutionResult {
  perimeter: ConsPerimeter;
  journals_count: number;
  totals: { upi: string; dta: string; goodwill: string; nci: string; cta: string };
  warnings: { code: string; params?: Record<string, string | number> }[];
}

export interface ConsTranslationLine {
  account_code: string;
  nature: ConsNature;
  local_balance: string;
  rate_type_applied: ConsRateType;
  rate: string;
  translated_balance: string;
}

export interface ConsTranslation {
  node_id: string;
  node_name: string;
  local_currency: string;
  presentation_currency: string;
  closing_rate: string;
  average_rate: string;
  historical_rate: string | null;
  opening_rate: string | null;
  assets_translated: string;
  liabilities_translated: string;
  equity_translated: string;
  net_income_translated: string;
  net_assets_closing: string;
  cta: string;
  lines?: ConsTranslationLine[];
}

export interface ConsJournal {
  id: string;
  number: string;
  phase: ConsPhase;
  description: string;
  description_key: string | null;
  is_automatic: boolean;
  rationale: string | null;
  total_debit: string;
  total_credit: string;
  lines_count: number;
  created_at: string | null;
  lines?: ConsJournalLine[];
}

export interface ConsJournalLine {
  id: string;
  line_no: number;
  account_code: string;
  account_name: string;
  node_id: string | null;
  counterparty_node_id: string | null;
  debit: string;
  credit: string;
  fx_rate: string | null;
  formula: string | null;
  source_ref: string | null;
  is_variance: boolean;
}

export interface ConsManualJournalPayload {
  description: string;
  rationale: string;
  lines: { account_code: string; node_id: string | null; debit: string; credit: string }[];
}

export interface ConsReconPair {
  kind: ConsIcTag;
  node_a_id: string;
  node_b_id: string;
  node_a_name: string;
  node_b_name: string;
  amount_a: string;
  amount_b: string;
  difference: string;
  in_transit: string;
  fx_difference: string;
  residual: string;
  status: ConsReconStatus;
}

export interface ConsReconciliation {
  pairs: ConsReconPair[];
  summary: {
    pairs: number;
    matched: number;
    within_tolerance: number;
    in_transit: number;
    variances: number;
    total_variance: string;
  };
}

export interface ConsLot {
  id: string;
  kind: ConsLotKind;
  source: ConsLotSource;
  seller_node_id: string;
  buyer_node_id: string;
  seller_name: string;
  buyer_name: string;
  item_reference: string;
  lot_reference: string | null;
  original_quantity: string;
  remaining_quantity: string;
  unit_transfer_price: string;
  remaining_value: string;
  seller_carrying_value: string | null;
  seller_margin_pct: string;
  useful_life_years: number | null;
  years_elapsed: string | null;
  buyer_tax_rate_pct: string;
  upi_amount: string;
  dta_amount: string;
  depreciation_adjustment: string;
}

export interface ConsLotPayload {
  kind: ConsLotKind;
  seller_node_id: string;
  buyer_node_id: string;
  item_reference: string;
  lot_reference: string | null;
  original_quantity: string;
  remaining_quantity: string;
  unit_transfer_price: string;
  remaining_value: string | null;
  seller_margin_pct: string;
  seller_carrying_value: string | null;
  useful_life_years: number | null;
  years_elapsed: string | null;
  buyer_tax_rate_pct: string;
}

export interface ConsLotCalculation {
  items: ConsLot[];
  totals: {
    upi: string;
    dta: string;
    inventory_upi: string;
    fixed_asset_upi: string;
    depreciation_adjustment: string;
  };
}

export interface ConsGoodwillRow {
  fiscal_year: number;
  opening: string;
  amortization: string;
  impairment: string;
  accumulated_amortization: string;
  net_book_value: string;
}

export interface ConsGoodwill {
  node_id: string;
  node_name: string;
  method: ConsMethod;
  goodwill_policy: ConsGoodwillPolicy;
  years: number | null;
  initial_difference: string;
  kind: 'goodwill' | 'badwill' | 'none';
  fair_value_stepup: string;
  rows: ConsGoodwillRow[];
}

export type ConsColumnType =
  'entity' | 'aggregate' | 'gaap' | 'phase_1' | 'phase_2' | 'phase_3' | 'final';

export interface ConsMatrixColumn {
  key: string;
  type: ConsColumnType;
  node_id?: string;
  label?: string;
  currency?: string;
  share_pct?: string;
}

export interface ConsMatrixRow {
  account_code: string;
  account_name: string;
  label_key: string | null;
  nature: ConsNature;
  section: string;
  cells: Record<string, string>;
}

export interface ConsMatrix {
  columns: ConsMatrixColumn[];
  rows: ConsMatrixRow[];
  totals: Record<string, string>;
}

export interface ConsCellEntry {
  journal_id: string;
  number: string;
  phase: ConsPhase;
  description: string;
  line_id: string;
  node_id: string | null;
  debit: string;
  credit: string;
  fx_rate: string | null;
  formula: string | null;
  source_ref: string | null;
}

export interface ConsCellDetail {
  account_code: string;
  column: string;
  amount: string;
  entries: ConsCellEntry[];
  translation: {
    local_balance: string;
    local_currency: string;
    rate_type_applied: ConsRateType;
    rate: string;
    translated_balance: string;
  } | null;
}

export interface ConsStatementRow {
  key: string;
  label_key: string | null;
  label: string | null;
  account_code: string | null;
  level: number;
  kind: 'line' | 'subtotal' | 'total';
  amount: string;
}

export interface ConsEquityColumn {
  key: string;
  label_key: string;
}

export interface ConsEquityRow {
  key: string;
  label_key: string;
  cells: Record<string, string>;
  total: string;
}

export interface ConsStatements {
  balance_sheet: {
    rows: ConsStatementRow[];
    total_assets: string;
    total_liabilities_equity: string;
    is_balanced: boolean;
  };
  income_statement: {
    rows: ConsStatementRow[];
    net_income: string;
    net_income_nci: string;
    net_income_group: string;
  };
  cash_flow: {
    available: boolean;
    reason_key: string | null;
    rows: ConsStatementRow[];
    opening_cash: string;
    closing_cash: string;
    net_change: string;
  };
  equity_changes: { columns: ConsEquityColumn[]; rows: ConsEquityRow[] };
}

export interface ConsAuditEvent {
  id: string;
  action: string;
  user_id: string | null;
  user_name: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

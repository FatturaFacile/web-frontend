// Mod 210 - Universal bank statement import engine: wire models of `/treasury/bank-statements`,
// `/treasury/bank-import-profiles`, `/treasury/bank-regex-rules` and `/treasury/bank-import-batches`.

// --- Enumerations (the labels are `BANK_IMPORT.V.<ENUM>.<value>`) ---

export const BSI_FILE_FORMATS = ['mt940', 'mt942', 'bai2', 'ofx', 'qif', 'csv', 'xlsx'] as const;
export type BsiFileFormat = (typeof BSI_FILE_FORMATS)[number];

export const BSI_PROVIDER_TYPES = ['bank', 'credit_card', 'fintech', 'psp'] as const;
export type BsiProviderType = (typeof BSI_PROVIDER_TYPES)[number];

export const BSI_AMOUNT_MODES = ['single_signed', 'separate_debit_credit', 'sign_column'] as const;
export type BsiAmountMode = (typeof BSI_AMOUNT_MODES)[number];

export const BSI_MATCH_FIELDS = [
  'description',
  'reference',
  'counterparty_name',
  'counterparty_iban',
  'any',
] as const;
export type BsiMatchField = (typeof BSI_MATCH_FIELDS)[number];

export const BSI_ACTION_TYPES = [
  'extract_invoice_ref',
  'extract_qr_scor_ref',
  'extract_customer_code',
  'direct_gl_posting',
  'extract_bank_fee',
  'fx_difference',
  'ignore_line',
] as const;
export type BsiActionType = (typeof BSI_ACTION_TYPES)[number];

export const BSI_POSTING_MODES = ['reconciliation_queue', 'direct_gl', 'ignored'] as const;
export type BsiPostingMode = (typeof BSI_POSTING_MODES)[number];

export const BSI_RECON_STATUSES = [
  'pending',
  'auto_matched',
  'manually_matched',
  'posted_direct',
  'ignored',
] as const;
export type BsiReconStatus = (typeof BSI_RECON_STATUSES)[number];

export const BSI_BATCH_STATUSES = [
  'imported',
  'partially_imported',
  'failed',
  'reconciled',
] as const;
export type BsiBatchStatus = (typeof BSI_BATCH_STATUSES)[number];

export const BSI_BALANCE_STATUSES = ['verified', 'mismatch', 'not_verifiable'] as const;
export type BsiBalanceStatus = (typeof BSI_BALANCE_STATUSES)[number];

export const BSI_FEE_MODES = ['net_in_amount', 'gross_in_amount'] as const;
export type BsiFeeMode = (typeof BSI_FEE_MODES)[number];

export const BSI_DIRECTIONS = ['credit', 'debit', 'any'] as const;
export type BsiDirection = (typeof BSI_DIRECTIONS)[number];

export const BSI_ENCODINGS = ['auto', 'UTF-8', 'ISO-8859-1', 'Windows-1252'] as const;
export type BsiEncoding = (typeof BSI_ENCODINGS)[number];

/** Statement fields a spreadsheet column can be mapped to. */
export const BSI_STATEMENT_FIELDS = [
  'booking_date',
  'value_date',
  'amount',
  'debit_amount',
  'credit_amount',
  'sign',
  'currency',
  'description',
  'reference',
  'counterparty_name',
  'counterparty_iban',
  'fee_amount',
  'original_amount',
  'original_currency',
  'exchange_rate',
] as const;
export type BsiStatementField = (typeof BSI_STATEMENT_FIELDS)[number];

/** Identifiers of the number format presets of the meta (`BANK_IMPORT.V.NUMBER_FORMAT.<id>`). */
export type BsiNumberFormatId = 'swiss' | 'european' | 'us' | 'plain_comma' | 'plain_dot';

// --- Envelope and problems ---

export interface BsiPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface BsiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: BsiPageMeta;
}

export interface BsiPaged<T> extends BsiEnvelope<T[]> {
  meta: BsiPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`BANK_IMPORT.ERR.<code>`), `context` carries the placeholders. */
export interface BsiProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Meta ---

export interface BsiNumberFormat {
  id: BsiNumberFormatId | string;
  decimal_separator: string;
  thousands_separator: string | null;
}

export interface BsiMeta {
  file_formats: string[];
  provider_types: string[];
  amount_modes: string[];
  match_fields: string[];
  action_types: string[];
  posting_modes: string[];
  reconciliation_statuses: string[];
  batch_statuses: string[];
  balance_statuses: string[];
  statement_fields: string[];
  encodings: string[];
  delimiters: string[];
  date_formats: string[];
  number_formats: BsiNumberFormat[];
  extensions: string[];
  max_file_kb: number;
  regex?: { max_pattern_length: number; flags: string; max_samples: number };
}

// --- Parser config and profiles ---

/** Values of a column mapping: the header title(s) (`Header A|Header B`) or the zero based column index. */
export type BsiColumnMappings = Partial<Record<BsiStatementField, string | number>>;

export interface BsiSignValues {
  credit: string[];
  debit: string[];
}

export interface BsiParserConfig {
  encoding?: string | null;
  delimiter?: string | null;
  enclosure?: string | null;
  escape?: string | null;
  header_row_index?: number | null;
  skip_footer_rows?: number | null;
  date_format?: string | null;
  decimal_separator?: string | null;
  thousands_separator?: string | null;
  amount_mode?: BsiAmountMode | null;
  column_mappings?: BsiColumnMappings | null;
  sign_values?: BsiSignValues | null;
  fee_mode?: BsiFeeMode | null;
  currency?: string | null;
  opening_balance_cell?: string | null;
  closing_balance_cell?: string | null;
  sheet_index?: number | null;
  skip_row_pattern?: string | null;
  invert_sign?: boolean | null;
}

export interface BsiProfile {
  id: string;
  bank_account_id: string | null;
  code: string;
  name: string;
  description: string | null;
  provider_type: BsiProviderType;
  file_format: BsiFileFormat;
  is_system_preset: boolean;
  is_active: boolean;
  parser_config: BsiParserConfig;
  rules_count?: number;
  created_at?: string;
}

export interface BsiProfilePayload {
  code: string;
  name: string;
  description?: string | null;
  provider_type: BsiProviderType;
  file_format: BsiFileFormat;
  bank_account_id?: string | null;
  is_active?: boolean;
  parser_config: BsiParserConfig;
}

export interface BsiProfileFilters {
  provider_type?: string;
  file_format?: string;
  bank_account_id?: string;
  active?: boolean;
  search?: string;
}

export interface BsiProfileClonePayload {
  name?: string;
  bank_account_id?: string | null;
}

/** Portable document of the profile export / import. */
export interface BsiProfileDocument {
  version: number;
  profile: {
    code: string;
    name: string;
    description: string | null;
    provider_type: BsiProviderType;
    file_format: BsiFileFormat;
    parser_config: BsiParserConfig;
  };
  rules: Record<string, unknown>[];
}

// --- Rules ---

export interface BsiRuleConditions {
  direction?: BsiDirection | null;
  min_amount?: number | string | null;
  max_amount?: number | string | null;
  currency?: string | null;
}

export interface BsiBookingTemplate {
  category?: 'bank_expense' | null;
  description?: string | null;
}

export interface BsiRule {
  id: string;
  bank_import_profile_id: string | null;
  priority: number;
  name: string;
  is_active: boolean;
  stop_on_match: boolean;
  match_field: BsiMatchField;
  pattern: string;
  conditions: BsiRuleConditions | null;
  action_type: BsiActionType;
  extraction_group: number | string | null;
  target_gl_account_id: string | null;
  tax_code_id: string | null;
  booking_template: BsiBookingTemplate | null;
  learned_from_count: number;
  is_learned: boolean;
  is_system: boolean;
  created_at?: string;
}

/** Writable fields of a rule. */
export interface BsiRulePayload {
  bank_import_profile_id?: string | null;
  priority?: number;
  name: string;
  is_active?: boolean;
  stop_on_match?: boolean;
  match_field: BsiMatchField;
  pattern: string;
  conditions?: BsiRuleConditions | null;
  action_type: BsiActionType;
  extraction_group?: number | string | null;
  target_gl_account_id?: string | null;
  tax_code_id?: string | null;
  booking_template?: BsiBookingTemplate | null;
}

export interface BsiRuleFilters {
  profile_id?: string;
  action_type?: string;
  active?: boolean;
}

export interface BsiLearnPayload {
  line_id: string;
  profile_id?: string | null;
  posting_mode?: BsiPostingMode;
  target_gl_account_id?: string | null;
  rule?: Partial<BsiRuleDraftPayload>;
}

/** Rule fragment used by the live tester, the overrides and the learn call. */
export interface BsiRuleDraftPayload {
  name?: string;
  match_field: BsiMatchField;
  pattern: string;
  action_type: BsiActionType;
  extraction_group?: number | string | null;
  conditions?: BsiRuleConditions | null;
  target_gl_account_id?: string | null;
  booking_template?: BsiBookingTemplate | null;
}

// --- Live tester ---

export interface BsiTestSample {
  index?: number;
  description: string;
  reference?: string | null;
  counterparty_name?: string | null;
  counterparty_iban?: string | null;
  amount?: string | number | null;
  currency?: string | null;
}

export interface BsiRuleTestRequest {
  rule: BsiRuleDraftPayload;
  samples: BsiTestSample[];
}

export interface BsiSimulatedAction {
  action_type: BsiActionType;
  posting_mode: BsiPostingMode | null;
  target_gl_account_id: string | null;
  invoice_ref: string | null;
  qr_scor_ref: string | null;
  customer_code: string | null;
  fee_amount: string | number | null;
  classification: string | null;
}

export interface BsiRuleTestResult {
  index: number;
  matched: boolean;
  error: string | null;
  /** The text the pattern ran on. */
  text: string | null;
  matched_text: string | null;
  /** Character offsets in `text`. */
  start: number | null;
  length: number | null;
  groups: Record<string, string | null>;
  extracted: string | null;
  simulated: BsiSimulatedAction | null;
}

export interface BsiRuleTestResponse {
  valid: boolean;
  error: string | null;
  error_detail: string | null;
  results: BsiRuleTestResult[];
}

// --- Inspect, preview, commit ---

export interface BsiSuggestedMapping {
  header_row_index: number;
  date_format: string | null;
  column_mappings: BsiColumnMappings;
}

export interface BsiInspectResult {
  format: string;
  tabular: boolean;
  delimiter: string | null;
  encoding: string | null;
  total_rows: number;
  column_count: number;
  rows: string[][];
  suggested: BsiSuggestedMapping | null;
}

export interface BsiPreviewBatch {
  file_name: string;
  file_hash_sha256: string;
  file_format: string;
  statement_number: string | null;
  account_iban: string | null;
  account_matches: boolean | null;
  currency: string | null;
  currency_matches: boolean;
  period_from: string | null;
  period_to: string | null;
}

export interface BsiBalance {
  status: BsiBalanceStatus;
  verified: boolean | null;
  opening_balance: string | number | null;
  closing_balance: string | number | null;
  calculated_closing_balance: string | number | null;
  discrepancy: string | number | null;
}

export interface BsiTotals {
  all: number;
  ready: number;
  duplicates: number;
  direct_gl: number;
  ignored: number;
  matched_refs: number;
  errors: number;
  importable: number;
}

export interface BsiWarning {
  code: string;
  detail: string | null;
}

export interface BsiLineError {
  code: string;
  detail: string | null;
}

export interface BsiRuleMatch {
  rule_id: string;
  name: string;
  action_type: BsiActionType;
  matched_text: string | null;
  extracted: string | null;
}

export interface BsiPreviewLine {
  line_number: number;
  booking_date: string | null;
  value_date: string | null;
  /** Signed decimal string. */
  amount: string | null;
  currency: string | null;
  original_amount: string | null;
  original_currency: string | null;
  exchange_rate: string | null;
  fee_amount: string | null;
  description: string | null;
  structured_remittance: Record<string, unknown> | null;
  external_tx_ref: string | null;
  counterparty_name: string | null;
  counterparty_iban: string | null;
  deduplication_hash: string | null;
  is_duplicate: boolean;
  errors: BsiLineError[];
  matched_rule_id: string | null;
  rule_matches: BsiRuleMatch[];
  extracted_invoice_ref: string | null;
  extracted_qr_scor_ref: string | null;
  extracted_customer_code: string | null;
  classification: string | null;
  posting_mode: BsiPostingMode;
  target_gl_account_id: string | null;
  overridden: boolean;
  raw?: unknown;
}

export interface BsiPreview {
  batch: BsiPreviewBatch;
  balance: BsiBalance;
  totals: BsiTotals;
  warnings: BsiWarning[];
  lines: BsiPreviewLine[];
}

/** Manual change of one line of the preview (sent in `overrides`). */
export interface BsiOverride {
  line_number: number;
  posting_mode?: BsiPostingMode;
  target_gl_account_id?: string | null;
  remember?: boolean;
  rule?: BsiRuleDraftPayload;
}

export interface BsiPreviewRequest {
  file: File;
  bank_account_id: string;
  profile_id?: string | null;
  format?: string | null;
  parser_config?: BsiParserConfig | null;
  balance_tolerance?: string | null;
  overrides?: BsiOverride[];
}

export interface BsiCommitRequest extends BsiPreviewRequest {
  allow_balance_discrepancy?: boolean;
  allow_account_mismatch?: boolean;
}

// --- Batches ---

export interface BsiBatch {
  id: string;
  bank_account_id: string;
  bank_account: { id: string; bank_name: string; iban: string } | null;
  bank_import_profile_id: string | null;
  profile: { id: string; name: string; code: string } | null;
  bank_statement_id: string | null;
  file_name: string;
  file_hash_sha256: string;
  file_format: string;
  statement_number: string | null;
  period_from: string | null;
  period_to: string | null;
  opening_balance: string | number | null;
  closing_balance: string | number | null;
  calculated_closing_balance: string | number | null;
  balance_verified: boolean | null;
  balance_discrepancy: string | number | null;
  currency: string | null;
  total_lines: number;
  imported_lines_count: number;
  duplicate_lines_count: number;
  error_lines_count: number;
  status: BsiBatchStatus;
  warnings: BsiWarning[];
  imported_by: string | null;
  imported_at: string | null;
}

export interface BsiBatchFilters {
  bank_account_id?: string;
  status?: string;
  file_format?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface BsiBatchLine {
  id: string;
  batch_id: string;
  bank_account_id: string;
  line_number: number;
  booking_date: string | null;
  value_date: string | null;
  amount: string;
  currency: string | null;
  original_amount: string | null;
  original_currency: string | null;
  exchange_rate: string | null;
  fee_amount: string | null;
  description: string | null;
  structured_remittance: Record<string, unknown> | null;
  external_tx_ref: string | null;
  counterparty_name: string | null;
  counterparty_iban: string | null;
  deduplication_hash: string | null;
  matched_rule_id: string | null;
  extracted_invoice_ref: string | null;
  extracted_qr_scor_ref: string | null;
  extracted_customer_code: string | null;
  posting_mode: BsiPostingMode;
  target_gl_account_id: string | null;
  reconciliation_status: BsiReconStatus;
  reconciliation_ref_id: string | null;
  posting_error: string | null;
}

export interface BsiBatchLineFilters {
  reconciliation_status?: string;
  posting_mode?: string;
  page?: number;
  per_page?: number;
}

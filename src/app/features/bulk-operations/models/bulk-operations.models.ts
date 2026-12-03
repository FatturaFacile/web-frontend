/** Wire models of `/api/v1/bulk-operations` (bulk import/export, bulk update, data quality), mirroring the API contract. */

export type BulkFieldType =
  | 'string'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'enum'
  | 'email'
  | 'iban'
  | 'vat'
  | 'fiscal_code'
  | 'phone'
  | 'postal_code'
  | 'lookup';

export interface BulkField {
  name: string;
  label_key: string;
  type: BulkFieldType;
  required: boolean;
  example: string | null;
  accepted_values: string[] | null;
  max_length: number | null;
  bulk_updatable: boolean;
  filterable: boolean;
}

export interface BulkDedupeKey {
  code: string;
  label_key: string;
  fields: string[];
}

export interface BulkEntity {
  key: string;
  label_key: string;
  importable: boolean;
  exportable: boolean;
  bulk_updatable: boolean;
  fields: BulkField[];
  dedupe_keys: BulkDedupeKey[];
}

export type BulkDedupeStrategy =
  'skip' | 'update_existing' | 'create_duplicate' | 'flag_for_review';
export type BulkUpdateMode = 'merge_non_empty' | 'overwrite';
export type BulkChangeMode =
  'set' | 'clear' | 'increase_percent' | 'decrease_percent' | 'increase_amount' | 'decrease_amount';

export interface BulkNormalizer {
  code: string;
  applies_to: string[];
}

export interface BulkCatalog {
  entities: BulkEntity[];
  dedupe_strategies: string[];
  update_modes: string[];
  delimiters: string[];
  encodings: string[];
  normalizers: BulkNormalizer[];
  bulk_update_modes: string[];
}

export type BulkOperationType = 'import' | 'export' | 'bulk_update' | 'merge';
export type BulkOperationStatus =
  'pending' | 'validating' | 'processing' | 'completed' | 'failed' | 'rolled_back';

export const BULK_OPERATION_TYPES: readonly BulkOperationType[] = [
  'import',
  'export',
  'bulk_update',
  'merge',
];

export const BULK_OPERATION_STATUSES: readonly BulkOperationStatus[] = [
  'pending',
  'validating',
  'processing',
  'completed',
  'failed',
  'rolled_back',
];

/** The statuses in which an operation is still being worked on by the API. */
export const BULK_ACTIVE_STATUSES: readonly BulkOperationStatus[] = [
  'pending',
  'validating',
  'processing',
];

export interface BulkOperationUser {
  id: string;
  name: string;
}

export interface BulkOperation {
  id: string;
  type: BulkOperationType;
  entity_type: string;
  status: BulkOperationStatus;
  total_rows: number;
  processed_rows: number;
  success_rows: number;
  error_rows: number;
  duplicate_rows: number;
  progress_percent: number;
  file_name: string | null;
  has_error_report: boolean;
  has_output_file: boolean;
  can_rollback: boolean;
  is_finished: boolean;
  options: Record<string, unknown> | null;
  summary: Record<string, unknown> | null;
  dry_run: BulkDryRunTotals | null;
  failure_reason: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
  user: BulkOperationUser | null;
}

export interface BulkPageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface BulkPage<T> {
  data: T[];
  meta: BulkPageMeta;
}

export const BULK_EMPTY_META: BulkPageMeta = {
  current_page: 1,
  last_page: 1,
  per_page: 15,
  total: 0,
};

export type BulkFileFormat = 'csv' | 'xlsx';

// --- Import ---

export interface BulkImportFileInfo {
  name: string;
  size: number;
  delimiter: string;
  encoding: string;
  headers: string[];
  total_rows: number;
}

export interface BulkImportUpload extends BulkOperation {
  file: BulkImportFileInfo;
  suggested_mapping: Record<string, string | null>;
}

export interface BulkImportOptions {
  mapping: Record<string, string | null>;
  delimiter?: string;
  encoding?: string;
  dedupe_key?: string | null;
  dedupe_strategy?: string;
  update_mode?: string;
  normalizations?: string[];
}

export interface BulkPreviewRequest extends BulkImportOptions {
  sample_size?: number;
  full_dry_run?: boolean;
}

export type BulkRowStatus = 'valid' | 'warning' | 'error' | 'duplicate';

export interface BulkRowIssue {
  column: string | null;
  field: string | null;
  code: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface BulkPreviewRow {
  row_number: number;
  status: BulkRowStatus;
  raw: Record<string, string | null>;
  normalized: Record<string, unknown>;
  issues: BulkRowIssue[];
  duplicate_of: string | null;
}

export interface BulkPreviewSummary {
  checked: number;
  valid: number;
  warnings: number;
  errors: number;
  duplicates: number;
}

export interface BulkDryRunTotals {
  total_rows: number;
  valid: number;
  warnings: number;
  errors: number;
  duplicates: number;
}

export interface BulkPreviewColumn {
  column: string;
  field: string | null;
}

export interface BulkPreview {
  columns: BulkPreviewColumn[];
  rows: BulkPreviewRow[];
  summary: BulkPreviewSummary;
  dry_run: BulkDryRunTotals | null;
  operation: BulkOperation;
}

// --- Flagged duplicates of an import ---

export type BulkReviewStatus = 'pending' | 'merged' | 'kept' | 'dismissed';
export type BulkReviewAction = 'merge' | 'keep_both' | 'dismiss';

export interface BulkDuplicateReview {
  id: string;
  row_number: number;
  status: BulkReviewStatus;
  match_key: string;
  matched_record_id: string | null;
  payload: Record<string, unknown>;
}

// --- Export ---

export type BulkFilterValue = string | number | boolean;

export interface BulkExportRequest {
  entity: string;
  format: BulkFileFormat;
  delimiter?: string;
  bom?: boolean;
  columns?: string[];
  filters?: Record<string, BulkFilterValue>;
  search?: string;
}

// --- Bulk update ---

export interface BulkChange {
  field: string;
  mode: string;
  value?: string | number | boolean | null;
}

export interface BulkUpdateRequest {
  entity: string;
  ids?: string[];
  filters?: Record<string, BulkFilterValue>;
  search?: string;
  changes: BulkChange[];
}

export interface BulkUpdateSampleRow {
  id: string;
  label: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface BulkUpdatePreview {
  affected_count: number;
  sample: BulkUpdateSampleRow[];
}

// --- Data quality ---

export type BulkRuleType = 'normalization' | 'integrity' | 'deduplication';
export type BulkSeverity = 'error' | 'warning' | 'info';

export interface BulkQualityRule {
  entity_type: string;
  rule_type: BulkRuleType;
  rule_code: string;
  is_enabled: boolean;
  severity: BulkSeverity;
  config: Record<string, unknown> | null;
}

export interface BulkRulesResponse {
  rules: BulkQualityRule[];
}

export interface BulkRuleUpdate {
  rule_type: BulkRuleType;
  rule_code: string;
  is_enabled: boolean;
  config?: Record<string, unknown> | null;
}

export interface BulkRulesUpdateRequest {
  entity_type: string;
  rules: BulkRuleUpdate[];
}

export interface BulkAuditIssue {
  rule_code: string;
  severity: BulkSeverity;
  affected_count: number;
  sample_ids: string[];
}

export interface BulkAuditDuplicateSummary {
  key_code: string;
  groups: number;
  records: number;
}

export interface BulkAudit {
  entity: string;
  total_records: number;
  scanned_records: number;
  score: number;
  issues: BulkAuditIssue[];
  duplicate_groups: BulkAuditDuplicateSummary[];
}

export interface BulkDuplicateRecord extends Record<string, unknown> {
  id: string;
}

export interface BulkDuplicateGroup {
  key_code: string;
  key_value: string;
  records: BulkDuplicateRecord[];
}

export interface BulkMergeRequest {
  entity: string;
  survivor_id: string;
  duplicate_ids: string[];
  field_choices?: Record<string, string>;
}

// --- Operation list filters ---

export interface BulkOperationFilters {
  type: string | null;
  status: string | null;
  entity_type: string | null;
}

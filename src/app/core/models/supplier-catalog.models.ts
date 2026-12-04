/**
 * Mod 205: universal supplier catalogue (price list importer), virtual ETIM catalogue, multi-supplier comparison, price diff alerts.
 * The shapes mirror the API of `/api/v1/supplier-catalog`.
 */

export const SUP_IMPORT_FORMATS = [
  'auto',
  'bmecat_12',
  'bmecat_2005',
  'metel',
  'metel_discount',
  'eldas',
  'datanorm_4',
  'datanorm_5',
  'csv_custom',
] as const;
export type SupImportFormat = (typeof SUP_IMPORT_FORMATS)[number];

export const SUP_IMPORT_STATUSES = [
  'pending',
  'validating',
  'parsing',
  'diff_analyzing',
  'completed',
  'failed',
] as const;
export type SupImportStatus = (typeof SUP_IMPORT_STATUSES)[number];

export const SUP_RULE_TYPES = ['family', 'manufacturer', 'merchandise_group'] as const;
export type SupRuleType = (typeof SUP_RULE_TYPES)[number];

export const SUP_STRATEGIES = ['lowest_cost', 'lowest_landed_cost', 'fastest', 'single_supplier', 'manual'] as const;
export type SupStrategy = (typeof SUP_STRATEGIES)[number];

export const SUP_AVAILABILITY = ['available', 'new', 'suspended', 'discontinued'] as const;

export const SUP_PRICE_UNITS = [1, 10, 100, 1000] as const;

export type SupMarginMode = 'margin' | 'amount';

/** The statuses in which an import is still being processed (the monitor polls them). */
export const SUP_ACTIVE_STATUSES: readonly SupImportStatus[] = [
  'pending',
  'validating',
  'parsing',
  'diff_analyzing',
];

export interface SupPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page?: number;
  total_capped?: boolean;
  has_more?: boolean;
}

export interface SupEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: SupPageMeta;
}

/** RFC 7807 refusal: `code` names the cause (translated as SUPCAT.ERR.<code>), `detail` is localised by the API. */
export interface SupProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

export interface SupCatalogs {
  import_formats: SupImportFormat[];
  import_statuses: SupImportStatus[];
  discount_rule_types: SupRuleType[];
  comparison_strategies: SupStrategy[];
  price_units: number[];
  default_diff_threshold: number;
}

// --- Imports ---

export interface SupImportError {
  line: number;
  message: string;
}

export interface SupImport {
  id: string;
  supplier_id: string;
  supplier_name?: string | null;
  format: SupImportFormat;
  detected_format: SupImportFormat | null;
  status: SupImportStatus;
  file_name: string;
  file_size: number;
  charset: string | null;
  currency: string;
  diff_threshold: number;
  total_rows: number | null;
  processed_rows: number;
  progress_percent: number | null;
  inserted_rows: number;
  updated_rows: number;
  skipped_rows: number;
  error_rows: number;
  error_log: SupImportError[];
  error_summary: string | null;
  diff_report_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string | null;
}

export interface SupImportFilters {
  status?: SupImportStatus | '';
  supplier_id?: string;
  page?: number;
  per_page?: number;
}

/** What the wizard collects; the file travels as multipart. */
export interface SupImportUpload {
  file: File;
  supplier_id: string;
  format: SupImportFormat;
  currency: string | null;
  diff_threshold: number;
  mapping: { columns: Record<string, string> } | null;
  options: Record<string, unknown> | null;
}

// --- Catalogue ---

export interface SupItem {
  id: string;
  supplier_id: string;
  supplier_name: string | null;
  supplier_sku: string;
  manufacturer_code: string | null;
  manufacturer_name: string | null;
  ean_gtin: string | null;
  etim_class_code: string | null;
  merchandise_group_code: string | null;
  short_description: string | null;
  unit_of_measure: string | null;
  price_unit_multiplier: number;
  list_price: number;
  unit_list_price: number;
  net_price: number;
  currency: string;
  discounts: [number, number, number];
  discount_family_code: string | null;
  moq: number;
  order_multiple: number;
  lead_time_days: number | null;
  availability_status: string | null;
  promoted_product_id: string | null;
  is_promoted: boolean;
  valid_until: string | null;
  last_imported_at: string | null;
}

export interface SupEtimFeature {
  value: string | string[];
  unit?: string;
}

/** One supplier's offer for an article: the row of the competing offers and of the comparison matrix. */
export interface SupOffer {
  item_id: string;
  supplier_id: string;
  supplier_name: string | null;
  supplier_status?: string;
  supplier_sku: string;
  manufacturer_code: string | null;
  ean_gtin: string | null;
  description: string | null;
  currency: string;
  base_currency: string;
  exchange_rate: number;
  net_unit: number;
  list_unit: number;
  net_unit_original: number;
  list_unit_original: number;
  discounts: [number, number, number];
  moq: number;
  order_multiple: number;
  lead_time_days: number | null;
  requested_quantity?: number;
  effective_quantity?: number;
  moq_penalty?: boolean;
  total_net?: number;
  total_list?: number;
  excluded_by_lead_time?: boolean;
  best_price?: boolean;
  fastest?: boolean;
  best_landed?: boolean;
  duty_rate_percent?: number;
  landed_unit?: number;
  total_landed?: number;
  origin_country?: string | null;
  preferential_applied?: boolean;
  origin_agreement?: string | null;
  origin_warning?: string | null;
}

export interface SupItemDetail extends Omit<SupItem, 'valid_until' | 'last_imported_at'> {
  import_id: string | null;
  etim_version: string | null;
  etim_features: Record<string, SupEtimFeature>;
  long_description: string | null;
  is_net_price: boolean;
  vat_rate: number | null;
  stock_quantity_supplier: number | null;
  image_urls: string[];
  datasheet_urls: string[];
  valid_from: string | null;
  valid_until: string | null;
  last_imported_at: string | null;
  competing_offers: SupOffer[];
}

export interface SupFacetCode {
  code: string;
  count: number;
}

export interface SupFacets {
  etim_classes: SupFacetCode[];
  merchandise_groups: SupFacetCode[];
  suppliers: { id: string; name: string; count: number }[];
}

export interface SupItemFilters {
  q?: string;
  ean_gtin?: string;
  manufacturer_code?: string;
  supplier_id?: string[];
  etim_class?: string;
  merchandise_group?: string;
  promoted?: boolean | '';
  price_min?: number | null;
  price_max?: number | null;
  availability_status?: string;
  page?: number;
  per_page?: number;
}

export interface SupPromoteResult {
  product_id: string;
  sku: string;
  name: string;
  barcode: string | null;
  unit_measure: string;
  tax_rate: number;
  cost_price: number;
  sale_price: number;
  created: boolean;
}

export interface SupPromotePayload {
  markup_percent?: number | null;
  sale_price?: number | null;
}

// --- Discount matrix ---

export interface SupDiscountRule {
  id: string;
  supplier_id: string;
  rule_type: SupRuleType;
  code: string;
  description: string | null;
  discount_1: number;
  discount_2: number;
  discount_3: number;
  net_override_price: number | null;
  multiplier_override: number | null;
  valid_from: string | null;
  valid_until: string | null;
  source: string;
  is_active: boolean;
}

export interface SupDiscountPayload {
  supplier_id?: string;
  rule_type: SupRuleType;
  code: string;
  description: string | null;
  discount_1: number;
  discount_2: number;
  discount_3: number;
  net_override_price: number | null;
  multiplier_override: number | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
}

export interface SupDiscountFilters {
  supplier_id?: string;
  rule_type?: SupRuleType | '';
  search?: string;
  page?: number;
  per_page?: number;
}

// --- Comparison ---

export interface SupMaterialLine {
  key?: string;
  item_id?: string | null;
  ean_gtin?: string | null;
  manufacturer_code?: string | null;
  manufacturer_name?: string | null;
  description?: string | null;
  quantity: number;
  max_lead_time_days?: number | null;
}

export interface SupComparisonRequest {
  lines?: SupMaterialLine[];
  quote_id?: string | null;
  bom_id?: string | null;
  purchase_request_id?: string | null;
  quantity?: number | null;
  overrides?: Record<string, string>;
}

export interface SupMatrixLine {
  key: string;
  description: string | null;
  quantity: number;
  max_lead_time_days: number | null;
  offers: SupOffer[];
  identity: { ean_gtin: string | null; manufacturer_code: string | null; manufacturer_name: string | null };
  source: string;
}

export interface SupAllocation {
  line_key: string;
  item_id: string;
  supplier_id: string;
  supplier_name: string | null;
  requested_quantity: number;
  effective_quantity: number;
  net_unit: number;
  total_net: number;
  total_list: number;
  duty_rate_percent?: number;
  total_landed?: number;
  lead_time_days: number | null;
  moq_penalty: boolean;
  fallback: boolean;
}

export interface SupStrategySummary {
  strategy: SupStrategy;
  supplier_id: string | null;
  total_net: number;
  total_list: number;
  total_landed?: number;
  savings_vs_list: number;
  savings_vs_single: number;
  covered_lines: number;
  uncovered_lines: number;
  longest_lead_time_days: number | null;
  allocations: SupAllocation[];
  by_supplier: { supplier_id: string; supplier_name: string | null; total_net: number; lines_count: number }[];
}

export interface SupMatrix {
  suppliers: { id: string; name: string }[];
  lines: SupMatrixLine[];
  strategies: Partial<Record<SupStrategy, SupStrategySummary>>;
  unmatched: string[];
  base_currency: string;
  warnings: string[];
}

export interface SupAllocationPayload {
  item_id: string;
  quantity: number;
}

export interface SupPurchaseOrderResult {
  purchase_order_id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string | null;
  currency: string;
  lines_count: number;
  product_ids: string[];
}

// --- Price diff ---

export interface SupDiffReport {
  id: string;
  import_id: string;
  import_file_name?: string | null;
  supplier_id: string;
  supplier_name?: string | null;
  threshold_percent: number;
  items_compared: number;
  items_changed: number;
  items_above_threshold: number;
  items_new: number;
  promoted_impacted: number;
  status: string;
  generated_at: string | null;
  created_at: string | null;
}

export interface SupDiffItem {
  id: string;
  report_id: string;
  external_item_id: string;
  supplier_id: string;
  supplier_sku: string;
  manufacturer_code: string | null;
  ean_gtin: string | null;
  description: string | null;
  currency: string;
  old_list_price: number;
  new_list_price: number;
  old_net_price: number;
  new_net_price: number;
  delta_percent: number;
  exceeds_threshold: boolean;
  is_promoted_product: boolean;
  promoted_product_id: string | null;
  product_cost_price: number | null;
  product_sale_price: number | null;
  current_margin_percent: number | null;
  projected_margin_percent: number | null;
  impacted_quotes_count: number;
  impacted_boms_count: number;
  recalculated_at: string | null;
}

export interface SupDiffDetail {
  report: SupDiffReport;
  items: SupDiffItem[];
}

export interface SupDiffFilters {
  supplier_id?: string;
  only_alerts?: boolean;
  promoted?: boolean | '';
  min_delta?: number | null;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface SupMarginPayload {
  item_ids: string[] | null;
  mode: SupMarginMode;
  update_draft_quotes: boolean;
}

export interface SupMarginSummary {
  recalculated: number;
  skipped: { item_id: string; reason: string }[];
  quotes_updated: number;
  products: { product_id: string; old_cost: number; new_cost: number; old_sale: number; new_sale: number }[];
}

// --- ETIM class to category mapping ---

export interface SupEtimMapping {
  id: string;
  etim_class_code: string;
  etim_version: string | null;
  product_category_id: string;
  product_category_name: string | null;
  is_active: boolean;
}

export interface SupEtimMappingPayload {
  etim_class_code: string;
  etim_version: string | null;
  product_category_id: string;
  is_active: boolean;
}

export interface SupEtimMappingFilters {
  search?: string;
  page?: number;
  per_page?: number;
}

// --- Preferential origin and proofs of origin ---

export const SUP_PREFERENTIAL_STATUSES = ['none', 'claimed', 'certified'] as const;
export type SupPreferentialStatus = (typeof SUP_PREFERENTIAL_STATUSES)[number];

export const SUP_ORIGIN_DOCUMENT_TYPES = ['eur1', 'rex_declaration', 'approved_exporter'] as const;
export type SupOriginDocumentType = (typeof SUP_ORIGIN_DOCUMENT_TYPES)[number];

export const SUP_ORIGIN_VALIDITIES = ['valid', 'expiring', 'expired', 'revoked'] as const;
export type SupOriginValidity = (typeof SUP_ORIGIN_VALIDITIES)[number];

export interface SupOriginStatus {
  id: string;
  supplier_id: string;
  item_id: string | null;
  origin_country: string;
  preferential_status: SupPreferentialStatus;
  agreement_code: string | null;
  hs_code: string | null;
  duty_rate_percent: number;
  preferential_duty_rate_percent: number | null;
  valid_from: string | null;
  valid_until: string | null;
  notes: string | null;
}

export interface SupOriginStatusPayload {
  supplier_id?: string;
  item_id?: string | null;
  origin_country: string;
  preferential_status: SupPreferentialStatus;
  agreement_code: string | null;
  hs_code: string | null;
  duty_rate_percent: number;
  preferential_duty_rate_percent: number | null;
  valid_from: string | null;
  valid_until: string | null;
  notes: string | null;
}

export interface SupOriginStatusFilters {
  supplier_id?: string;
  item_id?: string;
  preferential_status?: string;
  page?: number;
  per_page?: number;
}

export interface SupOriginDocument {
  id: string;
  supplier_id: string;
  document_type: SupOriginDocumentType;
  number: string;
  issue_date: string;
  valid_until: string | null;
  issuing_authority: string | null;
  agreement_code: string | null;
  status: 'active' | 'revoked';
  validity: SupOriginValidity;
  days_left: number | null;
  has_file: boolean;
  file_name: string | null;
  notes: string | null;
  item_ids: string[];
}

export interface SupOriginDocumentPayload {
  supplier_id?: string;
  document_type: SupOriginDocumentType;
  number: string;
  issue_date: string;
  valid_until: string | null;
  issuing_authority: string | null;
  agreement_code: string | null;
  status: 'active' | 'revoked';
  notes: string | null;
  item_ids: string[];
  file?: File | null;
}

export interface SupOriginDocumentFilters {
  supplier_id?: string;
  document_type?: string;
  status?: string;
  expiring_within_days?: number;
  page?: number;
  per_page?: number;
}

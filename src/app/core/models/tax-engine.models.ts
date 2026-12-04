/**
 * International tax rules engine (Mod 184): contract of the `/api/v1/tax-engine` endpoints (time-versioned VAT / MWST rates of Switzerland and the
 * EU-27, the cross-border decision matrix, the pro rata split at rate changes, EU OSS / IOSS returns and the Swiss mail-order regime). Decimal
 * amounts and rates are strings; dates are ISO `YYYY-MM-DD`. Every text comes from the API dictionary (`TAXENG.*`).
 */

// --- Enumerations (string values of the API) ---

export const TE_TAX_CATEGORIES = [
  'standard',
  'reduced',
  'super_reduced',
  'hotel_special',
  'exempt',
  'reverse_charge',
  'out_of_scope',
] as const;
export type TeTaxCategory = (typeof TE_TAX_CATEGORIES)[number];

export const TE_BUYER_TYPES = [
  'B2B_ValidViesOrUid',
  'B2C_PrivateConsumer',
  'PublicAdmin_SplitPayment',
  'HabitualExporter_LetteraIntento',
] as const;
export type TeBuyerType = (typeof TE_BUYER_TYPES)[number];

export const TE_PRODUCT_GROUPS = [
  'StandardGoods',
  'FoodBooks_Reduced',
  'HotelAccommodation',
  'DigitalServices_TBE',
  'ConstructionSubcontract',
  'ExemptServices',
] as const;
export type TeProductGroup = (typeof TE_PRODUCT_GROUPS)[number];

export const TE_OSS_REGIME_TYPES = ['OSS_UNION', 'IOSS'] as const;
export type TeOssRegimeType = (typeof TE_OSS_REGIME_TYPES)[number];

export const TE_RETURN_STATUSES = ['draft', 'validated', 'exported', 'submitted'] as const;
export type TeReturnStatus = (typeof TE_RETURN_STATUSES)[number];

export const TE_ALLOCATION_METHODS = ['day_count', 'month_30'] as const;
export type TeAllocationMethod = (typeof TE_ALLOCATION_METHODS)[number];

export const TE_TAX_REGIMES = ['none', 'oss_union', 'ioss', 'ch_mail_order'] as const;
export type TeTaxRegime = (typeof TE_TAX_REGIMES)[number];

/** Languages of the documents and of the legal wordings. */
export const TE_LOCALES = ['it', 'de', 'fr', 'en'] as const;
export type TeLocale = (typeof TE_LOCALES)[number];

// --- Envelope ---

export interface TeEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

/** RFC 7807 refusal: the `code` names the cause (`TAXENG.ERR.<code>`), `detail` is localised by the API. */
export interface TeProblem {
  code?: string;
  detail?: string;
  title?: string;
  context?: Record<string, string | number | boolean | null>;
}

// --- Dictionary ---

export interface TeOption {
  value: string;
  label: string;
}

export interface TeCatalogs {
  tax_categories: TeOption[];
  buyer_types: TeOption[];
  product_groups: TeOption[];
  regimes: TeOption[];
  oss_regime_types: TeOption[];
  return_statuses: TeOption[];
  allocation_methods: TeOption[];
  rate_resolutions: TeOption[];
  countries: TeOption[];
  natura_codes: TeOption[];
  estv_codes: TeOption[];
  scopes: TeOption[];
}

export interface TeDictionary {
  locale: TeLocale;
  texts: Record<string, string>;
  catalogs: TeCatalogs;
  eu_members: string[];
}

// --- Rates ---

export interface TeRateInterval {
  id: string;
  valid_from_date: string;
  valid_to_date: string | null;
  percentage_rate: string;
  estv_form_code_ch: string | null;
  sdi_natura_code_it: string | null;
  is_global?: boolean;
}

export interface TeVatCodeTranslation {
  locale: string;
  name: string;
  description: string | null;
  mandatory_invoice_legal_wording: string | null;
}

export interface TeVatCode {
  id: string;
  code: string;
  country_jurisdiction: string;
  tax_category: TeTaxCategory;
  is_active: boolean;
  is_global: boolean;
  name: string;
  description: string | null;
  mandatory_invoice_legal_wording: string | null;
  translations: TeVatCodeTranslation[];
  rate_on_date: string | null;
  intervals: TeRateInterval[];
}

export interface TeVatRateFilters {
  country?: string;
  category?: string;
  on_date?: string;
  search?: string;
}

export interface TeIntervalPayload {
  valid_from_date: string;
  valid_to_date: string | null;
  percentage_rate: string;
  estv_form_code_ch: string | null;
  sdi_natura_code_it: string | null;
  close_previous: boolean;
}

export interface TeSavedVatCode {
  id: string;
  code: string;
  country_jurisdiction: string;
  tax_category: TeTaxCategory;
  is_global: boolean;
  intervals: TeRateInterval[];
}

// --- Decision matrix ---

export interface TeRule {
  id: string;
  rule_key: string;
  priority_order: number;
  seller_fiscal_country: string;
  ship_from_country: string;
  ship_to_country: string;
  buyer_type: TeBuyerType | null;
  product_tax_group: TeProductGroup | null;
  requires_oss_threshold_exceeded: boolean | null;
  requires_ch_mail_order_threshold_exceeded: boolean | null;
  requires_valid_vies: boolean | null;
  max_consignment_value_eur: string | null;
  resolved_vat_code: string | null;
  rate_resolution: string;
  regime: TeTaxRegime | null;
  handling_flags: string[];
  is_active: boolean;
  is_global: boolean;
  rule_name: string;
  explanation_template: string;
}

// --- Determination ---

export interface TeDeterminationPayload {
  seller_country: string;
  ship_from_country: string;
  ship_to_country: string;
  buyer_type: TeBuyerType;
  product_tax_group: TeProductGroup;
  net_amount: string;
  currency: string;
  invoice_date: string;
  service_period_start_date: string | null;
  service_period_end_date: string | null;
  buyer_vies_valid: boolean | null;
  buyer_vat_number: string | null;
  document_locale: TeLocale | null;
  oss_threshold_exceeded: boolean | null;
  ch_mail_order_threshold_exceeded: boolean | null;
  consignment_value_eur: string | null;
  consignment_tax_chf: string | null;
  allocation_method: TeAllocationMethod;
}

export interface TeTraceCriterion {
  criterion: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface TeTraceStep {
  rule_id: string;
  rule_key: string;
  priority: number;
  rule_name: string;
  matched: boolean;
  criteria: TeTraceCriterion[];
}

export interface TeLine {
  period_start: string;
  period_end: string;
  days: number;
  allocation_units: number;
  allocation_share: string;
  vat_code: string;
  rate_percent: string;
  net_amount: string;
  vat_amount: string;
  gross_amount: string;
  estv_form_code_ch: string | null;
  sdi_natura_code_it: string | null;
}

export interface TeProRata {
  is_pro_rata_split: boolean;
  boundary_dates: string[];
  allocation_method: TeAllocationMethod;
  total_units: number;
  total_net_amount: string;
  total_vat_amount: string;
  total_gross_amount: string;
  rounding_adjustment: string;
  lines: TeLine[];
}

export interface TeCodeSummary {
  code: string;
  name: string;
  country: string;
  tax_category: TeTaxCategory;
}

export interface TeThresholds {
  oss_threshold_exceeded: boolean;
  mail_order_threshold_exceeded: boolean;
  eu_b2c_volume_eur: string;
  ch_mail_order_volume_chf: string;
  oss_voluntary_opt_in: boolean;
  ch_mail_order_opt_in: boolean;
  oss_threshold_eur: string;
  mail_order_threshold_chf: string;
}

export interface TeMessage {
  code: string;
  message: string;
}

export interface TeWording {
  locale: TeLocale;
  text: string | null;
}

export interface TeDetermination {
  matched_rule: {
    id: string;
    key: string;
    priority_order: number;
    name: string;
    explanation: string;
    regime: TeTaxRegime;
  };
  strategy: string;
  decision_trace: TeTraceStep[];
  vat_code: TeCodeSummary;
  rate_vat_code: TeCodeSummary;
  active_rate_interval: (TeRateInterval & { vat_code: string }) | null;
  sdi_natura_code_it: string | null;
  estv_form_code_ch: string | null;
  destination_country: string;
  mandatory_invoice_legal_wording: {
    requested: TeWording;
    document: TeWording;
    all: Record<string, string>;
  };
  flags: string[];
  warnings: TeMessage[];
  notes: TeMessage[];
  thresholds: TeThresholds;
  is_pro_rata_split: boolean;
  pro_rata: TeProRata;
  line_items: TeLine[];
  totals: { net_amount: string; vat_amount: string; gross_amount: string; currency: string };
}

export interface TeProRataPayload {
  vat_code: string;
  service_period_start_date: string;
  service_period_end_date: string;
  net_amount: string;
  currency: string;
  allocation_method: TeAllocationMethod;
}

export interface TeProRataPreview extends TeProRata {
  vat_code: TeCodeSummary;
  period_start: string;
  period_end: string;
  currency: string;
  total_days: number;
  intervals: (TeRateInterval & { vat_code: string })[];
}

// --- Cross-border dashboard ---

export interface TeCountrySales {
  country_iso2: string;
  revenue_eur: string;
  b2c_revenue_eur: string;
  b2b_revenue_eur: string;
  vat_collected_eur: string;
  transaction_count: number;
}

export interface TeGauge {
  volume: string;
  threshold: string;
  currency: string;
  percent: number;
  exceeded: boolean;
  voluntary_opt_in: boolean;
}

export interface TeCrossBorderSummary {
  year: number;
  quarter: number | null;
  period_start: string;
  period_end: string;
  countries: TeCountrySales[];
  totals: {
    revenue_eur: string;
    b2c_revenue_eur: string;
    b2b_revenue_eur: string;
    vat_collected_eur: string;
    transaction_count: number;
  };
  thresholds: { oss: TeGauge; ch_mail_order: TeGauge };
  settings: TeSettings;
}

export interface TeSettings {
  fiscal_country: string;
  vies_active: boolean;
  vat_identification_number: string | null;
  oss_voluntary_opt_in: boolean;
  ioss_registered: boolean;
  ioss_number: string | null;
  ch_mail_order_opt_in: boolean;
  ch_mail_order_registered_at: string | null;
}

export type TeSettingsPayload = Partial<TeSettings>;

// --- OSS / IOSS returns ---

export interface TeReturnLine {
  id: string;
  country_iso2: string;
  tax_category: TeTaxCategory;
  vat_rate_applied: string;
  taxable_base_eur: string;
  vat_amount_eur: string;
  invoice_count: number;
}

export interface TeOssReturn {
  id: string;
  regime_type: TeOssRegimeType;
  quarter_period: string;
  period_start_date: string;
  period_end_date: string;
  member_state_of_identification: string;
  status: TeReturnStatus;
  total_taxable_base_eur: string;
  total_oss_vat_payable_eur: string;
  transaction_count: number;
  exported_xml_file_id: string | null;
  lipe_excluded: boolean;
  lines?: TeReturnLine[];
}

export interface TeXmlExport {
  file_id: string;
  file_name: string;
  schema_version: string;
  sha256_checksum: string;
  xsd_valid: boolean;
  download_url: string;
}

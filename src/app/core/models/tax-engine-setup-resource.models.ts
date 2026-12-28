/** DTOs of the `TAX_ENGINE_SETUP_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface TaxJurisdiction {
  id?: string;
  country_code?: string;
  region_code?: string | null;
  name_key?: string;
  currency_code?: string;
  is_eu_member?: boolean;
  is_eea_member?: boolean;
  oss_supported?: boolean;
  ioss_supported?: boolean;
  distance_selling_threshold_eur?: number | null;
  mail_order_threshold_local?: number | null;
  peppol_scheme_id?: string | null;
  is_active?: boolean;
  rate_versions?: TaxRateVersion[];
}

export interface TaxRateVersion {
  id?: string;
  tenant_id?: string | null;
  jurisdiction_id?: string;
  rate_type?: string;
  rate_percentage?: number;
  uncl5305_category_code?: string;
  natura_iva_code?: string | null;
  vatex_code?: string | null;
  valid_from?: string;
  valid_to?: string | null;
  description_key?: string;
  legal_reference?: string | null;
  is_active?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateRateVersionRequest {
  jurisdiction_id: string;
  rate_type: string;
  rate_percentage: number | string;
  uncl5305_category_code: 'S' | 'Z' | 'E' | 'AE' | 'K' | 'G' | 'O';
  natura_iva_code?: string;
  vatex_code?: string;
  valid_from: string;
  valid_to?: string;
  description_key: string;
  legal_reference?: string;
}

export interface CreateExchangeRateRequest {
  rates: { rate_date: string; currency: string; rate_per_eur: number | string }[];
}

export interface ExchangeRatesStored {
  stored: number;
}

export interface ValidateVatRequest {
  country_code: string;
  vat_number: string;
}

export interface VatValidation {
  is_valid?: boolean;
  registry_type?: string;
  country_code?: string;
  vat_number?: string;
  source?: string;
  trader_name?: string | null;
  consultation_number?: string | null;
  validated_at?: string;
}

export interface TaxMatrixRule {
  id?: string;
  tenant_id?: string | null;
  rule_code?: string;
  seller_country?: string;
  buyer_country?: string | null;
  buyer_country_group?: string | null;
  buyer_type?: string;
  vat_validation_status?: string;
  product_category?: string;
  regime?: string;
  rate_type?: string;
  uncl5305_category_code?: string;
  natura_iva_code?: string | null;
  vatex_code?: string | null;
  exemption_reason_key?: string | null;
  legal_notice_key?: string | null;
  threshold_amount?: number | null;
  threshold_currency?: string | null;
  priority?: number;
  valid_from?: string;
  valid_to?: string | null;
  is_active?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CreateMatrixRuleRequest {
  rule_code: string;
  priority: number;
  seller_country: string;
  buyer_country?: string;
  buyer_country_group?: 'DOMESTIC' | 'EU' | 'EXTRA_EU' | 'CH';
  buyer_type: 'ANY' | 'B2B' | 'B2C' | 'PA';
  vat_validation_status: 'ANY' | 'VALID' | 'INVALID' | 'NOT_APPLICABLE';
  product_category: 'ANY' | 'GOODS' | 'DIGITAL_SERVICES' | 'PHYSICAL_SERVICES' | 'TRIANGULATION';
  regime: string;
  rate_type: string;
  uncl5305_category_code: 'S' | 'Z' | 'E' | 'AE' | 'K' | 'G' | 'O';
  natura_iva_code?: string;
  vatex_code?: string;
  exemption_reason_key?: string;
  legal_notice_key?: string;
  threshold_amount?: number | string;
  threshold_currency?: string;
  valid_from: string;
  valid_to?: string;
}

export interface CreateTransactionRequest {
  document_number: string;
  document_type?: 'invoice' | 'credit_note';
  invoice_id?: string;
  invoice_date: string;
  seller_country: string;
  ship_from_country?: string;
  ship_to_country: string;
  buyer_type:
    | 'B2B_ValidViesOrUid'
    | 'B2C_PrivateConsumer'
    | 'PublicAdmin_SplitPayment'
    | 'HabitualExporter_LetteraIntento';
  buyer_vat_number?: string;
  product_tax_group:
    | 'StandardGoods'
    | 'FoodBooks_Reduced'
    | 'HotelAccommodation'
    | 'DigitalServices_TBE'
    | 'ConstructionSubcontract'
    | 'ExemptServices';
  net_amount: number | string;
  currency: string;
  service_period_start_date?: string;
  service_period_end_date?: string;
  consignment_value_eur?: number | string;
  consignment_tax_chf?: number | string;
  allocation_method?: 'day_count' | 'month_30';
}

export interface TaxDetermination {
  matched_rule: TaxMatchedRule;
  strategy: string;
  decision_trace: TaxTraceStep[];
  vat_code: TaxVatCode;
  rate_vat_code: TaxVatCode;
  active_rate_interval: TaxRateInterval | null;
  sdi_natura_code_it: string | null;
  estv_form_code_ch: string | null;
  destination_country: string;
  mandatory_invoice_legal_wording: TaxWordings;
  flags: string[];
  warnings: TaxMessage[];
  notes: TaxMessage[];
  thresholds: TaxThresholds;
  is_pro_rata_split: boolean;
  pro_rata: ProRata;
  line_items: TaxLine[];
  totals: TaxTotals;
  ledger_entries?: TaxLedgerEntry[] | null;
}

export interface TaxMatchedRule {
  id: string;
  key: string;
  priority_order: number;
  name: string;
  explanation: string;
  regime: string;
}

export interface TaxTraceStep {
  rule_id: string;
  rule_key: string;
  priority: number;
  rule_name: string;
  matched: boolean;
  criteria: TaxTraceCriterion[];
}

export interface TaxTraceCriterion {
  criterion: string;
  expected: string;
  actual: string;
  passed: boolean;
}

export interface TaxVatCode {
  code: string;
  name: string;
  country: string;
  tax_category: string;
}

export interface TaxRateInterval {
  id: string;
  vat_code: string;
  valid_from_date: string;
  valid_to_date: string | null;
  percentage_rate: number;
  estv_form_code_ch: string | null;
  sdi_natura_code_it: string | null;
}

export interface TaxWordings {
  requested: TaxWording;
  document: TaxWording;
  all: Record<string, string>;
}

export interface TaxWording {
  locale: string;
  text: string | null;
}

export interface TaxMessage {
  code: string;
  message: string;
}

export interface TaxThresholds {
  oss_threshold_exceeded: boolean;
  mail_order_threshold_exceeded: boolean;
  eu_b2c_volume_eur: number;
  ch_mail_order_volume_chf: number;
  oss_voluntary_opt_in: boolean;
  ch_mail_order_opt_in: boolean;
  oss_threshold_eur: number;
  mail_order_threshold_chf: number;
}

export interface ProRata {
  is_pro_rata_split: boolean;
  boundary_dates: string[];
  allocation_method: string;
  total_units: number;
  total_net_amount: number;
  total_vat_amount: number;
  total_gross_amount: number;
  rounding_adjustment: number;
  lines: TaxLine[];
}

export interface TaxLine {
  period_start: string;
  period_end: string;
  days: number;
  allocation_units: number;
  allocation_share: number;
  vat_code: string;
  rate_percent: number;
  net_amount: number;
  vat_amount: number;
  gross_amount: number;
  estv_form_code_ch: string | null;
  sdi_natura_code_it: string | null;
}

export interface TaxTotals {
  net_amount: number;
  vat_amount: number;
  gross_amount: number;
  currency: string;
}

export interface TaxLedgerEntry {
  id: string;
  document_number: string;
  supply_date: string;
  regime: string;
  net_amount_eur: number;
  vat_amount_eur: number;
}

export interface BuildPeppolXmlRequest {
  invoice_number?: string;
  issue_date?: string;
  supply_date: string;
  seller_country: string;
  buyer_country: string;
  buyer_type: 'B2B' | 'B2C' | 'PA';
  buyer_vat_number?: string;
  product_category: 'GOODS' | 'DIGITAL_SERVICES' | 'PHYSICAL_SERVICES' | 'TRIANGULATION';
  net_amount: number | string;
  currency_code?: string;
  rate_type?: string;
}

export interface PeppolXml {
  xml?: string;
  sha256_hash?: string;
  profile_id?: string;
}

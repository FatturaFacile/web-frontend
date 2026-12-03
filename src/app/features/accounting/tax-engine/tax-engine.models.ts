export interface TaxRateVersion {
  id: string;
  jurisdiction_id: string;
  rate_type: string;
  rate_percentage: number;
  uncl5305_category_code: string;
  natura_iva_code: string | null;
  vatex_code: string | null;
  valid_from: string;
  valid_to: string | null;
  description_key: string;
  legal_reference: string | null;
  is_active: boolean;
}

export interface TaxJurisdiction {
  id: string;
  country_code: string;
  name_key: string;
  currency_code: string;
  is_eu_member: boolean;
  oss_supported: boolean;
  ioss_supported: boolean;
  distance_selling_threshold_eur: number | null;
  mail_order_threshold_local: number | null;
  peppol_scheme_id: string | null;
  rate_versions?: TaxRateVersion[];
}

export interface TaxRuleMatrix {
  id: string;
  rule_code: string;
  seller_country: string;
  buyer_country: string | null;
  buyer_country_group: string | null;
  buyer_type: 'B2B' | 'B2C' | 'PA' | 'ANY';
  vat_validation_status: string;
  product_category: string;
  regime: string;
  rate_type: string;
  uncl5305_category_code: string;
  natura_iva_code: string | null;
  vatex_code: string | null;
  priority: number;
  valid_from: string;
  valid_to: string | null;
}

export interface TaxResolutionRequest {
  seller_country: string;
  buyer_country: string;
  buyer_type: 'B2B' | 'B2C' | 'PA';
  product_category: 'GOODS' | 'DIGITAL_SERVICES' | 'PHYSICAL_SERVICES' | 'TRIANGULATION';
  supply_date: string;
  net_amount: number;
  rate_type?: string;
  buyer_vat_number?: string | null;
  eu_distance_sales_ytd_eur?: number;
  ch_mail_order_sales_ytd_chf?: number;
  oss_registered?: boolean;
  ioss_registered?: boolean;
}

export interface TaxResolutionResult {
  regime: string;
  regime_label_key: string;
  applied_country: string;
  rate_type: string;
  rate_percentage: number;
  net_amount: number;
  tax_amount: number;
  gross_amount: number;
  uncl5305_category_code: string;
  natura_iva_code: string | null;
  vatex_code: string | null;
  exemption_reason_key: string | null;
  legal_notice_key: string | null;
  legal_reference: string | null;
  supply_date: string;
  en16931_compliant: boolean;
}

export interface OssCountryBreakdown {
  country_code: string;
  taxable_amount: number;
  tax_amount: number;
  transaction_count: number;
}

export interface VidaDrrSubmission {
  id: string;
  invoice_number: string;
  supply_date: string;
  seller_country: string;
  buyer_country: string;
  regime: string;
  taxable_amount: number;
  tax_amount: number;
  currency_code: string;
  status: 'PENDING' | 'SUBMITTED' | 'ACCEPTED' | 'REJECTED';
}

export interface PeriodicTaxSummary {
  oss_country_breakdown: OssCountryBreakdown[];
  vida_drr_submissions: VidaDrrSubmission[];
  totals: {
    taxable_amount: number;
    tax_amount: number;
    submission_count: number;
  };
}

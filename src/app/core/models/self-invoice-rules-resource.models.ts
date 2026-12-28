/** DTOs of the `SELF_INVOICE_RULES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SelfInvoiceRule {
  id?: string;
  tenant_id?: string | null;
  is_global?: boolean;
  code?: string;
  name?: string;
  document_type?: string;
  supplier_region?: string;
  supplier_country_code?: string | null;
  transaction_nature?: string;
  source_vat_nature_prefix?: string | null;
  default_vat_rate?: number;
  default_vat_nature?: string | null;
  default_deductibility_percent?: number;
  soggetto_emittente?: string;
  priority?: number;
  legal_reference?: string | null;
  is_active?: boolean;
}

export interface CreateRuleRequest {
  code: string;
  name: string;
  document_type: 'TD16' | 'TD17' | 'TD18' | 'TD19' | 'TD20' | 'TD21' | 'TD27' | 'TD28';
  supplier_region: 'IT' | 'EU' | 'EXTRA_EU' | 'SM' | 'ANY';
  supplier_country_code?: string;
  transaction_nature:
    | 'DOMESTIC_RC'
    | 'SERVICES'
    | 'GOODS'
    | 'GOODS_IN_ITALY'
    | 'REGULARIZATION'
    | 'SAN_MARINO'
    | 'SPLAFONAMENTO'
    | 'SELF_CONSUMPTION';
  source_vat_nature_prefix?: string;
  default_vat_rate?: number | string;
  default_vat_nature?: string;
  default_deductibility_percent?: number | string;
  soggetto_emittente?: 'CC' | 'TZ';
  priority?: number;
  legal_reference?: string;
  is_active?: boolean;
}

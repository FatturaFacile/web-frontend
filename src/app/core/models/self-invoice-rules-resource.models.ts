import { ResourcePageQuery } from './resource.model';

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

export interface SelfInvoicesQuery extends ResourcePageQuery {
  search?: string;
}

export interface SelfInvoice {
  id?: string;
  tenant_id?: string | null;
  passive_invoice_id?: string | null;
  supplier_id?: string | null;
  document_type?: string;
  document_type_label?: string;
  legal_reference?: string;
  suggested_document_type?: string | null;
  is_type_overridden?: boolean;
  override_reason?: string | null;
  compliance_warnings?: ComplianceWarning[];
  status?: string;
  sdi_status?: string;
  deadline_urgency?: string;
  document_number?: string;
  fiscal_year?: number;
  sequential_number?: number;
  sectional_code?: string;
  integration_date?: string;
  operation_date?: string | null;
  receipt_date?: string | null;
  transmission_deadline_date?: string;
  regularization_trigger?: string | null;
  supplier_country_code?: string;
  supplier_region?: string;
  supplier_name?: string;
  supplier_vat_number?: string | null;
  supplier_fiscal_code?: string | null;
  supplier_address?: SupplierAddress | null;
  original_invoice_number?: string | null;
  original_invoice_date?: string | null;
  original_sdi_identifier?: string | null;
  original_currency?: string;
  original_net_amount?: number;
  original_vat_amount?: number;
  original_gross_amount?: number;
  exchange_rate?: number;
  exchange_rate_date?: string | null;
  exchange_rate_source?: string;
  currency?: string;
  taxable_amount_eur?: number;
  vat_amount_eur?: number;
  deductible_vat_eur?: number;
  non_deductible_vat_eur?: number;
  gross_amount_eur?: number;
  soggetto_emittente?: string;
  recipient_code?: string;
  sdi_identificativo?: string | null;
  sdi_filename?: string | null;
  xml_content?: string | null;
  xml_sha256?: string | null;
  sent_at?: string | null;
  delivered_at?: string | null;
  rejected_at?: string | null;
  rejection_code?: string | null;
  rejection_description?: string | null;
  sales_vat_entry_id?: string | null;
  purchase_vat_entry_id?: string | null;
  journal_entry_id?: string | null;
  is_vat_reconciled?: boolean;
  notes?: string | null;
  lines?: SelfInvoiceLine[] | null;
  sdi_logs?: SelfInvoiceSdiLog[] | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ComplianceWarning {
  code: string;
  severity: string;
  message: string;
}

export interface SupplierAddress {
  street: string | null;
  postal_code: string | null;
  city: string | null;
  province: string | null;
}

export interface SelfInvoiceLine {
  id?: string;
  line_number?: number;
  description?: string;
  transaction_nature?: string;
  quantity?: number;
  unit_price_original?: number;
  unit_price_eur?: number;
  taxable_amount_original?: number;
  taxable_amount_eur?: number;
  source_vat_nature?: string | null;
  vat_rate?: number;
  vat_nature?: string | null;
  vat_amount_eur?: number;
  deductibility_percent?: number;
  deductible_vat_eur?: number;
  non_deductible_vat_eur?: number;
  normative_reference?: string | null;
}

export interface SelfInvoiceSdiLog {
  id?: string;
  event_type?: string;
  from_status?: string | null;
  to_status?: string | null;
  sdi_identificativo?: string | null;
  sdi_filename?: string | null;
  error_code?: string | null;
  error_description?: string | null;
  created_at?: string | null;
}

export interface RecordSelfInvoiceSdiNotificationRequest {
  notification_type: 'NS' | 'RC' | 'MC' | 'DT' | 'AT' | 'MT' | 'NEC1' | 'NEC2' | 'EC' | 'SE';
  sdi_identificativo?: string;
  error_code?: string;
  error_description?: string;
}

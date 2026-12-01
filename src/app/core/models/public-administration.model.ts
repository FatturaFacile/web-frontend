import { ApiResponse, LaravelPaginationMeta } from './api.models';
import { InvoiceDetailResource } from './invoice.model';

/**
 * Public administration invoicing, CIG / CUP traceability and NSO orders (issue #285).
 * Every text of the feature comes from the translation store of the API (`PA.*` keys); the models carry codes only.
 */

export type PaIpaStatus = 'verified' | 'not_found' | 'inactive' | 'unavailable';
export type PaReferenceBlock = 'order' | 'contract' | 'convention' | 'receipt';
export type PaSplitExemption = 'reverse_charge' | 'no_vat' | 'withholding' | 'registry_excluded';
export type NsoOrderStatus =
  'received' | 'accepted' | 'rejected' | 'modified' | 'cancelled' | 'invoiced';
export type NsoCycle = 'simple' | 'complete' | 'pre_agreed';
export type NsoMatchStatus = 'matched' | 'partial' | 'unmatched';
export type NsoResponseAction = 'accept' | 'reject' | 'change' | 'cancel';

/** Pagination block of the list endpoints. */
export type PaPageMeta = LaravelPaginationMeta;

/** Patterns the backend validates the codes with (`catalogs.patterns` of the dictionary). */
export interface PaPatterns {
  cig: string;
  cup: string;
  ipa: string;
}

export interface PaCatalogs {
  cig_exemption_reasons: string[];
  reference_blocks: PaReferenceBlock[];
  nso_statuses: NsoOrderStatus[];
  nso_cycles: NsoCycle[];
  nso_match_statuses: NsoMatchStatus[];
  nso_actions: NsoResponseAction[];
  split_payment_exemptions: PaSplitExemption[];
  patterns: PaPatterns;
}

export interface PaDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: PaCatalogs;
}

/** An office of the IPA registry (`GET /public-administration/ipa/search`). */
export interface IpaOffice {
  id: string;
  office_code: string;
  office_name: string | null;
  administration_code: string | null;
  administration_name: string | null;
  fiscal_code: string | null;
  city: string | null;
  province: string | null;
  pec: string | null;
  is_healthcare: boolean;
  e_invoicing_active: boolean;
  split_payment_applicable: boolean | null;
  status: string | null;
  source: string | null;
  synced_at: string | null;
}

/** `GET /public-administration/ipa/lookup`. */
export interface IpaLookupResult {
  code: string;
  status: PaIpaStatus;
  source: string | null;
  reason: string | null;
  office: IpaOffice | null;
}

/** `POST /public-administration/contacts/{contact}/verify-ipa`. */
export interface IpaVerifyResult {
  status: PaIpaStatus;
  source: string | null;
  contact: Record<string, unknown>;
  office: IpaOffice | null;
}

/** Blocking rule broken by an invoice (`code` is the rule, `field` the form field it concerns). */
export interface PaValidationIssue {
  code: string;
  field: string | null;
  line: number | null;
  message: string;
}

/** `GET /public-administration/invoices/{invoice}/validation`. */
export interface PaInvoiceValidation {
  valid: boolean;
  format: 'FPA12' | 'FPR12' | string;
  public_administration: boolean;
  issues: PaValidationIssue[];
  schema_errors: string[];
}

export interface SplitPreviewRequest {
  contact_id: string;
  reverse_charge?: boolean;
  withholding_tax_enabled?: boolean;
  total_gross: string;
  total_tax: string;
  withholding_amount?: string;
  items: { tax_rate: number }[];
}

/** `POST /public-administration/split-payment/preview`. */
export interface SplitPreviewResult {
  public_administration: boolean;
  applies: boolean;
  reason: string | null;
  reason_label: string | null;
  total_gross: string;
  split_payment_vat: string;
  withholding_amount: string;
  net_payable: string;
}

export interface NsoSummary {
  total: number;
  by_status: Partial<Record<NsoOrderStatus, number>>;
  unmatched: number;
  to_invoice: number;
}

export interface NsoOrderLine {
  id: string;
  line_id: string;
  position: number | null;
  description: string | null;
  item_name: string | null;
  quantity: string;
  unit_code: string | null;
  unit_price: string;
  line_total: string;
  vat_rate: string;
  aic_code: string | null;
  dm_code: string | null;
  cpv_code: string | null;
  gtin: string | null;
  supplier_item_code: string | null;
  buyer_item_code: string | null;
  cig: string | null;
  cup: string | null;
  product_id: string | null;
  match_status: NsoMatchStatus | string;
  matched_by: string | null;
  sales_order_item_id: string | null;
}

export interface NsoOrderEvent {
  id: string;
  type: string;
  from_status: string | null;
  to_status: string | null;
  user_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string | null;
}

export interface NsoDelivery {
  name: string | null;
  street: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
  requested_date: string | null;
}

export interface NsoOrder {
  id: string;
  contact_id: string | null;
  sales_order_id: string | null;
  invoice_id: string | null;
  related_order_id: string | null;
  document_kind: string;
  cycle: NsoCycle | string | null;
  status: NsoOrderStatus;
  match_status: NsoMatchStatus;
  unmatched_reasons: string[];
  order_id: string;
  issue_date: string | null;
  buyer_endpoint_id: string | null;
  supplier_endpoint_id: string | null;
  agreement_code: string | null;
  /** Identification triplet that follows the order into the invoice: `<id>|<date>|<agreement code>`. */
  triplet: string | null;
  cig: string | null;
  cup: string | null;
  buyer_name: string | null;
  buyer_vat: string | null;
  buyer_fiscal_code: string | null;
  buyer_ipa_code: string | null;
  delivery: NsoDelivery;
  currency: string;
  total_net: string;
  total_gross: string;
  note: string | null;
  received_via: string | null;
  response_code: string | null;
  response_note: string | null;
  responded_at: string | null;
  lines_count?: number;
  lines?: NsoOrderLine[];
  events?: NsoOrderEvent[];
  created_at: string | null;
}

export interface NsoOrderFilters {
  status?: NsoOrderStatus;
  match_status?: NsoMatchStatus;
  cycle?: NsoCycle;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface NsoImportPayload {
  xml?: string;
  file?: File;
  cycle?: NsoCycle | null;
}

export interface NsoResolvePayload {
  contact_id?: string | null;
  /** Product id by NSO line id. */
  lines: Record<string, string>;
}

export interface NsoRespondLine {
  line_id: string;
  quantity: string;
  unit_price: string;
}

export interface NsoRespondPayload {
  action: NsoResponseAction;
  note?: string | null;
  lines?: NsoRespondLine[];
}

export interface NsoInvoiceResult {
  invoice: InvoiceDetailResource;
  order: NsoOrder;
}

export type PaEnvelope<T> = ApiResponse<T>;

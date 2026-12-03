/** Wire shapes of `/supplier-portal/self-billing`: amounts are exact decimal strings, dates `YYYY-MM-DD`. */

export interface AgreementDto {
  id: string;
  agreement_number: string;
  supplier_id: string;
  supplier_name?: string | null;
  status: string;
  fiscal_regime: string;
  document_type: string | null;
  source_type: string;
  frequency: string;
  effective_from: string;
  effective_to: string | null;
  series: { prefix: string; next_number: number; year: number | null; yearly_reset: boolean; padding: number };
  currency: string;
  document_language: string | null;
  supplier_fiscal_regime: string | null;
  default_vat_rate: string | null;
  default_vat_nature: string | null;
  vat_legal_reference: string | null;
  payment_terms_days: number;
  payment_terms_code: string | null;
  acceptance: {
    is_accepted: boolean;
    source: string | null;
    signed_on: string | null;
    reference: string | null;
    has_document: boolean;
    accepted_at: string | null;
    accepted_ip: string | null;
  };
  created_by: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  status_reason: string | null;
  last_period_to: string | null;
  next_run_on: string | null;
  last_run_at: string | null;
  notes: string | null;
}

export interface AgreementBody {
  supplier_id: string;
  agreement_number?: string;
  fiscal_regime: string;
  document_type?: string;
  source_type: string;
  frequency: string;
  effective_from: string;
  effective_to: string | null;
  series_prefix: string;
  series_start_number?: number;
  series_yearly_reset: boolean;
  series_padding: number;
  currency: string;
  document_language: string | null;
  supplier_fiscal_regime?: string;
  default_vat_rate?: number;
  default_vat_nature?: string;
  vat_legal_reference?: string;
  payment_terms_days: number;
  payment_terms_code?: string;
  notes?: string;
}

export interface SourceItemDto {
  kind: string;
  source_id: string;
  header_id: string | null;
  reference: string | null;
  description: string | null;
  quantity: string | number;
  uom: string | null;
  unit_price: string;
  net_amount: string;
  vat_rate: string | number;
  vat_nature: string | null;
  performance_date: string | null;
  currency: string;
}

export interface SourceGroupDto {
  agreement_id: string;
  agreement_number: string;
  supplier_id: string;
  source_type: string;
  currency: string;
  items: SourceItemDto[];
}

export interface VatBreakdownDto {
  rate: string | number;
  nature: string | null;
  legal_reference: string | null;
  taxable: string;
  tax: string;
}

export interface RunPreviewDto {
  agreement_id: string;
  supplier_id: string;
  period_from: string;
  period_to: string;
  currency: string;
  line_count: number;
  items: SourceItemDto[];
  total_net: string;
  total_tax: string;
  total_gross: string;
  vat_breakdown: VatBreakdownDto[];
}

export interface RunLineDto {
  line_number: number;
  source_kind: string;
  source_id: string;
  source_reference: string | null;
  description: string | null;
  quantity: string | number;
  uom: string | null;
  unit_price: string;
  net_amount: string;
  vat_rate: string | number;
  vat_nature: string | null;
  performance_date: string | null;
}

export interface RunDto {
  id: string;
  agreement_id: string;
  agreement_number: string;
  supplier_id: string;
  supplier_name?: string | null;
  status: string;
  trigger: string;
  fiscal_regime: string;
  document_type: string | null;
  source_type: string;
  period_from: string;
  period_to: string;
  currency: string;
  document_language: string | null;
  document_number: string | null;
  document_date: string | null;
  line_count: number;
  total_net: string;
  total_tax: string;
  total_gross: string;
  vat_breakdown: VatBreakdownDto[];
  payment_reference: string | null;
  payment_due_date: string | null;
  artifacts: {
    has_xml: boolean;
    has_pdf: boolean;
    xml_sha256: string | null;
    pdf_sha256: string | null;
    generation_count: number;
  };
  sdi: {
    file_name: string | null;
    identifier: string | null;
    status: string | null;
    sent_at: string | null;
    outcome_at: string | null;
    error: string | null;
  } | null;
  generated_at: string | null;
  issued_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_at: string | null;
  lines?: RunLineDto[];
}

export interface RunBody {
  agreement_id: string;
  period_from: string;
  period_to: string;
  source_ids?: string[];
  generate?: boolean;
}

export interface HistoryEventDto {
  id: string;
  event: string;
  from_status: string | null;
  to_status: string | null;
  actor_id: string | null;
  actor_type: string | null;
  payload: Record<string, unknown> | null;
  created_at: string | null;
}

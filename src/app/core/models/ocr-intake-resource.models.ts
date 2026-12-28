/** DTOs of the `OCR_INTAKE_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface CaptureRequest {
  file: File;
  document_category?:
    'supplier_invoice' | 'credit_note' | 'expense_receipt' | 'delivery_note' | 'other';
  client_reference?: string;
}

export interface OcrJob {
  id?: string;
  dms_document_id?: string;
  status?: string;
  source_channel?: string;
  document_category?: string;
  extraction_method?: string | null;
  ocr_provider_used?: string | null;
  overall_confidence_score?: number;
  llm_tokens_used?: number;
  vendor_id?: string | null;
  failure_reason?: string | null;
  confirmed_by_user_id?: string | null;
  confirmed_at?: string | null;
  resulting_entity_type?: string | null;
  resulting_entity_id?: string | null;
  created_at?: string | null;
}

export interface CreateDocumentRequest {
  dms_document_id: string;
  document_category?:
    'supplier_invoice' | 'credit_note' | 'expense_receipt' | 'delivery_note' | 'other';
}

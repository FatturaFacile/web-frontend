import { ResourcePageQuery } from './resource.model';

/** DTOs of the `AI_TOOLS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SuggestionsQuery extends ResourcePageQuery {
  status?:
    | 'pending'
    | 'auto_approved'
    | 'approved'
    | 'edited_approved'
    | 'rejected'
    | 'expired'
    | 'failed';
  kind?:
    | 'sales_quote'
    | 'purchase_order'
    | 'support_ticket'
    | 'contact'
    | 'accounting_coding'
    | 'reconciliation_match'
    | 'anomaly'
    | 'late_payment_risk'
    | 'churn_risk'
    | 'reorder'
    | 'cash_flow_alert';
}

export interface Suggestion {
  id: string;
  kind: string;
  workflow: string;
  source_type: string;
  source_reference: string | null;
  source_text: string | null;
  proposed_payload: unknown;
  field_confidences: unknown;
  confidence: number;
  amount: number | null;
  reasoning: string | null;
  citations: unknown;
  status: string;
  priority: string;
  provider_used: string | null;
  model_used: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_feedback: string | null;
  final_payload: unknown | null;
  resulting_entity_type: string | null;
  resulting_entity_id: string | null;
  expires_at: string | null;
  created_at: string | null;
}

export interface ExtractSuggestionsRequest {
  kind: 'sales_quote' | 'purchase_order' | 'support_ticket' | 'contact';
  source_type: 'email' | 'rfq' | 'delivery_note' | 'support_ticket' | 'document';
  text: string;
  source_reference?: string;
  locale?: 'it' | 'en' | 'de' | 'fr';
}

export interface ProposeAccountingCodingRequest {
  description: string;
  amount?: number | string;
  counterparty?: string;
  source_type: 'bank_transaction' | 'expense_receipt' | 'document';
  source_reference?: string;
}

export interface ProposeAccountingReconciliationRequest {
  limit?: number;
  with_anomaly_scan?: boolean;
}

export interface QueryCopilotRequest {
  question: string;
  mode?: 'auto' | 'analytics' | 'knowledge';
}

export interface CopilotAnswer {
  mode: string;
  answer: string | null;
  explanation: string | null;
  query: unknown | null;
  data: unknown | null;
  visualization: unknown | null;
  citations: unknown[];
}

export interface CreateCopilotDraftRequest {
  purpose: 'customer_email' | 'payment_reminder' | 'quote_cover_letter';
  language: 'it-CH' | 'de-CH' | 'fr-CH' | 'en' | 'it-IT';
  facts: unknown;
  instructions?: string;
}

export interface Draft {
  subject: string;
  body: string;
  locale: string;
}

export interface RebuildCopilotIndexRequest {
  limit?: number;
}

export interface IndexRebuild {
  queued: boolean;
  indexed: number;
  reused: number;
  removed: number;
}

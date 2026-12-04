/** CBI SEPA Direct Debit (#288): mandates and consent log, SEDA alignment, pre-notifications, collection batches, returns. */

export type SddScheme = 'CORE' | 'B2B';
export type SddSequenceType = 'FRST' | 'RCUR' | 'FNAL' | 'OOFF';
export type SddMandateStatus = 'active' | 'suspended' | 'revoked' | 'expired';
export type SddSedaStatus = 'not_sent' | 'pending' | 'confirmed' | 'rejected';
export type SddSequenceMode = 'RECURRENT' | 'ONE_OFF';
export type SddBatchStatus =
  'draft' | 'exported' | 'submitted' | 'settled' | 'partially_returned' | 'returned' | 'cancelled';
export type SddItemStatus = 'pending' | 'collected' | 'returned';
export type SddNoticeChannel = 'email' | 'document';
export type SedaMessageType = 'activation' | 'modification' | 'cancellation' | 'response';

export interface SddMandateEvent {
  id: string;
  event: string;
  payload: Record<string, unknown> | null;
  actor_id: string | null;
  occurred_at: string;
}

export interface SddMandate {
  id: string;
  customer_id: string;
  bank_account_id: string | null;
  mandate_reference: string;
  scheme: SddScheme;
  sequence_mode: SddSequenceMode;
  next_sequence_type: SddSequenceType;
  status: SddMandateStatus;
  signature_date: string;
  valid_until: string | null;
  debtor_name: string;
  debtor_iban: string;
  debtor_bic: string | null;
  creditor_identifier: string | null;
  notice_days: number;
  collections_count: number;
  first_submitted_at: string | null;
  last_collection_date: string | null;
  previous_mandate_reference: string | null;
  previous_debtor_iban: string | null;
  amendment_count: number;
  seda_status: SddSedaStatus;
  document_name: string | null;
  has_document: boolean;
  suspended_at: string | null;
  revoked_at: string | null;
  revocation_reason: string | null;
  events?: SddMandateEvent[];
  created_at?: string;
}

export interface SddMandatePayload {
  customer_id: string;
  bank_account_id?: string | null;
  mandate_reference: string;
  scheme: SddScheme;
  sequence_mode?: SddSequenceMode;
  signature_date: string;
  valid_until?: string | null;
  debtor_name: string;
  debtor_iban: string;
  debtor_bic?: string | null;
  creditor_identifier?: string | null;
  notice_days?: number | null;
}

export type SddMandateAmendment = Partial<
  Pick<
    SddMandatePayload,
    'mandate_reference' | 'debtor_name' | 'debtor_iban' | 'debtor_bic' | 'notice_days'
  >
>;

export interface SedaMessage {
  id: string;
  mandate_id: string;
  direction: 'outbound' | 'inbound';
  message_type: SedaMessageType;
  status: 'pending' | 'accepted' | 'rejected';
  reference: string;
  response_code: string | null;
  processed_at: string | null;
  created_at: string | null;
}

export interface SedaImportResult {
  accepted: number;
  rejected: number;
  unmatched: string[];
}

/** A receivable that can be collected under an active mandate, with the state of its advance notice. */
export interface SddCandidate {
  receivable_item_id: string;
  customer_id: string;
  document_number: string | null;
  due_date: string;
  amount: string;
  currency: string;
  mandate_id: string;
  mandate_reference: string;
  debtor_name: string;
  notice_days: number;
  notice_valid: boolean;
  notified_at: string | null;
}

export interface SddPreNotification {
  id: string;
  mandate_id: string;
  receivable_item_id: string;
  mandate_reference: string;
  amount: string;
  currency: string;
  collection_date: string;
  channel: SddNoticeChannel;
  recipient: string | null;
  status: 'sent' | 'failed';
  notice_days: number;
  error: string | null;
  notified_at: string;
}

export interface SddPreNotificationResult {
  sent: number;
  failed: number;
  too_late: number;
}

export interface SddBatchItem {
  id: string;
  mandate_id: string;
  receivable_item_id: string;
  amount: string;
  sequence_type: SddSequenceType;
  end_to_end_id: string;
  remittance_info: string | null;
  status: SddItemStatus;
  return_reason_code: string | null;
  returned_at: string | null;
}

export interface SddBatch {
  id: string;
  bank_account_id: string;
  batch_reference: string;
  scheme: SddScheme;
  collection_date: string;
  creditor_identifier: string;
  cbi_cuc: string | null;
  status: SddBatchStatus;
  currency: string;
  items_count: number;
  total_amount: string;
  message_id: string | null;
  xml_sha256: string | null;
  prenotification_waived: boolean;
  exported_at: string | null;
  submitted_at: string | null;
  items?: SddBatchItem[];
  created_at?: string;
}

export interface SddBatchPayload {
  bank_account_id: string;
  scheme: SddScheme;
  collection_date: string;
  receivable_item_ids: string[];
  creditor_identifier?: string | null;
  cbi_cuc?: string | null;
  waive_prenotification?: boolean;
}

export interface SddReturn {
  id: string;
  collection_item_id: string;
  mandate_id: string;
  receivable_item_id: string;
  reason_code: string;
  reason_description: string | null;
  amount: string;
  bank_fee: string;
  source_file: string | null;
  mandate_action: 'revoke' | 'suspend' | null;
  reversal_journal_id: string | null;
  processed_at: string;
}

export interface SddReturnImportResult {
  processed: number;
  already_processed: number;
  unmatched: string[];
  events: SddReturn[];
}

export interface SddReturnPayload {
  collection_item_id: string;
  reason_code: string;
  description?: string | null;
  bank_fee?: string | null;
  value_date?: string | null;
}

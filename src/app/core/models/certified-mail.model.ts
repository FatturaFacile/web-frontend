/**
 * Certified mail gateway (Mod 306, issue #552): Italian PEC / REM and Swiss IncaMail / PrivaSphere mailboxes, legal
 * act triage, cryptographic proofs and peremptory deadlines: `/api/v1/certified-mail`.
 * Amounts are decimal strings, instants ISO-8601, dates `YYYY-MM-DD`.
 */

export interface CertifiedMailEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: CertifiedMailPageMeta;
}

export interface CertifiedMailPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export type CertifiedMailProviderType = 'pec_it' | 'incamail_ch' | 'privasphere_ch';
export type CertifiedMailJurisdiction = 'IT' | 'CH';
export type CertifiedMailDirection = 'inbound' | 'outbound';
export type CertifiedMailLanguage = 'it' | 'de' | 'fr' | 'en';
export type CertifiedMailConnectionStatus = 'never' | 'ok' | 'failed';
export type CertifiedMailActCategory =
  | 'tax_assessment_cartella'
  | 'debt_enforcement_precetto'
  | 'third_party_garnishment'
  | 'court_summons_decree'
  | 'formal_notice_diffida'
  | 'contract_termination'
  | 'authority_data_request'
  | 'public_tender_bando'
  | 'ordinary_certified_comm';
export type CertifiedMailSignatureStatus =
  'valid' | 'invalid' | 'expired_cert' | 'untrusted_ca' | 'missing_signature';
export type CertifiedMailTriageStatus =
  'unassigned' | 'assigned' | 'in_progress' | 'replied' | 'archived' | 'false_positive';
export type CertifiedMailUrgency =
  'critical_red' | 'warning_amber' | 'normal_green' | 'expired_black';
export type CertifiedMailPreservationState = 'none' | 'pending' | 'batched' | 'preserved';
export type CertifiedMailReceiptType =
  | 'accettazione'
  | 'non_accettazione'
  | 'presa_in_carico'
  | 'avvenuta_consegna'
  | 'mancata_consegna'
  | 'rilevazione_virus'
  | 'preavviso_errore_consegna'
  | 'dispatch_receipt'
  | 'delivery_receipt'
  | 'read_receipt'
  | 'delivery_failure';
export type CertifiedMailEntityType =
  'customer' | 'supplier' | 'employee' | 'legal_case' | 'project';
export type CertifiedMailDownloadKind = 'eml' | 'postacert' | 'daticert' | 'signature';
export type CertifiedMailTimelineKey = 'accepted' | 'delivered' | 'read' | 'failed' | 'preserved';

export interface CertifiedMailComplianceFlags {
  zertes: boolean;
  oel_lp: boolean;
  schkg: boolean;
  lp: boolean;
}

export interface CertifiedMailPreset {
  code: string;
  provider_type: CertifiedMailProviderType;
  jurisdiction: CertifiedMailJurisdiction;
  label: string;
  imap_host: string | null;
  imap_port: number | null;
  smtp_host: string | null;
  smtp_port: number | null;
}

export interface CertifiedMailAccount {
  id: string;
  name: string;
  provider_type: CertifiedMailProviderType;
  preset: string | null;
  jurisdiction: CertifiedMailJurisdiction;
  address: string;
  imap_host: string | null;
  imap_port: number | null;
  imap_encryption: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_encryption: string | null;
  username: string | null;
  has_password: boolean;
  api_base_url: string | null;
  has_api_key: boolean;
  organization_certificate_subject: string | null;
  compliance_flags: CertifiedMailComplianceFlags;
  polling_interval_minutes: number;
  default_assignee_user_id: string | null;
  default_assignee_role: string | null;
  auto_archive: boolean;
  is_active: boolean;
  connection_status: CertifiedMailConnectionStatus;
  last_sync_at: string | null;
  last_error: string | null;
  created_at?: string;
}

/** Write payload of an account: the account fields plus the write-only secrets. */
export interface CertifiedMailAccountPayload {
  name: string;
  provider_type: CertifiedMailProviderType;
  preset: string | null;
  jurisdiction: CertifiedMailJurisdiction;
  address: string;
  imap_host: string | null;
  imap_port: number | null;
  imap_encryption: string | null;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_encryption: string | null;
  username: string | null;
  password?: string | null;
  api_base_url: string | null;
  api_key?: string | null;
  organization_certificate?: string | null;
  compliance_flags: CertifiedMailComplianceFlags;
  polling_interval_minutes: number;
  default_assignee_user_id: string | null;
  default_assignee_role: string | null;
  auto_archive: boolean;
  is_active: boolean;
}

export interface CertifiedMailConnectionResult {
  ok: boolean;
  message: string;
  details: Record<string, unknown>;
}

export interface CertifiedMailSyncResult {
  fetched: number;
  new_messages: number;
  errors: string[];
}

export interface CertifiedMailLinkedEntity {
  type: CertifiedMailEntityType;
  id: string;
  label: string;
}

export interface CertifiedMailUserRef {
  id: string;
  name: string;
}

export interface CertifiedMailMessage {
  id: string;
  account_id: string;
  account_name: string;
  direction: CertifiedMailDirection;
  provider_type: CertifiedMailProviderType;
  subject: string;
  from_address: string;
  to_addresses: string[];
  received_at: string | null;
  sent_at: string | null;
  act_category: CertifiedMailActCategory;
  confidence: number | string | null;
  language: CertifiedMailLanguage | null;
  issuing_authority: string | null;
  amount: string | null;
  currency: 'EUR' | 'CHF' | null;
  signature_status: CertifiedMailSignatureStatus;
  receipt_status: CertifiedMailReceiptType | null;
  triage_status: CertifiedMailTriageStatus;
  assigned_user: CertifiedMailUserRef | null;
  assigned_role: string | null;
  linked_entity: CertifiedMailLinkedEntity | null;
  urgency_level: CertifiedMailUrgency | null;
  next_due_at: string | null;
  escalation_level: number;
  is_escalated: boolean;
  preservation_state: CertifiedMailPreservationState;
  has_attachments: boolean;
}

export interface CertifiedMailDaticert {
  identificativo: string | null;
  tipo: string | null;
  errore: string | null;
  gestore_emittente: string | null;
  data: string | null;
  ora: string | null;
  oggetto: string | null;
  mittente: string | null;
  destinatari: string[] | null;
}

export interface CertifiedMailSignature {
  status: CertifiedMailSignatureStatus;
  signer_dn: string | null;
  issuer_dn: string | null;
  serial_number: string | null;
  valid_from: string | null;
  valid_to: string | null;
  verified_at: string | null;
  error: string | null;
}

export interface CertifiedMailHashes {
  eml: string | null;
  postacert: string | null;
  daticert: string | null;
  signature: string | null;
}

export interface CertifiedMailReceipt {
  id: string;
  receipt_type: CertifiedMailReceiptType;
  issued_at: string | null;
  identifier: string | null;
  error_code: string | null;
  delivery_mode: string | null;
  issuer: string | null;
  proof_token: string | null;
  signature_status: CertifiedMailSignatureStatus;
}

export interface CertifiedMailAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string | null;
  extracted_text_preview: string | null;
  kind: string;
}

export interface CertifiedMailTimelineEntry {
  key: CertifiedMailTimelineKey;
  at: string | null;
  label_key?: string;
}

export interface CertifiedMailPreservation {
  state: CertifiedMailPreservationState;
  batch_id: string | null;
  preserved_at: string | null;
  hash: string | null;
}

export type CertifiedMailDeadlineUnit = 'days' | 'months';

export interface CertifiedMailDeadline {
  id: string;
  message_id: string;
  message_subject: string | null;
  clause_excerpt: string;
  rule_code: string;
  offset_value: number | null;
  offset_unit: CertifiedMailDeadlineUnit | null;
  start_date: string | null;
  due_at: string | null;
  calendar_adjusted: boolean;
  calendar_jurisdiction: CertifiedMailJurisdiction | null;
  urgency_level: CertifiedMailUrgency;
  days_remaining: number | null;
  is_immediate: boolean;
  acknowledged_at: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
  task_id: string | null;
  escalation_level: number;
  escalated_at: string | null;
}

export interface CertifiedMailMessageDetail extends CertifiedMailMessage {
  message_id: string;
  pec_message_id: string | null;
  thread_id: string | null;
  headers: Record<string, string>;
  body_text: string | null;
  tax_id: string | null;
  case_reference: string | null;
  summary: string | null;
  acknowledged_at: string | null;
  taken_charge_at: string | null;
  daticert: CertifiedMailDaticert | null;
  signature: CertifiedMailSignature;
  hashes: CertifiedMailHashes;
  receipts: CertifiedMailReceipt[];
  deadlines: CertifiedMailDeadline[];
  attachments: CertifiedMailAttachment[];
  preservation: CertifiedMailPreservation;
  timeline: CertifiedMailTimelineEntry[];
}

export interface CertifiedMailMessageFilters {
  account_id?: string | null;
  direction?: CertifiedMailDirection | null;
  provider_type?: CertifiedMailProviderType | null;
  act_category?: CertifiedMailActCategory | null;
  urgency_level?: CertifiedMailUrgency | null;
  triage_status?: CertifiedMailTriageStatus | null;
  linked_entity_type?: CertifiedMailEntityType | null;
  linked_entity_id?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  q?: string | null;
  sort?: string | null;
  /** Client-only quick filter: only the messages escalated for more than 24 hours. */
  escalated?: boolean | null;
  page?: number;
  per_page?: number;
}

export interface CertifiedMailDeadlineFilters {
  urgency_level?: CertifiedMailUrgency | null;
  status?: 'open' | 'resolved' | null;
  message_id?: string | null;
  due_from?: string | null;
  due_to?: string | null;
  page?: number;
  per_page?: number;
}

export interface CertifiedMailAssignPayload {
  user_id?: string | null;
  role?: string | null;
}

export interface CertifiedMailReplyPayload {
  subject: string;
  body: string;
  template_id?: string | null;
  to_addresses?: string[];
  attachments?: File[];
}

export interface CertifiedMailEntityOption {
  id: string;
  label: string;
}

export interface CertifiedMailDashboardStats {
  urgency: Record<CertifiedMailUrgency, number>;
  escalated_over_24h: number;
  unassigned: number;
  unacknowledged: number;
  unverified_signatures: number;
  pending_preservation: number;
  overdue_deadlines: number;
  accounts: {
    id: string;
    name: string;
    provider_type: CertifiedMailProviderType;
    connection_status: CertifiedMailConnectionStatus;
    last_sync_at: string | null;
  }[];
}

export interface CertifiedMailTemplate {
  id: string;
  code: string;
  jurisdiction: CertifiedMailJurisdiction;
  locale: CertifiedMailLanguage;
  name: string;
  subject_template: string;
  body_template: string;
  applicable_categories: CertifiedMailActCategory[];
  variables: string[];
  is_active: boolean;
  is_system: boolean;
}

export type CertifiedMailTemplatePayload = Omit<CertifiedMailTemplate, 'id' | 'is_system'>;

export interface CertifiedMailRenderedTemplate {
  subject: string;
  body: string;
  variables: Record<string, string>;
}

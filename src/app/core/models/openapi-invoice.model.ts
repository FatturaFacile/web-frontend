/** Wire types of the OpenAPI.com Invoice module (invoice.openapi.com): settings, company configurations, invoices, receipts, stores, reporting and logs. */

export const OAI_ENVIRONMENTS = ['sandbox', 'production'] as const;
export type OaiEnvironment = (typeof OAI_ENVIRONMENTS)[number];

export const OAI_CONFIGURABLE_COUNTRIES = ['IT', 'FR', 'DE', 'BE'] as const;
export type OaiConfigurableCountry = (typeof OAI_CONFIGURABLE_COUNTRIES)[number];

export const OAI_INVOICE_COUNTRIES = ['IT', 'FR', 'DE', 'BE', 'WW'] as const;
export type OaiInvoiceCountry = (typeof OAI_INVOICE_COUNTRIES)[number];

export const OAI_FOREIGN_COUNTRIES = ['FR', 'DE', 'BE', 'WW'] as const;
export type OaiForeignCountry = (typeof OAI_FOREIGN_COUNTRIES)[number];

export const OAI_INVOICE_STATES = [
  'QUEUED',
  'NEW',
  'SENT',
  'RECEIVED',
  'DONE',
  'ERROR',
  'FAILED',
] as const;
export type OaiInvoiceState = (typeof OAI_INVOICE_STATES)[number];

export const OAI_DIRECTIONS = ['incoming', 'outgoing'] as const;
export type OaiDirection = (typeof OAI_DIRECTIONS)[number];

export const OAI_RECEIPT_KINDS = ['receipt', 'e-receipt'] as const;
export type OaiReceiptKind = (typeof OAI_RECEIPT_KINDS)[number];

export const OAI_RECEIPT_STATUSES = [
  'new',
  'retry',
  'submitted',
  'ready',
  'failed',
  'voided',
  'waiting',
  'sent',
  'error',
] as const;
export type OaiReceiptStatus = (typeof OAI_RECEIPT_STATUSES)[number];

export const OAI_RECEIPT_TYPES = ['sale', 'return', 'void'] as const;
export type OaiReceiptType = (typeof OAI_RECEIPT_TYPES)[number];

export const OAI_VAT_RATE_CODES = [
  '4',
  '5',
  '10',
  '22',
  '2',
  '6.4',
  '7',
  '7.3',
  '7.5',
  '7.65',
  '7.95',
  '8.3',
  '8.5',
  '8.8',
  '9.5',
  '12.3',
  'N1',
  'N2',
  'N3',
  'N4',
  'N5',
  'N6',
] as const;

export const OAI_STORE_ACTIONS = [
  'close',
  'emergency-report',
  'offline-communication',
  'inactivity-communication',
] as const;
export type OaiStoreAction = (typeof OAI_STORE_ACTIONS)[number];

export const OAI_STORE_DISCARD_REASONS = [
  'pem-hardware-problems',
  'pem-software-problems',
  'pem-communication-problems',
  'pem-lifecycle-end',
  'contract-terminated',
  'integrity-failure',
  'other',
] as const;

export const OAI_FR_RESPONSE_STATUSES = [
  'accepted',
  'in_process',
  'partially_accepted',
  'disputed',
  'rejected',
  'payment_sent',
] as const;
export type OaiFrResponseStatus = (typeof OAI_FR_RESPONSE_STATUSES)[number];

export const OAI_FR_REASON_CODES = [
  'not_recognized',
  'reference',
  'legal',
  'receiver_unknown',
  'quality',
  'delivery',
  'price',
  'quantity',
  'item',
  'payment_terms',
  'not_registered',
  'financial',
  'other',
] as const;

export const OAI_WEBHOOK_STATUSES = ['received', 'processed', 'ignored', 'failed'] as const;
export type OaiWebhookStatus = (typeof OAI_WEBHOOK_STATUSES)[number];

export const OAI_IMPORT_SDI_STATUSES = [
  'DELIVERED',
  'ACCEPTED',
  'REJECTED',
  'TERMS_EXPIRED',
  'NOT_DELIVERED',
] as const;

export const OAI_CONNECTION_STATUSES = ['unknown', 'connected', 'failed'] as const;
export type OaiConnectionStatus = (typeof OAI_CONNECTION_STATUSES)[number];

export interface OaiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: OaiPageMeta;
}

export interface OaiPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  queue_window?: OaiQueueWindow;
}

export interface OaiQueueWindow {
  active: boolean;
  timezone: string;
  from: string;
  to: string;
}

/** RFC 7807 problem of a refusal: `code` picks the dictionary key, `remote_*` carry what OpenAPI.com answered. */
export interface OaiProblem {
  code?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  remote_status?: number;
  remote_message?: string;
  remote_code?: string | null;
  remote_errors?: unknown;
}

export interface OaiSettings {
  id: string;
  is_enabled: boolean;
  environment: OaiEnvironment;
  base_url: string;
  has_api_token: boolean;
  timeout_seconds: number;
  auto_sync_invoices: boolean;
  enabled_countries: OaiConfigurableCountry[];
  webhook_url: string;
  /** Shown once, right after a rotation. */
  webhook_secret: string | null;
  connection_status: OaiConnectionStatus;
  last_connection_tested_at: string | null;
  last_connection_latency_ms: number | null;
  last_connection_message: string | null;
}

export interface OaiSettingsPayload {
  is_enabled?: boolean;
  environment?: OaiEnvironment;
  api_token?: string;
  timeout_seconds?: number;
  auto_sync_invoices?: boolean;
  enabled_countries?: OaiConfigurableCountry[];
}

export interface OaiConnectionCheck {
  country: string;
  ok: boolean;
  latency_ms: number | null;
  configurations: number | null;
  message: string | null;
  code: string | null;
}

export interface OaiConnectionTest {
  result: {
    status: OaiConnectionStatus;
    latency_ms: number | null;
    message: string;
    checks: OaiConnectionCheck[];
  };
  settings: OaiSettings;
}

export interface OaiMeta {
  countries: OaiInvoiceCountry[];
  configurable_countries: OaiConfigurableCountry[];
  environments: OaiEnvironment[];
  callback_events: Record<string, string[]>;
  store_actions: OaiStoreAction[];
  receipt_queue_window: OaiQueueWindow;
}

export interface OaiDashboard {
  invoices_by_state: Record<string, number>;
  invoices_by_country: Record<string, number>;
  invoices_failed: number;
  invoices_in_flight: number;
  receipts_by_status: Record<string, number>;
  configurations: number;
  cashiers: number;
  webhooks_failed: number;
  webhooks_received: number;
  api_calls_failed_24h: number;
  api_calls_24h: number;
}

export interface OaiAddress {
  street_address?: string;
  street_number?: string;
  zip_code?: string;
  city?: string;
  province?: string;
  country?: string;
}

export interface OaiCashRegister {
  cr_id?: string;
  label: string;
  status?: 'PENDING' | 'ONLINE' | 'ERROR';
}

export interface OaiStore {
  store_id?: string;
  label: string;
  address?: OaiAddress;
  cash_registers?: OaiCashRegister[];
  status?: string;
  operational_status?: string;
  pem_serial?: string;
  active?: boolean;
  paid_until?: string | null;
}

export interface OaiCallbackBinding {
  event: string;
  callback: Record<string, unknown>;
}

export interface OaiConfiguration {
  id: string;
  country: OaiConfigurableCountry;
  fiscal_id: string;
  remote_id: string | null;
  vat_id: string | null;
  name: string;
  email: string;
  active: boolean;
  flags: Record<string, boolean>;
  address: OaiAddress | null;
  stores: OaiStore[];
  api_configurations: OaiCallbackBinding[];
  receipts_tax_code: string | null;
  annuaire: Record<string, unknown> | null;
  webhooks_registered_at: string | null;
  last_synced_at: string | null;
}

export interface OaiConfigurationPayload {
  country: OaiConfigurableCountry;
  fiscal_id: string;
  vat_id?: string;
  name: string;
  email: string;
  customer_invoice?: boolean;
  supplier_invoice?: boolean;
  receipts?: boolean;
  e_receipts?: boolean;
  legal_storage?: boolean;
  merchant_address?: OaiAddress;
  address?: OaiAddress;
  stores?: { label: string; cash_registers?: { label: string }[] }[];
  receipts_authentication?: { taxCode: string; password: string; pin: string };
  bind_callbacks?: boolean;
}

export type OaiConfigurationChanges = Partial<
  Omit<OaiConfigurationPayload, 'country' | 'fiscal_id' | 'name' | 'email' | 'vat_id'>
>;

export interface OaiAnnuairePayload {
  start_date?: string;
  company: { name: string; legal_form: string; registered_address: string };
  signatory: { name: string; surname: string; title: string; email: string };
  proof_of_authority: string;
  place?: string;
  previous_platform?: { name: string; siren: string };
}

export interface OaiAttachment {
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  stored: boolean;
}

export interface OaiInvoiceEvent {
  id: string;
  source: 'api' | 'webhook' | 'sync' | 'local';
  state: string | null;
  external_status: string | null;
  message: string | null;
  payload: Record<string, unknown> | null;
  occurred_at: string;
}

export interface OaiInvoice {
  id: string;
  country: OaiInvoiceCountry;
  remote_id: string | null;
  direction: OaiDirection;
  state: OaiInvoiceState;
  external_status: string | null;
  fiscal_id: string | null;
  document_type: string | null;
  document_number: string | null;
  issue_date: string | null;
  currency: string;
  total_amount_excluding_tax: string | null;
  total_tax_amount: string | null;
  total_amount_including_tax: string | null;
  transmission_id: string | null;
  sender: Record<string, unknown> | null;
  recipient: Record<string, unknown> | null;
  details: Record<string, unknown> | null;
  attachments: OaiAttachment[];
  has_xml: boolean;
  has_pdf: boolean;
  local_invoice_id: string | null;
  simulated: boolean;
  attempts: number;
  error_code: string | null;
  error_message: string | null;
  transmitted_at: string | null;
  last_synced_at: string | null;
  created_at: string | null;
  events?: OaiInvoiceEvent[];
}

export interface OaiInvoiceFilters {
  country?: OaiInvoiceCountry;
  direction?: OaiDirection;
  state?: string;
  document_number?: string;
  fiscal_id?: string;
  issue_from?: string;
  issue_to?: string;
  page?: number;
  per_page?: number;
}

export interface OaiXmlValidation {
  valid: boolean;
  message: string | null;
  details: unknown;
  document: Record<string, string | number | null> | null;
}

export interface OaiItalianSendPayload {
  xml: string;
  local_invoice_id?: string;
  send_now?: boolean;
  signature_user?: string;
  signature_password?: string;
}

export interface OaiForeignInvoiceLine {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  [key: string]: unknown;
}

export interface OaiForeignInvoicePayload {
  document_number: string;
  issue_date: string;
  currency?: string;
  type?: string;
  total_amount_excluding_tax?: number;
  total_tax_amount?: number;
  total_amount_including_tax: number;
  total_payable_amount?: number;
  sender: Record<string, unknown> & { name: string };
  recipient: Record<string, unknown> & { name: string };
  invoice_lines: OaiForeignInvoiceLine[];
  payment_means?: Record<string, unknown>[];
  tax_subtotals?: Record<string, unknown>[];
  local_invoice_id?: string;
}

export interface OaiImportPayload {
  invoice: string;
  details?: {
    sdi_id?: string;
    sdi_filename?: string;
    sdi_status?: (typeof OAI_IMPORT_SDI_STATUSES)[number];
    sdi_message?: string;
    sdi_update_date?: string;
    invoice_date?: string;
  };
}

export interface OaiFrResponsePayload {
  status: OaiFrResponseStatus;
  reason_code?: string;
  reason?: string;
  effective_date?: string;
}

export interface OaiSyncResult {
  synced?: number;
  removed?: number;
  created?: number;
  updated?: number;
  pages?: number;
}

export interface OaiReceiptItem {
  id?: string | number;
  quantity: number | string;
  description: string;
  unit_price: number | string;
  vat_rate_code?: string;
  discount?: number | string;
  complimentary?: boolean;
  sku?: string;
  return?: number;
  total_amount?: number;
}

export interface OaiReceipt {
  id: string;
  kind: OaiReceiptKind;
  remote_id: string | null;
  fiscal_id: string | null;
  type: OaiReceiptType;
  status: string;
  document_number: string | null;
  document_date: string | null;
  total_amount: string | null;
  parent_receipt_id: string | null;
  store_id: string | null;
  cr_id: string | null;
  cashier_id: string | null;
  is_voidable: boolean;
  is_returnable: boolean;
  items: OaiReceiptItem[];
  error_code: string | null;
  error_message: string | null;
  queued_window_notice_at: string | null;
  last_synced_at: string | null;
  created_at: string | null;
}

export interface OaiReceiptFilters {
  type?: string;
  status?: string;
  document_number?: string;
  fiscal_id?: string;
  store_id?: string;
  page?: number;
  per_page?: number;
}

export interface OaiReceiptPayload {
  fiscal_id: string;
  items: OaiReceiptItem[];
  cash_payment_amount?: number | string;
  electronic_payment_amount?: number | string;
  ticket_restaurant_payment_amount?: number | string;
  ticket_restaurant_quantity?: number;
  goods_uncollected_amount?: number | string;
  services_uncollected_amount?: number | string;
  invoice_issuing?: boolean;
  discount?: number | string;
  lottery_code?: string;
  cashier_id?: string;
  store_id?: string;
  cr_id?: string;
  customer_tax_code?: string;
  additional_text?: string;
}

export interface OaiReturnPayload {
  items: { id: string | number; quantity: number }[];
  cashier_id?: string;
  store_id?: string;
  cr_id?: string;
}

export interface OaiReturnableItem {
  id?: string | number;
  description?: string;
  quantity?: number | string;
  returnable_quantity?: number | string;
  [key: string]: unknown;
}

export interface OaiCashier {
  id: string;
  remote_id: string;
  fiscal_id: string | null;
  name: string;
  email: string;
  status: string | null;
}

export interface OaiCashierPayload {
  email: string;
  name: string;
  fiscal_id: string;
}

export interface OaiStoreEvent {
  id: string;
  remote_id: string | null;
  fiscal_id: string | null;
  store_id: string;
  pem_serial: string | null;
  action: OaiStoreAction;
  request_data: Record<string, unknown> | null;
  response: Record<string, unknown> | null;
  occurred_at: string | null;
}

export interface OaiStoreActionPayload {
  fiscal_id?: string;
  outage_started_at?: string;
  reason?: string;
  notes?: string;
  start_at?: string;
  end_at?: string;
  datetime?: string;
  documents_count?: number;
  cash_payment_amount?: string;
  electronic_payment_amount?: string;
  entries?: { vat_rate_code?: string; vat_amount?: string; partial_amount: string }[];
}

export interface OaiEreport {
  id: string;
  kind: 'report' | 'payment_received' | 'payment_notification';
  remote_id: string | null;
  fiscal_id: string | null;
  type_code: string | null;
  document_id: string | null;
  state: string | null;
  payload: Record<string, unknown> | null;
  error_code: string | null;
  error_message: string | null;
  last_synced_at: string | null;
  created_at: string | null;
}

export interface OaiEreportPayload {
  fiscal_id: string;
  type_code: 'IN' | 'RE';
  document_id: string;
  issue_date?: string;
  transaction_report?: Record<string, unknown>;
  payment_report?: Record<string, unknown>;
}

export interface OaiApiLog {
  id: string;
  method: string;
  path: string;
  environment: string;
  status_code: number | null;
  success: boolean;
  attempts: number;
  duration_ms: number;
  request_summary: Record<string, unknown> | null;
  response_summary: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string | null;
}

export interface OaiWebhookEvent {
  id: string;
  event: string;
  resource: string | null;
  remote_id: string | null;
  status: OaiWebhookStatus;
  attempts: number;
  payload: Record<string, unknown> | null;
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
}

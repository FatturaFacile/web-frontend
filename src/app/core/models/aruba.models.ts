/** Aruba Fatturazione Elettronica API v2 (module ArubaEInvoicing of the API): contracts of the settings, invoices, notifications and the demo simulator. */

export type ArubaEnvironment = 'demo' | 'production';

/** Direction of an invoice: `out` is sent to the SDI, `in` is received from it. */
export type ArubaDirection = 'out' | 'in';

/** Invoice states of Aruba; `received` is the state of every invoice that arrives from the SDI. */
export const ARUBA_INVOICE_STATUSES = [
  'processing',
  'processing_error',
  'sent',
  'rejected',
  'not_delivered',
  'undeliverable_address',
  'delivered',
  'accepted',
  'refused',
  'deadline_expired',
  'received',
] as const;
export type ArubaInvoiceStatus = (typeof ARUBA_INVOICE_STATUSES)[number];

/** SDI notification types; NE carries the buyer outcome, MT the metadata of a received invoice. */
export const ARUBA_NOTIFICATION_TYPES = ['NS', 'RC', 'MC', 'NE', 'DT', 'AT', 'MT'] as const;
export type ArubaNotificationType = (typeof ARUBA_NOTIFICATION_TYPES)[number];

/** Notifications the SDI simulator of the demo environment can send. */
export const ARUBA_SIMULATED_NOTIFICATIONS = [
  'NS',
  'MC',
  'AT',
  'RC',
  'NE_EC01',
  'NE_EC02',
  'DT',
] as const;
export type ArubaSimulatedNotification = (typeof ARUBA_SIMULATED_NOTIFICATIONS)[number];

/** Archive types of the bulk download. */
export const ARUBA_DOWNLOAD_TYPES = [
  'DownloadXml',
  'DownloadP7m',
  'DownloadPdf',
  'DownloadNotifications',
  'DownloadAchiving',
  'ReportExcel',
] as const;
export type ArubaDownloadType = (typeof ARUBA_DOWNLOAD_TYPES)[number];

export const ARUBA_COMUNICATION_TYPES = ['LI', 'DF'] as const;
export type ArubaComunicationType = (typeof ARUBA_COMUNICATION_TYPES)[number];

export type ArubaEsitoCode = 'EC01' | 'EC02';
export type ArubaEsitoStatus = 'submitted' | 'processing' | 'ok' | 'failed';
export type ArubaComfinStatus = 'submitted' | 'completed' | 'failed';
export type ArubaDownloadStatus = 'requested' | 'ready' | 'failed';

export interface ArubaQuota {
  used: number;
  limit: number;
  remaining: number;
  resets_in_seconds: number;
}

export interface ArubaUserInfo {
  userDescription?: string;
  countryCode?: string;
  vatCode?: string;
  fiscalCode?: string;
  pec?: string;
  accountStatus?: { expired?: boolean; expirationDate?: string | null };
  usageStatus?: { usedSpaceKB?: number; maxSpaceKB?: number };
}

/** Settings of the company (`GET /settings/aruba`). Credentials and tokens are never returned; the webhook secret is shown to the administrator. */
export interface ArubaConfiguration {
  id: string | null;
  environment: ArubaEnvironment;
  has_credentials: boolean;
  username_hint?: string;
  codice_destinatario: string;
  reference_recipient_code: string;
  sender_vat_code?: string | null;
  sender_country_code?: string;
  auto_sign?: boolean;
  enabled?: boolean;
  tier?: number;
  tiers: Record<string, { hourly: number; annual: number }>;
  hourly_quota?: ArubaQuota;
  annual_limit?: number;
  used_space_kb?: number | null;
  max_space_kb?: number | null;
  token_valid?: boolean;
  access_token_expires_at?: string | null;
  user_info?: ArubaUserInfo | null;
  simulator_available?: boolean;
  webhook_urls: Record<string, string>;
  webhook_secret: string | null;
  last_signin_at?: string | null;
  last_connection_test_at?: string | null;
  last_sync_out_at?: string | null;
  last_sync_in_at?: string | null;
  last_multicedenti_sync_at?: string | null;
  last_usage_update_at?: string | null;
  last_error?: string | null;
}

export interface ArubaConfigurationInput {
  environment: ArubaEnvironment;
  username?: string | null;
  password?: string | null;
  codice_destinatario?: string | null;
  sender_vat_code?: string | null;
  sender_country_code?: string | null;
  auto_sign?: boolean;
  enabled?: boolean;
  tier?: number;
  activate_channel?: boolean;
}

export interface ArubaConnectionTest {
  ok: boolean;
  error: string | null;
  configuration: ArubaConfiguration;
}

export interface ArubaParty {
  description: string | null;
  vat_code: string | null;
  fiscal_code: string | null;
}

/** Error of the asynchronous checks of the SDI on a sent invoice. */
export interface ArubaAsyncError {
  code?: string;
  errorCode?: string;
  description?: string;
  errorDescription?: string;
}

export interface ArubaNotification {
  id: string;
  transmission_id: string | null;
  direction: ArubaDirection;
  notify_type: ArubaNotificationType | string;
  filename: string;
  invoice_filename: string | null;
  sdi_id: string | null;
  result: string | null;
  outcome_code: ArubaEsitoCode | null;
  notified_at: string | null;
  xml_content: string | null;
}

export interface ArubaEsito {
  id: string;
  transmission_id: string | null;
  filename: string;
  sdi_id: string;
  esito: ArubaEsitoCode;
  description: string | null;
  esito_filename: string | null;
  status: ArubaEsitoStatus;
  error_code: string | null;
  error_description: string | null;
  submitted_at: string | null;
  last_checked_at: string | null;
  created_at: string | null;
}

/** One invoice of the Aruba ledger, sent or received. */
export interface ArubaTransmission {
  id: string;
  direction: ArubaDirection;
  aruba_id: string | null;
  filename: string;
  sdi_id: string | null;
  status: ArubaInvoiceStatus;
  status_code: number | null;
  status_description: string | null;
  is_final: boolean;
  doc_type: string | null;
  invoice_type: string | null;
  sender: ArubaParty;
  receiver: ArubaParty;
  invoice_number: string | null;
  invoice_date: string | null;
  total_document: string | null;
  signed: boolean;
  pdd_available: boolean;
  has_xml: boolean;
  has_zip: boolean;
  has_pdd: boolean;
  source: string;
  sync_error_code: string | null;
  sync_error_description: string | null;
  async_errors: ArubaAsyncError[];
  import_error: string | null;
  invoice_id: string | null;
  passive_invoice_id: string | null;
  imported_at: string | null;
  aruba_created_at: string | null;
  aruba_updated_at: string | null;
  last_synced_at: string | null;
  notifications?: ArubaNotification[];
  esiti?: ArubaEsito[];
}

export interface ArubaTransmissionQuery {
  status?: ArubaInvoiceStatus;
  search?: string;
  from?: string;
  to?: string;
  imported?: boolean;
  page?: number;
  per_page?: number;
}

export interface ArubaSummary {
  out_total: number;
  out_pending: number;
  out_failed: number;
  in_total: number;
  in_to_import: number;
}

export interface ArubaPreflightProblem {
  code: string;
  detail: string | null;
}

export interface ArubaPreflightResult {
  valid: boolean;
  problems: ArubaPreflightProblem[];
}

export interface ArubaUploadOptions {
  dry_run?: boolean;
  skip_extra_schema?: boolean;
  sender_vat?: string;
  queue?: boolean;
}

export interface ArubaUploadResult {
  dry_run: boolean;
  upload_file_name: string | null;
  transmission: ArubaTransmission | null;
}

export interface ArubaFinancialCommunication {
  id: string;
  comunication_type: ArubaComunicationType;
  request_id: string | null;
  file_name: string | null;
  file_id: string | null;
  status: ArubaComfinStatus;
  result: string | null;
  notify_result: string | null;
  elaborated_result: string | null;
  receipt_at: string | null;
  pdd_available: boolean;
  has_pdd: boolean;
  error: string | null;
  submitted_at: string | null;
  last_checked_at: string | null;
}

export interface ArubaMulticedente {
  id: string;
  aruba_id: string;
  country_code: string | null;
  vat_code: string | null;
  description: string | null;
  status: string | null;
  used_space_kb: number | null;
  aruba_created_at: string | null;
  report: Record<string, unknown> | null;
  synced_at: string | null;
}

export interface ArubaDownload {
  id: string;
  direction: ArubaDirection;
  invoice_ids: string[];
  types: ArubaDownloadType[];
  job_id: string | null;
  status: ArubaDownloadStatus;
  ready: boolean;
  error: string | null;
  requested_at: string | null;
  completed_at: string | null;
}

export interface ArubaReportResult {
  ready: boolean;
  retry_after: number;
  updated: number;
}

export interface ArubaSimulatedInvoiceInput {
  country_receiver?: string;
  vatcode_receiver?: string;
  fiscalcode_receiver?: string;
}

/** Notifications the simulator of the server can produce. */
export interface ArubaSimulatorTypes {
  notification_types: ArubaSimulatedNotification[];
}

export interface ArubaSimulatedNotificationResult {
  answer: Record<string, unknown>;
  notifications_synced: number;
}

/** Result of sending an invoice of the application through Aruba. */
export interface ArubaSendResult {
  sdi_status: string | null;
  file_name: string | null;
  transmission: ArubaTransmission | null;
}

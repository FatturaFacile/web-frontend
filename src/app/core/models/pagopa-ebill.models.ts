/**
 * PagoPA national node and Swiss eBill hub (Mod 351 / Issue #597): contract of the `/api/v1/fiscal/pagopa` and `/api/v1/fiscal/ebill` endpoints.
 * Money is an integer number of cents (`*_cents`), dates are ISO strings and the enumeration values are lower snake case. Every label of the
 * enumerations comes from the API dictionary (`PAGOPA.V.<ENUM>.<value>` and `EBILL_HUB.V.<ENUM>.<value>`).
 */

// --- Enumerations ---

export const PAGOPA_AUX_DIGITS = ['0', '1', '2', '3'] as const;
export type PagoPaAuxDigit = (typeof PAGOPA_AUX_DIGITS)[number];

export const PAGOPA_GPD_STATUSES = [
  'draft',
  'pending_publish',
  'published',
  'updated',
  'cancelled',
  'expired',
] as const;
export type PagoPaGpdStatus = (typeof PAGOPA_GPD_STATUSES)[number];

export const PAGOPA_PAYMENT_STATUSES = [
  'unpaid',
  'partially_paid',
  'paid_rt',
  'reconciled_fdr',
  'refunded',
] as const;
export type PagoPaPaymentStatus = (typeof PAGOPA_PAYMENT_STATUSES)[number];

export const PAGOPA_FDR_STATUSES = [
  'imported',
  'matched_iur',
  'reconciled_ledger',
  'discrepancy',
] as const;
export type PagoPaFdrStatus = (typeof PAGOPA_FDR_STATUSES)[number];

export const PAGOPA_INSTALLMENT_STATUSES = ['unpaid', 'paid', 'cancelled', 'expired'] as const;
export type PagoPaInstallmentStatus = (typeof PAGOPA_INSTALLMENT_STATUSES)[number];

export const PAGOPA_TRANSPORTS = ['rest', 'soap'] as const;
export type PagoPaTransport = (typeof PAGOPA_TRANSPORTS)[number];

export const PAGOPA_PROVIDERS = ['sandbox', 'http'] as const;
export type PagoPaProvider = (typeof PAGOPA_PROVIDERS)[number];

export const PAGOPA_SPLIT_KINDS = ['primary', 'secondary', 'tefa'] as const;
export type PagoPaSplitKind = (typeof PAGOPA_SPLIT_KINDS)[number];

export const PAGOPA_RECON_STATES = ['reconciled', 'partial', 'discrepancy', 'open'] as const;
export type PagoPaReconState = (typeof PAGOPA_RECON_STATES)[number];

export const PAGOPA_RECEIPT_STATUSES = ['pending', 'matched', 'discrepancy'] as const;
export type PagoPaReceiptStatus = (typeof PAGOPA_RECEIPT_STATUSES)[number];

export const PAGOPA_PAYLOAD_FORMATS = ['xml', 'json'] as const;
export type PagoPaPayloadFormat = (typeof PAGOPA_PAYLOAD_FORMATS)[number];

export const EBILL_HUB_NETWORKS = ['six_paynet', 'postfinance'] as const;
export type EbillHubNetwork = (typeof EBILL_HUB_NETWORKS)[number];

export const EBILL_HUB_FALLBACKS = ['email_qr_bill', 'postal_mod190', 'both'] as const;
export type EbillHubFallback = (typeof EBILL_HUB_FALLBACKS)[number];

export const EBILL_HUB_SUBSCRIPTION_STATUSES = [
  'active',
  'not_subscribed',
  'blocked',
  'pending_consent',
] as const;
export type EbillHubSubscriptionStatus = (typeof EBILL_HUB_SUBSCRIPTION_STATUSES)[number];

export const EBILL_HUB_TX_STATUSES = [
  'queued',
  'submitted',
  'delivered_to_ebanking',
  'viewed',
  'approved_for_payment',
  'paid',
  'rejected',
  'fallback_triggered',
] as const;
export type EbillHubTxStatus = (typeof EBILL_HUB_TX_STATUSES)[number];

export const EBILL_HUB_PROVIDERS = ['sandbox_simulator', 'six_paynet_direct', 'postfinance_ebill'] as const;
export type EbillHubProvider = (typeof EBILL_HUB_PROVIDERS)[number];

// --- Shared ---

export interface PeEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PePageMeta;
}

export interface PePageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

/** RFC 7807 problem the API answers a refusal with. */
export interface PeProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

export interface PeCompany {
  id: string;
  legal_name: string;
}

export interface PeSplit {
  iban: string;
  label: string;
  kind: PagoPaSplitKind;
  percentage?: number | null;
  amount_cents?: number | null;
}

export interface PeConnectionTest {
  ok: boolean;
  message: string;
  latency_ms: number | null;
}

// --- PagoPA ---

export interface PagoPaDictionary {
  aux_digits: PagoPaAuxDigit[];
  gpd_statuses: PagoPaGpdStatus[];
  payment_statuses: PagoPaPaymentStatus[];
  fdr_statuses: PagoPaFdrStatus[];
  installment_statuses: PagoPaInstallmentStatus[];
  transports: PagoPaTransport[];
  providers: PagoPaProvider[];
  split_kinds: PagoPaSplitKind[];
  companies: PeCompany[];
}

export interface PagoPaConfig {
  id: string;
  company_id: string;
  creditor_fiscal_code: string;
  creditor_name: string;
  station_id: string;
  intermediary_id: string;
  application_code: string;
  aux_digit: PagoPaAuxDigit;
  segregation_code: string | null;
  cbill_code: string | null;
  transport: PagoPaTransport;
  provider: PagoPaProvider;
  gpd_base_url: string | null;
  aca_base_url: string | null;
  fdr_base_url: string | null;
  has_credentials: boolean;
  app_io_service_id: string | null;
  has_app_io_key: boolean;
  default_iban: string | null;
  secondary_iban: string | null;
  split_rules: PeSplit[];
  webhook_path: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface PagoPaConfigPayload {
  company_id: string;
  creditor_fiscal_code: string;
  creditor_name: string;
  station_id: string;
  intermediary_id: string;
  application_code: string;
  aux_digit: PagoPaAuxDigit;
  segregation_code?: string | null;
  cbill_code?: string | null;
  transport: PagoPaTransport;
  provider: PagoPaProvider;
  gpd_base_url?: string | null;
  aca_base_url?: string | null;
  fdr_base_url?: string | null;
  app_io_service_id?: string | null;
  default_iban?: string | null;
  secondary_iban?: string | null;
  split_rules: PeSplit[];
  is_active: boolean;
  /** Write-only secrets: omitted (or empty) keeps the stored value. */
  api_key?: string;
  mtls_certificate_pem?: string;
  mtls_private_key_pem?: string;
  app_io_api_key?: string;
  webhook_secret?: string;
}

export interface PagoPaInstallment {
  id: string;
  installment_number: number;
  iuv: string;
  notice_number: string;
  amount_cents: number;
  due_date: string;
  status: PagoPaInstallmentStatus;
  transfer_breakdown: PeSplit[];
}

export interface PagoPaDebtPosition {
  id: string;
  config_id: string;
  company_id: string | null;
  customer_id: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  iuv: string;
  notice_number: string;
  cbill_code: string | null;
  debtor_fiscal_code: string;
  debtor_full_name: string;
  amount_cents: number;
  currency: string;
  due_date: string;
  validity_date: string | null;
  is_installment_plan: boolean;
  multi_beneficiary_splits: PeSplit[];
  gpd_sync_status: PagoPaGpdStatus;
  payment_status: PagoPaPaymentStatus;
  aca_external_id: string | null;
  app_io_message_id: string | null;
  has_notice_pdf: boolean;
  qr_payload: string;
  installments: PagoPaInstallment[];
  created_at: string | null;
}

export interface PagoPaDebtPositionFilters {
  config_id?: string;
  payment_status?: string;
  gpd_sync_status?: string;
  customer_id?: string;
  invoice_id?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface PagoPaDebtPositionPayload {
  config_id: string;
  invoice_id?: string | null;
  customer_id?: string | null;
  debtor_fiscal_code: string;
  debtor_full_name: string;
  amount_cents: number;
  due_date: string;
  validity_date?: string | null;
  installments?: { amount_cents: number; due_date: string }[];
  splits?: PeSplit[];
}

export interface PagoPaPublishBatchPayload {
  config_id: string;
  ids?: string[];
  invoice_ids?: string[];
  notify_app_io?: boolean;
}

export interface PagoPaPublishResult {
  published: number;
  failed: { id: string; code: string }[];
  items: PagoPaDebtPosition[];
}

export interface PagoPaReceipt {
  id: string;
  debt_position_id: string | null;
  iuv: string;
  notice_number: string;
  ccp: string | null;
  psp_id: string | null;
  psp_name: string | null;
  payment_channel: string | null;
  paid_amount_cents: number;
  fee_cents: number;
  payment_timestamp: string;
  reconciliation_status: PagoPaReceiptStatus;
}

export interface PagoPaPayloadImport {
  payload: string;
  format: PagoPaPayloadFormat;
}

export interface PagoPaFlowItem {
  id: string;
  iuv: string;
  iur: string;
  paid_amount_cents: number;
  outcome_code: string;
  settlement_date: string | null;
  debt_position_id: string | null;
  installment_id: string | null;
}

export interface PagoPaFlow {
  id: string;
  flow_id: string;
  flow_date: string;
  psp_id: string | null;
  psp_name: string | null;
  iur: string;
  regulation_date: string | null;
  total_payments_count: number;
  total_amount_cents: number;
  matched_bank_transaction_id: string | null;
  reconciliation_status: PagoPaFdrStatus;
  discrepancy_cents: number;
  items?: PagoPaFlowItem[];
}

export interface PagoPaCredit {
  id: string;
  booking_date: string;
  amount_cents: number;
  description: string | null;
  reference: string | null;
  counterpart_name: string | null;
  matched_flow_id: string | null;
}

export interface PagoPaBoardLink {
  debt_position_id: string;
  receipt_id: string | null;
  flow_id: string | null;
  credit_id: string | null;
  state: PagoPaReconState;
}

export interface PagoPaBoardSummary {
  open: number;
  partial: number;
  discrepancy: number;
  reconciled: number;
  total_cents: number;
  reconciled_cents: number;
}

export interface PagoPaBoard {
  notices: PagoPaDebtPosition[];
  receipts: PagoPaReceipt[];
  flows: PagoPaFlow[];
  credits: PagoPaCredit[];
  links: PagoPaBoardLink[];
  summary: PagoPaBoardSummary;
}

export interface PagoPaBoardFilters {
  config_id?: string;
  from?: string;
  to?: string;
}

export interface PagoPaManualReconcilePayload {
  fdr_flow_id: string;
  bank_statement_line_id: string;
}

// --- eBill hub ---

export interface EbillHubDictionary {
  networks: EbillHubNetwork[];
  fallback_channels: EbillHubFallback[];
  subscription_statuses: EbillHubSubscriptionStatus[];
  transmission_statuses: EbillHubTxStatus[];
  providers: EbillHubProvider[];
  companies: PeCompany[];
}

export interface EbillHubBiller {
  id: string;
  company_id: string;
  company_name: string | null;
  biller_id: string;
  biller_name: string;
  uid_che: string | null;
  vat_number_che: string | null;
  network_partner: EbillHubNetwork;
  provider: EbillHubProvider;
  api_base_url: string | null;
  has_certificate: boolean;
  has_private_key: boolean;
  certificate_expires_at: string | null;
  default_iban: string | null;
  default_qr_iban: string | null;
  standing_approval_enabled: boolean;
  fallback_channel: EbillHubFallback;
  fallback_delay_hours: number;
  active: boolean;
}

export interface EbillHubBillerPayload {
  company_id: string;
  biller_id: string;
  biller_name: string;
  uid_che?: string | null;
  vat_number_che?: string | null;
  network_partner: EbillHubNetwork;
  provider: EbillHubProvider;
  api_base_url?: string | null;
  default_iban?: string | null;
  default_qr_iban?: string | null;
  standing_approval_enabled: boolean;
  fallback_channel: EbillHubFallback;
  fallback_delay_hours: number;
  active: boolean;
  /** Write-only secrets: omitted (or empty) keeps the stored value. */
  client_id?: string;
  client_secret?: string;
  signing_certificate_pem?: string;
  private_key_pem?: string;
}

export interface EbillHubSubscription {
  id: string;
  customer_id: string | null;
  biller_profile_id: string;
  ebill_account_id: string | null;
  lookup_email: string | null;
  lookup_uid: string | null;
  subscription_status: EbillHubSubscriptionStatus;
  standing_approval_active: boolean;
  last_verified_at: string | null;
}

export interface EbillHubLookupPayload {
  biller_profile_id: string;
  customer_id?: string;
  email?: string;
  uid?: string;
  ebill_account_id?: string;
}

export interface EbillHubSubscriptionFilters {
  customer_id?: string;
  biller_profile_id?: string;
  subscription_status?: string;
  page?: number;
}

export interface EbillHubTransmissionEvent {
  event_type: string;
  occurred_at: string;
  payload: Record<string, unknown> | null;
}

export interface EbillHubTransmission {
  id: string;
  biller_profile_id: string;
  biller_name: string | null;
  invoice_id: string;
  invoice_number: string | null;
  customer_id: string | null;
  customer_name: string | null;
  transaction_id: string | null;
  ebill_account_id: string | null;
  status: EbillHubTxStatus;
  rejection_reason_code: string | null;
  rejection_reason_text: string | null;
  fallback_method: string | null;
  fallback_executed_at: string | null;
  delivered_at: string | null;
  approved_at: string | null;
  paid_at: string | null;
  created_at: string | null;
  events?: EbillHubTransmissionEvent[];
}

export interface EbillHubTransmissionFilters {
  biller_profile_id?: string;
  status?: string;
  invoice_id?: string;
  customer_id?: string;
  page?: number;
}

export interface EbillHubDispatchPayload {
  invoice_id: string;
  biller_profile_id?: string;
  force_fallback?: boolean;
}

/** Fiscal printers, Italian RT / Swiss EFT receipts and daily Z closures (Mod 086). Money is a decimal string. */

export const FP_COUNTRIES = ['IT', 'CH'] as const;
export type FpCountry = (typeof FP_COUNTRIES)[number];

export const FP_DRIVER_PROTOCOLS = [
  'EpsonFiscalXml',
  'CustomProtocol',
  'RchProtocol',
  'AdeCloudDocumentoCommerciale',
  'SwissEscPos',
] as const;
export type FpDriverProtocol = (typeof FP_DRIVER_PROTOCOLS)[number];

export const FP_DEVICE_STATUSES = [
  'Online',
  'Offline',
  'PaperOut',
  'FiscalMemoryNearFull',
  'ZClosureRequired',
  'Error',
] as const;
export type FpDeviceStatus = (typeof FP_DEVICE_STATUSES)[number];

export const FP_DOCUMENT_TYPES = ['SaleReceipt', 'VoidReceipt', 'ReturnReceipt'] as const;
export type FpDocumentType = (typeof FP_DOCUMENT_TYPES)[number];

export const FP_TRANSMISSION_STATUSES = ['Pending', 'Sent', 'Simulated', 'Failed'] as const;
export type FpTransmissionStatus = (typeof FP_TRANSMISSION_STATUSES)[number];

export const FP_CLOSURE_STATUSES = ['Pending', 'Transmitted', 'Accepted', 'Rejected'] as const;
export type FpClosureStatus = (typeof FP_CLOSURE_STATUSES)[number];

export const FP_TERMINAL_PROVIDERS = [
  'WorldlineEp2',
  'SixEp2',
  'PostFinance',
  'Nexi',
  'SumUp',
  'StripeTerminal',
  'TwintQr',
] as const;
export type FpTerminalProvider = (typeof FP_TERMINAL_PROVIDERS)[number];

export const FP_TERMINAL_STATUSES = [
  'Initiated',
  'AwaitingCustomer',
  'Approved',
  'Declined',
  'Cancelled',
  'Timeout',
  'Error',
] as const;
export type FpTerminalStatus = (typeof FP_TERMINAL_STATUSES)[number];

/** Italian RT VAT departments (reparti IVA): the rates and the exempt / non-taxable natures. */
export const FP_VAT_DEPARTMENT_KEYS = [
  '22',
  '10',
  '5',
  '4',
  'N1',
  'N2',
  'N3',
  'N4',
  'N5',
  'N6',
] as const;

export const FP_SWISS_VAT_RATES = ['8.1', '2.6', '3.8', '0.0'] as const;

export const FP_TERMINAL_STATUS_FINAL: readonly FpTerminalStatus[] = [
  'Approved',
  'Declined',
  'Cancelled',
  'Timeout',
  'Error',
];

export interface FpEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: FpPageMeta;
}

export interface FpPageMeta {
  total: number;
  current_page: number;
  per_page: number;
  last_page: number;
  kpis?: FpClosureKpis;
}

export interface FpOptions {
  drivers: { value: FpDriverProtocol; label_key: string; countries: FpCountry[] }[];
  countries: FpCountry[];
  terminal_providers: FpTerminalProvider[];
  vat_departments_default: Record<string, number>;
  swiss_vat_rates: string[];
  cash_rounding_step: string;
}

export interface FpPaymentTerminalConfig {
  provider: FpTerminalProvider | null;
  terminal_id: string | null;
  host: string | null;
  port: number | null;
  merchant_id: string | null;
}

export interface FpDevice {
  id: string;
  name: string;
  country_code: FpCountry;
  driver_protocol: FpDriverProtocol;
  store_warehouse_id: string | null;
  pos_terminal_id: string | null;
  matricola_rt: string | null;
  ip_address_or_serial_port: string;
  port: number | null;
  timeout_ms: number;
  uid_mwst: string | null;
  vat_department_mapping: Record<string, number>;
  payment_terminal_config: FpPaymentTerminalConfig | null;
  has_driver_config: boolean;
  status: FpDeviceStatus;
  last_ping_at: string | null;
  last_z_closure_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FpDriverConfig {
  ade_base_url?: string | null;
  ade_client_id?: string | null;
  ade_client_secret?: string | null;
  webhook_secret?: string | null;
}

export interface FpDevicePayload {
  name: string;
  country_code: FpCountry;
  driver_protocol: FpDriverProtocol;
  store_warehouse_id: string | null;
  pos_terminal_id: string | null;
  matricola_rt: string | null;
  ip_address_or_serial_port: string;
  port: number | null;
  timeout_ms: number;
  uid_mwst: string | null;
  vat_department_mapping: Record<string, number>;
  payment_terminal_config: FpPaymentTerminalConfig | null;
  driver_config?: FpDriverConfig | null;
}

export interface FpDeviceFilters {
  country_code?: FpCountry | '';
  status?: FpDeviceStatus | '';
  q?: string;
  per_page?: number;
}

export interface FpConnectionTest {
  reachable: boolean;
  latency_ms: number | null;
  transport: 'network' | 'bridge' | 'simulated';
  message: string;
}

export interface FpDeviceStatusReport {
  device_id: string;
  status: FpDeviceStatus;
  firmware_version: string | null;
  fiscal_memory_used_percent: number | null;
  z_closure_required: boolean;
  paper_ok: boolean;
  pending_z_closure_dates: string[];
  checked_at: string;
  transport: 'network' | 'bridge' | 'simulated';
}

export interface FpVatLine {
  rate: string;
  nature: string | null;
  department: number | null;
  net: string;
  vat: string;
  gross: string;
}

export interface FpReceiptLine {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  vat_nature?: string | null;
}

export interface FpReceiptRequest {
  fiscal_device_id: string;
  pos_order_id?: string | null;
  lines?: FpReceiptLine[];
  cash_amount?: number | null;
  electronic_amount?: number | null;
  lottery_code?: string | null;
  customer_tax_id?: string | null;
  payment_terminal_transaction_id?: string | null;
}

export interface FpReceiptPreview {
  document_type: FpDocumentType;
  total_amount: string;
  cash_amount: string;
  electronic_amount: string;
  cash_rounding_delta: string;
  vat_breakdown: FpVatLine[];
  payload: string;
  payload_format: 'xml' | 'json' | 'escpos-base64';
  uid_mwst: string | null;
  lottery_barcode: string | null;
  warnings: string[];
}

export interface FpDeviceRef {
  id: string;
  name: string;
  country_code?: FpCountry;
  driver_protocol?: FpDriverProtocol;
}

export interface FpReceipt {
  id: string;
  pos_order_id: string | null;
  fiscal_device_id: string;
  device: FpDeviceRef | null;
  document_type: FpDocumentType;
  z_closure_number: number | string | null;
  receipt_progressive_number: number | string | null;
  lottery_code: string | null;
  customer_tax_id_for_invoice: string | null;
  original_emission_id: string | null;
  original_matricola_rt: string | null;
  original_emission_date: string | null;
  original_z_closure_number: number | string | null;
  original_receipt_number: number | string | null;
  cash_amount: string;
  electronic_amount: string;
  cash_rounding_delta: string;
  total_amount: string;
  vat_breakdown: FpVatLine[];
  transmission_status: FpTransmissionStatus;
  emitted_at: string | null;
  voided: boolean;
  raw_request_payload?: string | null;
  raw_device_response?: string | null;
}

export interface FpReceiptFilters {
  fiscal_device_id?: string;
  document_type?: FpDocumentType | '';
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface FpReversalPayload {
  lines?: FpReceiptLine[];
  reason?: string | null;
}

export interface FpClosureKpis {
  total_cash: string;
  total_electronic: string;
  total_amount: string;
  total_vat: string;
  pending_transmissions: number;
}

export interface FpClosure {
  id: string;
  fiscal_device_id: string;
  device: FpDeviceRef | null;
  closure_date: string;
  z_report_number: number | string;
  receipts_count: number;
  voids_count: number;
  returns_count: number;
  total_cash: string;
  total_electronic_payment: string;
  total_amount: string;
  total_vat_breakdown: FpVatLine[];
  ade_transmission_id: string | null;
  transmission_status: FpClosureStatus;
  rejection_reason: string | null;
  corrispettivi_register_entry_id: string | null;
  journal_entry_id: string | null;
  closed_by_user_id: string | null;
  closed_at: string | null;
}

export interface FpClosureFilters {
  from?: string;
  to?: string;
  fiscal_device_id?: string;
  transmission_status?: FpClosureStatus | '';
  per_page?: number;
  page?: number;
}

export interface FpTerminalTransaction {
  id: string;
  pos_order_id: string | null;
  fiscal_device_id: string;
  provider: FpTerminalProvider;
  amount: string;
  currency: string;
  status: FpTerminalStatus;
  terminal_reference_id: string | null;
  authorization_code: string | null;
  masked_pan: string | null;
  card_brand: string | null;
  qr_payload: string | null;
  completed_at: string | null;
  is_final: boolean;
  created_at: string;
}

export interface FpTerminalPayload {
  fiscal_device_id: string;
  pos_order_id?: string | null;
  amount: number;
  currency?: string;
}

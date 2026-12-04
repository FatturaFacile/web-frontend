/**
 * Wire DTOs and local types of the omnichannel POS terminal (Mod 085).
 * The shapes mirror `web-api/docs/pos-terminal-api.md`: money is a decimal string with 2 decimals, quantities are strings
 * with up to 4 decimals and every enumeration value is a snake_case string.
 */

export interface PosEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown> | null;
}

export const POS_JURISDICTIONS = ['IT', 'CH'] as const;
export type PosJurisdiction = (typeof POS_JURISDICTIONS)[number];

export const POS_SESSION_STATUSES = ['open', 'closing_control', 'closed', 'posted_to_gl'] as const;
export type PosSessionStatus = (typeof POS_SESSION_STATUSES)[number];

export const POS_ORDER_STATUSES = ['draft', 'parked', 'paid', 'invoiced', 'refunded'] as const;
export type PosOrderStatus = (typeof POS_ORDER_STATUSES)[number];

export const POS_DOCUMENT_TYPES = [
  'receipt',
  'fattura_pa',
  'swiss_qr_bill',
  'documento_commerciale',
] as const;
export type PosDocumentType = (typeof POS_DOCUMENT_TYPES)[number];

export const POS_TENDER_TYPES = [
  'cash',
  'card_eft',
  'twint',
  'gift_card',
  'loyalty_points',
  'customer_account',
] as const;
export type PosTenderType = (typeof POS_TENDER_TYPES)[number];

export const POS_CASH_MOVEMENT_TYPES = ['cash_in', 'cash_out', 'safe_drop'] as const;
export type PosCashMovementType = (typeof POS_CASH_MOVEMENT_TYPES)[number];

export type PosSyncStatus = 'synced' | 'already_synced' | 'conflict' | 'failed';
export type PosTrackingType = 'none' | 'lot' | 'serial';

/** Document types that issue an invoice or a commercial document and therefore need a customer. */
export const POS_INVOICE_DOCUMENT_TYPES: readonly PosDocumentType[] = [
  'fattura_pa',
  'documento_commerciale',
  'swiss_qr_bill',
];

// --- Terminals ---

export interface PosShortcuts {
  search: string;
  customer: string;
  park: string;
  split_payment: string;
  quick_cash: string;
  cancel: string;
}

export interface PosTerminalSettings {
  shortcuts?: Partial<PosShortcuts>;
  receipt_layout?: { show_vat_breakdown?: boolean; footer?: string | null };
  rounding?: { mode?: 'none' | 'chf_005' };
  loyalty_point_value?: string;
  cash_denominations?: string[];
}

export interface PosTerminal {
  id: string;
  terminal_code: string;
  name: string;
  warehouse_id: string;
  legal_entity_id: string | null;
  default_price_list_id: string | null;
  fiscal_device_id: string | null;
  allow_offline_mode: boolean;
  jurisdiction: PosJurisdiction;
  settings: PosTerminalSettings | null;
  is_active: boolean;
  open_session_id: string | null;
}

export interface PosTerminalPayload {
  terminal_code: string;
  name: string;
  warehouse_id: string;
  legal_entity_id?: string | null;
  default_price_list_id?: string | null;
  fiscal_device_id?: string | null;
  allow_offline_mode: boolean;
  jurisdiction: PosJurisdiction;
  settings?: PosTerminalSettings;
  is_active: boolean;
}

// --- Sessions and cash ---

export interface PosSession {
  id: string;
  pos_terminal_id: string;
  cashier_user_id: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_cash_float: string;
  status: PosSessionStatus;
  notes: string | null;
  orders_count: number;
  total_sales: string;
  expected_closing_cash?: string;
  counted_closing_cash?: string;
  cash_difference_amount?: string;
}

export interface PosCashMovementInput {
  client_offline_uuid: string;
  type: PosCashMovementType;
  amount: string;
  reason?: string | null;
  reference?: string | null;
  occurred_at?: string;
}

export interface PosCashMovement extends PosCashMovementInput {
  id?: string;
  pos_session_id: string;
  user_id?: string | null;
  occurred_at: string;
}

export interface PosTenderTotal {
  tender_type: PosTenderType;
  amount: string;
  count: number;
}

export interface PosVatBreakdownRow {
  rate: string;
  net: string;
  vat: string;
  gross: string;
}

export interface PosCashSummary {
  opening_cash_float: string;
  cash_sales: string;
  cash_in: string;
  cash_out: string;
  safe_drops: string;
  expected_closing_cash: string;
}

export interface PosXReport {
  session: PosSession;
  generated_at: string;
  orders_count: number;
  parked_orders_count: number;
  gross_total: string;
  net_total: string;
  vat_total: string;
  rounding_total: string;
  by_tender: PosTenderTotal[];
  vat_breakdown: PosVatBreakdownRow[];
  cash: PosCashSummary;
  /** Set by the client when the report is the local approximation computed while offline. */
  local?: boolean;
}

export interface PosDenominationCount {
  value: string;
  count: number;
}

export interface PosClosePayload {
  counted_closing_cash: string;
  denominations?: PosDenominationCount[];
  notes?: string | null;
}

export interface PosZReportPayload {
  terminal?: { id?: string; terminal_code?: string; name?: string } | null;
  cashier?: { id?: string; name?: string } | string | null;
  opened_at: string;
  closed_at: string;
  orders_count: number;
  gross_total: string;
  net_total: string;
  vat_total: string;
  rounding_total: string;
  by_tender: PosTenderTotal[];
  vat_breakdown: PosVatBreakdownRow[];
  cash: Partial<PosCashSummary> & {
    counted_closing_cash?: string;
    cash_difference_amount?: string;
  };
  cash_movements?: PosCashMovement[];
  invoiced_orders_count?: number;
}

export interface PosZReport {
  id: string;
  report_number: string;
  pos_session_id: string;
  generated_at: string;
  payload: PosZReportPayload;
  journal_entry_id: string | null;
}

export interface PosCloseResult {
  session: PosSession;
  cash_difference_amount: string;
  expected_closing_cash: string;
  counted_closing_cash: string;
  z_report: PosZReport;
  journal_entry_id: string | null;
}

// --- Catalog snapshot ---

export interface PosCategory {
  id: string;
  name: string;
  parent_id: string | null;
}

export interface PosProduct {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  barcodes: string[];
  category_id: string | null;
  unit_price_net: string;
  vat_rate: string;
  vat_rate_id: string | null;
  track_inventory: boolean;
  tracking_type: PosTrackingType;
  stock_quantity: string;
  uom: string | null;
  image_url: string | null;
  variants?: unknown[];
}

export interface PosPriceListItem {
  product_id: string;
  price: string;
  min_quantity: string;
}

export interface PosPriceList {
  id: string;
  name: string;
  currency: string;
  is_default: boolean;
  items: PosPriceListItem[];
}

export interface PosVatRule {
  id: string;
  code: string;
  rate: string;
  country: string | null;
  nature: string | null;
}

export interface PosCustomer {
  id: string;
  display_name: string;
  vat_number: string | null;
  fiscal_code: string | null;
  sdi_code: string | null;
  pec: string | null;
  uid_number: string | null;
  country: string | null;
  email: string | null;
  price_list_id: string | null;
  /** Client only: created offline and not known to the server yet (sent as `new_customer`). */
  pending?: boolean;
  /** Client only: the quick-create form fields of an offline customer (sent as `new_customer`). */
  new_customer?: PosNewCustomer;
}

export interface PosLot {
  id: string;
  product_id: string;
  lot_number: string;
  expiration_date: string | null;
  quantity: string;
}

export interface PosSerial {
  id: string;
  product_id: string;
  serial_number: string;
}

export interface PosCatalogSnapshot {
  generated_at: string;
  terminal: PosTerminal | Record<string, unknown>;
  warehouse: { id: string; code: string; name: string };
  categories: PosCategory[];
  products: PosProduct[];
  price_lists: PosPriceList[];
  vat_rules: PosVatRule[];
  customers: PosCustomer[];
  lots: PosLot[];
  serials: PosSerial[];
  loyalty: { point_value: string };
}

// --- Orders ---

export interface PosNewCustomer {
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  vat_number?: string | null;
  fiscal_code?: string | null;
  sdi_code?: string | null;
  pec?: string | null;
  uid_number?: string | null;
  email?: string | null;
  country: string;
  address?: string | null;
  /** Client generated id of the customer, kept so the offline customer can be shown again. */
  client_uuid?: string;
}

export interface PosOrderLineInput {
  product_id: string;
  variant_id?: string | null;
  lot_or_serial_id?: string | null;
  description?: string | null;
  barcode_scanned?: string | null;
  quantity: string;
  unit_price_net?: string;
  discount_percent?: string;
  vat_rate_id?: string | null;
}

export interface PosPaymentInput {
  tender_type: PosTenderType;
  amount: string;
  cash_tendered?: string;
  terminal_transaction_ref?: string | null;
  gift_card_code?: string | null;
  loyalty_points_redeemed?: number | null;
}

export interface PosOrderInput {
  client_offline_uuid: string;
  pos_session_id: string;
  customer_id?: string | null;
  new_customer?: PosNewCustomer | null;
  price_list_id?: string | null;
  document_type: PosDocumentType;
  issued_at: string;
  note?: string | null;
  table_label?: string | null;
  lines: PosOrderLineInput[];
  payments: PosPaymentInput[];
}

export interface PosOrderLine {
  id: string;
  product_id: string;
  variant_id: string | null;
  lot_or_serial_id: string | null;
  description: string | null;
  barcode_scanned: string | null;
  quantity: string;
  unit_price_net: string;
  discount_percent: string;
  vat_rate_id: string | null;
  vat_rate: string;
  vat_amount: string;
  line_total_gross: string;
}

export interface PosOrderPayment {
  id: string;
  tender_type: PosTenderType;
  amount: string;
  cash_tendered: string | null;
  change_given: string | null;
  terminal_transaction_ref: string | null;
  gift_card_code: string | null;
  loyalty_points_redeemed: number | null;
}

export interface PosOrder {
  id: string;
  order_number: string | null;
  client_offline_uuid: string;
  pos_session_id: string;
  customer_id: string | null;
  price_list_id: string | null;
  subtotal_net: string;
  total_vat: string;
  total_gross: string;
  cash_rounding_adjustment: string;
  payable_total: string;
  change_given: string;
  status: PosOrderStatus;
  document_type: PosDocumentType;
  linked_invoice_id: string | null;
  issued_at: string;
  note: string | null;
  table_label: string | null;
  sync_conflict: boolean;
  lines: PosOrderLine[];
  payments: PosOrderPayment[];
  invoice?: { id: string; invoice_number: string; qr_bill_url?: string | null } | null;
  commercial_document?: { id: string; document_number: string } | null;
}

export interface PosSyncConflict {
  code: string;
  product_id?: string | null;
  message?: string | null;
}

export interface PosOrderSyncResult {
  client_offline_uuid: string;
  status: PosSyncStatus;
  order_id?: string | null;
  order_number?: string | null;
  conflicts?: PosSyncConflict[];
  message?: string | null;
}

export interface PosCashMovementSyncResult {
  client_offline_uuid: string;
  status: PosSyncStatus;
  id?: string | null;
}

export interface PosSyncRequest {
  orders: PosOrderInput[];
  cash_movements: (PosCashMovementInput & { pos_session_id: string })[];
}

export interface PosSyncResponse {
  results: PosOrderSyncResult[];
  cash_movement_results: PosCashMovementSyncResult[];
}

export interface PosGiftCardLookup {
  code: string;
  balance: string;
  currency: string;
  status: string;
  expires_at: string | null;
}

export interface PosLoyaltyLookup {
  card_number: string;
  points: number;
  point_value: string;
  currency_value: string;
}

// --- Local (client only) state ---

/** A line of the cart: prices and quantities are strings exactly like the wire format. */
export interface PosCartLine {
  /** Local identifier of the line (not sent). */
  key: string;
  product_id: string;
  sku: string;
  name: string;
  barcode_scanned: string | null;
  quantity: string;
  /** Unit price net currently applied (tier price or manual override). */
  unit_price_net: string;
  price_overridden: boolean;
  discount_percent: string;
  vat_rate: string;
  vat_rate_id: string | null;
  tracking_type: PosTrackingType;
  lot_or_serial_id: string | null;
  lot_label: string | null;
  uom: string | null;
}

/** A cart saved for later (parked) or kept as the active draft. */
export interface PosCartSnapshot {
  client_offline_uuid: string;
  lines: PosCartLine[];
  customer: PosCustomer | null;
  document_type: PosDocumentType;
  note: string;
  table_label: string;
}

export interface PosParkedCart {
  client_offline_uuid: string;
  pos_terminal_id: string;
  pos_session_id: string;
  cart: PosCartSnapshot;
  total_gross_cents: number;
  parked_at: string;
  /** True once the parked order has been mirrored to the server (`POST /orders/park`). */
  mirrored: boolean;
  server_order_id: string | null;
}

export interface PosLocalSession {
  pos_terminal_id: string;
  session: PosSession;
  /** Set once the shift was closed and no longer resumable. */
  closed: boolean;
}

export type PosQueueKind = 'order' | 'cash_movement';

export interface PosQueueItem {
  /** `client_offline_uuid` of the payload. */
  id: string;
  kind: PosQueueKind;
  pos_session_id: string;
  payload: PosOrderInput | (PosCashMovementInput & { pos_session_id: string });
  created_at: string;
  attempts: number;
  next_attempt_at: number;
  last_error: string | null;
}

/** An order already completed on this device: the base of the local X report and of the offline receipt. */
export interface PosLocalOrder {
  client_offline_uuid: string;
  pos_session_id: string;
  order_number: string | null;
  issued_at: string;
  document_type: PosDocumentType;
  subtotal_net_cents: number;
  total_vat_cents: number;
  total_gross_cents: number;
  rounding_cents: number;
  payable_cents: number;
  change_cents: number;
  by_tender: { tender_type: PosTenderType; amount_cents: number }[];
  vat_breakdown: { rate: string; net_cents: number; vat_cents: number }[];
  status: 'queued' | 'synced' | 'conflict';
}

export type PosIssueKind = 'conflict' | 'failed';

/** A sync result the cashier must see: a conflict that was stored with a flag or a failed attempt. */
export interface PosSyncIssue {
  id: string;
  kind: PosIssueKind;
  item_kind: PosQueueKind;
  reference: string;
  code: string | null;
  message: string | null;
  at: string;
}

export type PosConnectionState = 'online' | 'offline' | 'syncing';

import { RetailPaymentMethod } from './retail.model';

/** Configuration of a till (`/fiscal-retail/pos/terminals`). */
export interface RetailTerminal {
  id: string;
  terminal_code: string;
  name: string;
  channel: 'physical' | 'web';
  branch_name: string | null;
  warehouse_id: string | null;
  price_list_id: string | null;
  hardware_serial: string | null;
  rt_serial_number: string | null;
  fiscal_printer_model: string | null;
  payment_terminal_provider: string | null;
  payment_methods: RetailPaymentMethod[];
  offline_enabled: boolean;
  receipt_prefix: string | null;
  is_active: boolean;
}

export type RetailTerminalPayload = Partial<Omit<RetailTerminal, 'id'>> & { terminal_code: string; name: string };

export interface RetailCatalogPromotion {
  code: string;
  name: string;
  type: string;
}

/** A product as every channel sees it: price list price, VAT, promotions and the quantity still sellable. */
export interface RetailCatalogItem {
  id: string;
  sku: string | null;
  barcode: string | null;
  name: string;
  category_id: string | null;
  unit_price: string;
  tax_rate: string;
  tracks_stock: boolean;
  available: string | null;
  promotions: RetailCatalogPromotion[];
  updated_at: string | null;
}

export interface RetailCatalog {
  data: RetailCatalogItem[];
  meta: { price_list_id: string | null; warehouse_id: string | null; generated_at: string; categories: { id: string; name: string }[] };
}

export interface RetailStockLevel {
  product_id: string;
  sku: string | null;
  name: string | null;
  on_hand: number;
  reserved: number;
  held_by_channel: Record<string, string>;
  held_total: string;
  sellable: string;
}

export interface RetailChannelEvent {
  id: number;
  type: 'pos_sale_completed' | 'session_closed' | 'stock_updated' | 'order_placed';
  channel: string;
  payload: Record<string, unknown>;
  occurred_at: string;
}

export interface RetailOverview {
  sales_today: { channel: string; count: number; total_gross: string }[];
  open_sessions: number;
  held_stock: { channel: string; quantity: string }[];
  active_promotions: number;
  gift_card_liability: string;
  open_conflicts: number;
}

export type RetailGiftCardType = 'gift_card' | 'voucher' | 'store_credit';

export interface RetailGiftCard {
  id: string;
  code: string;
  type: RetailGiftCardType;
  initial_amount: string;
  balance: string;
  currency: string;
  status: 'active' | 'redeemed' | 'expired' | 'cancelled';
  contact_id: string | null;
  expires_at: string | null;
  created_at: string | null;
}

export interface RetailGiftCardPayload {
  type: RetailGiftCardType;
  amount: number;
  code?: string | null;
  contact_id?: string | null;
  expires_at?: string | null;
}

/** An offline sale as the till keeps it until the server has taken it in. */
export interface RetailOfflineSale {
  client_uuid: string;
  pos_session_id: string;
  offline_receipt_number: string;
  offline_created_at: string;
  contact_id?: string | null;
  items: { product_id?: string | null; description?: string; quantity: number; unit_price?: number; tax_rate?: number }[];
  payments: { method: RetailPaymentMethod; amount: number; reference?: string | null }[];
}

export type RetailSyncStatus = 'created' | 'duplicate' | 'conflict';

export interface RetailSyncResult {
  client_uuid: string;
  status: RetailSyncStatus;
  sale_id: string | null;
  receipt_number: string | null;
  conflict_id: string | null;
  reason: string | null;
}

export interface RetailSyncResponse {
  data: RetailSyncResult[];
  meta: { created: number; duplicate: number; conflict: number };
}

export interface RetailSyncConflict {
  id: string;
  client_uuid: string;
  pos_terminal_id: string | null;
  reason: 'session_closed' | 'session_not_found' | 'invalid_payload';
  message: string | null;
  payload: RetailOfflineSale;
  resolution: string | null;
  resolved_at: string | null;
  created_at: string | null;
}

export interface RetailCashMovement {
  id: string;
  pos_session_id: string;
  type: 'pay_in' | 'pay_out' | 'safe_drop';
  amount: string;
  reason: string | null;
  created_at: string | null;
}

export interface RetailCashMovementPayload {
  type: RetailCashMovement['type'];
  amount: number;
  reason?: string | null;
}

export interface RetailDrawerSummary {
  opening_float: string;
  cash_sales: string;
  pay_in: string;
  pay_out: string;
  safe_drop: string;
  cash_refunds: string;
  expected_cash: string;
}

/** Totals of an X reading (mid shift) or of a Z closure: takings by payment method and VAT rate, returns, cash variance. */
export interface RetailReportTotals {
  session_id: string;
  status: string;
  opened_at: string;
  closed_at: string | null;
  sales_count: number;
  voided_sales_count: number;
  voided_sales_gross: string;
  sales_net: string;
  sales_tax: string;
  sales_gross: string;
  discounts_net: string;
  returns_count: number;
  returns_gross: string;
  net_gross: string;
  payments_by_method: Record<string, string>;
  vat_breakdown: { tax_rate: string; net: string; tax: string; gross: string }[];
  cash: RetailDrawerSummary & { counted_cash: string | null; variance: string | null };
}

export interface RetailXReport extends RetailReportTotals {
  kind: 'x';
  number: string | null;
  business_date: string;
}

export interface RetailZReport {
  id: string;
  kind: 'z' | 'x';
  number: string | null;
  pos_session_id: string;
  business_date: string;
  totals: RetailReportTotals & { reconciliation?: Record<string, unknown> };
  created_at: string | null;
}

export interface RetailPromotion {
  id: string;
  code: string;
  name: string;
  type: 'percentage' | 'fixed' | 'buy_x_get_y';
  value: string;
  product_id: string | null;
  min_subtotal: string | null;
  starts_at: string | null;
  ends_at: string | null;
  priority: number;
  is_stackable: boolean;
  is_active: boolean;
}

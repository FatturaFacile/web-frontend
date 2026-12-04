export type RmaEngineStatus = 'requested' | 'approved' | 'in_transit' | 'received' | 'inspected' | 'settled' | 'rejected';
export type RmaChannel = 'portal' | 'ecommerce' | 'pos' | 'b2b_call';
export type RmaReason = 'defective' | 'wrong_item_sent' | 'damaged_in_transit' | 'customer_remorse' | 'warranty_claim';
export type RmaDisposition = 'restock_sellable' | 'quarantine_repair' | 'scrap_write_off' | 'return_to_supplier';
export type RmaResolution = 'credit_note_refund' | 'replacement_shipment' | 'store_credit_gift_card' | 'reject_no_refund';
export type RmaCarrier = 'swiss_post' | 'dhl' | 'brt' | 'gls';
export type RmaFiscalCountry = 'IT' | 'CH';
export type RmaSourceType = 'invoice' | 'sales_order' | 'pos_sale';
export type RmaStage = 'pending_approval' | 'in_transit' | 'awaiting_inspection' | 'ready_for_settlement';
export type RmaDocumentType =
  | 'return_label'
  | 'stock_movement'
  | 'supplier_return'
  | 'credit_note'
  | 'pos_return_receipt'
  | 'refund_payment'
  | 'replacement_order'
  | 'gift_card_transaction'
  | 'commission_reversal'
  | 'loyalty_reversal';

export const RMA_CHANNELS: readonly RmaChannel[] = ['portal', 'ecommerce', 'pos', 'b2b_call'];
export const RMA_REASONS: readonly RmaReason[] = ['defective', 'wrong_item_sent', 'damaged_in_transit', 'customer_remorse', 'warranty_claim'];
export const RMA_DISPOSITIONS: readonly RmaDisposition[] = ['restock_sellable', 'quarantine_repair', 'scrap_write_off', 'return_to_supplier'];
export const RMA_RESOLUTIONS: readonly RmaResolution[] = ['credit_note_refund', 'replacement_shipment', 'store_credit_gift_card', 'reject_no_refund'];
export const RMA_CARRIERS: readonly RmaCarrier[] = ['swiss_post', 'dhl', 'brt', 'gls'];
export const RMA_STATUSES: readonly RmaEngineStatus[] = ['requested', 'approved', 'in_transit', 'received', 'inspected', 'settled', 'rejected'];
/** The statuses of the lifecycle tracker, in order (a rejected return leaves the tracker). */
export const RMA_LIFECYCLE: readonly RmaEngineStatus[] = ['requested', 'approved', 'in_transit', 'received', 'inspected', 'settled'];

export interface RmaPhoto {
  path: string;
  name?: string;
  mime?: string;
  size?: number;
  kind?: 'customer' | 'warehouse';
  uploaded_at?: string;
}

export interface RmaLine {
  id: string;
  original_order_line_id: string | null;
  original_invoice_line_id: string | null;
  original_pos_line_id: string | null;
  product_id: string;
  description: string | null;
  supplier_id: string | null;
  lot_number: string | null;
  serial_number: string | null;
  requested_qty: string;
  approved_qty: string;
  received_qty: string;
  unit_price: string;
  tax_rate: string;
  return_reason_code: RmaReason;
  inspection_disposition: RmaDisposition | null;
  financial_resolution: RmaResolution | null;
  restocking_fee_percent: string;
  restocking_fee_amount: string;
  net_refund_amount: string;
  inspection_notes: string | null;
  photo_attachments: RmaPhoto[];
}

export interface RmaHistoryEntry {
  id: string;
  from_status: string | null;
  to_status: string;
  actor_id: string | null;
  note: string | null;
  created_at: string | null;
}

export interface RmaInspectionLog {
  id: string;
  rma_line_id: string | null;
  action: string;
  source: string;
  quantity: string;
  disposition: string | null;
  photos: RmaPhoto[];
  notes: string | null;
  created_at: string | null;
}

export interface RmaLinkedDocument {
  id: string;
  rma_line_id: string | null;
  document_type: RmaDocumentType;
  document_id: string | null;
  reference: string | null;
  amount: string | null;
  meta: Record<string, unknown> | null;
}

export interface RmaAuthorization {
  id: string;
  rma_number: string;
  legal_entity_id: string | null;
  customer_id: string;
  customer_name: string | null;
  original_sales_order_id: string | null;
  original_sales_invoice_id: string | null;
  original_pos_order_id: string | null;
  return_channel: RmaChannel;
  status: RmaEngineStatus;
  allowed_transitions: RmaEngineStatus[];
  fiscal_country: RmaFiscalCountry;
  currency: string;
  carrier_code: RmaCarrier | null;
  tracking_number: string | null;
  return_label_url: string | null;
  rma_barcode: string | null;
  requested_at: string | null;
  approved_at: string | null;
  settled_at: string | null;
  notes: string | null;
  rejection_reason: string | null;
  window_overridden: boolean;
  total_refund_amount: string;
  lines?: RmaLine[];
  history?: RmaHistoryEntry[];
  inspection_logs?: RmaInspectionLog[];
  documents?: RmaLinkedDocument[];
}

export interface RmaStageSummary {
  count: number;
  overdue: number;
}

export interface RmaSummary {
  pending_approval: RmaStageSummary;
  in_transit: RmaStageSummary;
  awaiting_inspection: RmaStageSummary;
  ready_for_settlement: RmaStageSummary;
  settled_this_month: number;
  refunded_this_month: string;
}

export interface RmaQueueFilter {
  status?: string;
  stage?: RmaStage;
  channel?: RmaChannel;
  carrier_code?: RmaCarrier;
  fiscal_country?: RmaFiscalCountry;
  aging_days?: number;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface RmaSourceLine {
  source_line_id: string;
  product_id: string;
  description: string;
  quantity_sold: string;
  quantity_returned: string;
  quantity_available: string;
  unit_price: string;
  tax_rate: string;
}

export interface RmaSource {
  type: RmaSourceType;
  id: string;
  number: string;
  date: string;
  customer_id: string | null;
  fiscal_country: RmaFiscalCountry;
  currency: string;
  window_days: number;
  within_window: boolean;
  warranty_ends_on: string;
  within_warranty: boolean;
  days_since_sale: number;
  lines: RmaSourceLine[];
}

export interface RmaCreateLine {
  source_line_id: string;
  requested_qty: number;
  return_reason_code: RmaReason;
  lot_number?: string | null;
  serial_number?: string | null;
  photo_attachments?: RmaPhoto[];
}

export interface RmaCreatePayload {
  customer_id: string;
  return_channel: RmaChannel;
  source_type: RmaSourceType;
  source_id: string;
  notes?: string | null;
  override_window?: boolean;
  lines: RmaCreateLine[];
}

export interface RmaApprovePayload {
  lines?: { line_id: string; approved_qty: number }[];
  carrier_code?: RmaCarrier | null;
  generate_label?: boolean;
  rejection_reason?: string | null;
}

export interface RmaInspectLine {
  line_id: string;
  received_qty?: number | null;
  disposition?: RmaDisposition | null;
  supplier_id?: string | null;
  notes?: string | null;
  photos?: RmaPhoto[];
}

export interface RmaInspectPayload {
  source?: 'web' | 'wms';
  lines: RmaInspectLine[];
}

export interface RmaResolutionInput {
  line_id: string;
  financial_resolution: RmaResolution;
  restocking_fee_percent?: number | null;
}

export interface RmaSettlePayload {
  resolutions: RmaResolutionInput[];
  issue_credit_note_now?: boolean;
  refund_method?: 'credit_note_only' | 'bank_transfer';
  refund_iban?: string | null;
}

export interface RmaPlanLine {
  line_id: string;
  description: string;
  quantity: string;
  financial_resolution: RmaResolution;
  restocking_fee_percent: string;
  restocking_fee_amount: string;
  base_amount: string;
  net_refund_amount: string;
  tax_rate: string;
  vat_amount: string;
  gross_refund_amount: string;
  natura: string | null;
}

export interface RmaSettlementPlan {
  lines: RmaPlanLine[];
  totals: Record<string, string>;
  fiscal: {
    country: RmaFiscalCountry;
    document_type: 'TD04' | 'gutschrift' | 'pos_return_receipt' | 'none';
    original_document_number: string | null;
    original_document_date: string | null;
    days_elapsed: number;
    art26_one_year_exceeded: boolean;
    vat_recoverable: boolean;
    natura: string | null;
    warning_code: string | null;
    warning_message: string | null;
  };
  clawbacks: { ratio: string; commission_entries: number; loyalty_points: number };
}

export interface RmaAnalyticsFilter {
  from?: string;
  to?: string;
  channel?: RmaChannel;
  supplier_id?: string;
  product_id?: string;
}

export interface RmaRateRow {
  units_sold: string;
  returned_units: string;
  return_rate_percent: string;
  defective_rate_percent: string;
  transit_damage_rate_percent: string;
  remorse_rate_percent: string;
  refund_amount: string;
  restocking_fee_recovered: string;
}

export interface RmaAnalytics {
  period: { from: string; to: string };
  totals: {
    rma_count: number;
    returned_units: string;
    refund_amount: string;
    restocking_fee_recovered: string;
    write_off_units: string;
    units_sold: string;
    return_rate_percent: string;
  };
  by_reason: { reason: string; units: string; share_percent: string }[];
  by_disposition: { disposition: string; units: string; share_percent: string }[];
  by_product: (RmaRateRow & { product_id: string; sku: string | null; name: string | null })[];
  by_category: (RmaRateRow & { category_id: string | null; name: string | null })[];
  by_vendor: (RmaRateRow & { supplier_id: string; name: string | null })[];
}

export interface RmaCarrierOption {
  code: RmaCarrier;
  name: string;
}

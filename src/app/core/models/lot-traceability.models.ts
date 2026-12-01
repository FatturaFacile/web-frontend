export type LotComplianceStatus = 'released' | 'quarantine' | 'blocked' | 'expired';

export type SerialLifecycleStatus =
  | 'in_stock'
  | 'reserved'
  | 'shipped'
  | 'delivered'
  | 'returned'
  | 'scrapped'
  | 'in_repair';

export interface StockLotQuantDto {
  id: string;
  warehouse_bin_id: string;
  bin_barcode?: string | null;
  bin_code?: string | null;
  warehouse_id?: string | null;
  warehouse_name?: string | null;
  quantity_on_hand: string;
  quantity_reserved: string;
  quantity_available: string;
}

export interface StockLotDto {
  id: string;
  stock_item_id: string;
  product_id?: string | null;
  lot_number: string;
  lot_level?: string | null;
  supplier_lot_number?: string | null;
  supplier_id?: string | null;
  supplier_name?: string | null;
  manufacturing_date?: string | null;
  production_date?: string | null;
  expiration_date?: string | null;
  /** Best-before date (TMC / MHD), used instead of the expiry when the item's expiry basis says so. */
  best_before_date?: string | null;
  /** Date from which the lot must be removed from sale; defaults server side to the governing date minus the alert lead days. */
  removal_alert_date?: string | null;
  serial_or_sscc?: string | null;
  quarantined_at?: string | null;
  quarantine_reason?: string | null;
  quarantine_location_id?: string | null;
  received_at?: string | null;
  is_quarantined: boolean;
  compliance_status: LotComplianceStatus;
  block_reason?: string | null;
  blocked_at?: string | null;
  blocked_by?: string | null;
  certification_scheme?: string | null;
  certification_reference?: string | null;
  certification_date?: string | null;
  coa_reference?: string | null;
  coa_document_path?: string | null;
  coa_original_name?: string | null;
  coa_mime_type?: string | null;
  coa_size?: number | null;
  has_coa?: boolean;
  notes?: string | null;
  sku?: string | null;
  item_name?: string | null;
  on_hand_quantity?: string | null;
  available_quantity?: string | null;
  quants?: StockLotQuantDto[];
  serial_numbers?: {
    id: string;
    serial_number: string;
    status: SerialLifecycleStatus;
    compliance_status: LotComplianceStatus;
    warranty_start_date?: string | null;
    warranty_end_date?: string | null;
  }[];
  created_at?: string | null;
}

export interface StockSerialDto {
  id: string;
  stock_item_id: string;
  product_id?: string | null;
  lot_id?: string | null;
  stock_lot_id?: string | null;
  serial_number: string;
  status: SerialLifecycleStatus;
  compliance_status: LotComplianceStatus;
  is_restricted?: boolean;
  block_reason?: string | null;
  blocked_at?: string | null;
  blocked_by?: string | null;
  current_warehouse_id?: string | null;
  current_warehouse_bin_id?: string | null;
  current_location_id?: string | null;
  warranty_months?: number | null;
  warranty_start_date?: string | null;
  warranty_end_date?: string | null;
  warranty_active?: boolean;
  warranty_days_remaining?: number | null;
  warranty_terms?: string | null;
  customer_id?: string | null;
  sales_ddt_id?: string | null;
  invoice_id?: string | null;
  purchase_date?: string | null;
  purchase_value?: string | number | null;
  purchase_currency?: string | null;
  notes?: string | null;
  sku?: string | null;
  item_name?: string | null;
  lot_number?: string | null;
  warehouse_name?: string | null;
  bin_code?: string | null;
  customer_name?: string | null;
  ddt_number?: string | null;
  invoice_number?: string | null;
  created_at?: string | null;
}

export interface TraceabilityGraphNode {
  id: string;
  entity_id: string;
  node_type:
    | 'supplier'
    | 'purchase_order'
    | 'goods_receipt'
    | 'raw_lot'
    | 'production_order'
    | 'intermediate_lot'
    | 'finished_lot'
    | 'serial'
    | 'warehouse_stock'
    | 'delivery_note'
    | 'invoice'
    | 'customer'
    | 'rma';
  direction: 'upstream' | 'root' | 'downstream';
  level: number;
  label: string;
  sublabel?: string | null;
  sku?: string | null;
  item_name?: string | null;
  lot_number?: string | null;
  serial_number?: string | null;
  compliance_status: LotComplianceStatus | string;
  is_quarantined: boolean;
  block_reason?: string | null;
  quantity?: string | null;
  uom?: string | null;
  date?: string | null;
  expiration_date?: string | null;
  coa_reference?: string | null;
  has_coa?: boolean;
  lifecycle_status?: string | null;
  document_number?: string | null;
}

export interface TraceabilityGraphEdge {
  id: string;
  source: string;
  target: string;
  event_type: string;
  label: string;
  quantity?: string | null;
  uom?: string | null;
  document_number?: string | null;
  occurred_at?: string | null;
}

export interface TraceabilityGraphSummary {
  total_nodes: number;
  total_edges: number;
  upstream_depth: number;
  downstream_depth: number;
  raw_material_lots_count: number;
  production_orders_count: number;
  affected_lots_count: number;
  affected_serials_count: number;
  affected_customers_count: number;
  affected_ddts_count: number;
  affected_invoices_count: number;
  blocked_or_quarantined_count: number;
  elapsed_ms: number;
}

export interface TraceabilityGraphPayload {
  root: {
    id: string;
    node_id: string;
    type: 'lot' | 'serial' | 'delivery_note';
    label: string;
    code: string;
    sku?: string | null;
    item_name?: string | null;
    compliance_status: string;
  };
  direction: 'backward' | 'forward' | 'both';
  nodes: TraceabilityGraphNode[];
  edges: TraceabilityGraphEdge[];
  summary: TraceabilityGraphSummary;
}

export interface RecallCustomerDeliveryDto {
  customer_id: string;
  customer_name: string;
  customer_vat?: string | null;
  customer_email?: string | null;
  ddt_id: string;
  ddt_number: string;
  ddt_date: string;
  ddt_status?: string | null;
  invoice_id?: string | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  lot_id?: string | null;
  lot_number?: string | null;
  serial_numbers?: string[];
  sku?: string | null;
  item_name?: string | null;
  quantity_delivered: string;
}

export interface RecallWarehouseBreakdownDto {
  lot_id?: string | null;
  lot_number?: string | null;
  sku?: string | null;
  item_name?: string | null;
  compliance_status: LotComplianceStatus | string;
  warehouse_id?: string | null;
  warehouse_code?: string | null;
  warehouse_name?: string | null;
  warehouse_bin_id?: string | null;
  bin_barcode?: string | null;
  bin_code?: string | null;
  zone_type?: string | null;
  on_hand: string;
  reserved: string;
  available: string;
}

export interface LotRecallDossierDto {
  subject_type?: 'lot' | 'serial';
  serial_id?: string | null;
  serial_number?: string | null;
  lot_id?: string | null;
  lot_number: string;
  sku?: string | null;
  item_name?: string | null;
  supplier_name?: string | null;
  coa_reference?: string | null;
  quarantined: boolean;
  compliance_status: LotComplianceStatus | string;
  block_reason?: string | null;
  blocked_at?: string | null;
  generated_at: string;
  affected_lots: Record<string, unknown>[];
  customers: { contact_id: string; delivery_notes: string[] }[];
  totals: {
    lots: number;
    on_hand: string;
    delivered: string;
  };
  kpis: {
    total_received: string;
    total_produced: string;
    total_consumed_in_production: string;
    total_shipped: string;
    remaining_on_hand: string;
    remaining_available: string;
    quarantined_or_blocked_qty: string;
    affected_lots_count: number;
    affected_serials_count: number;
    affected_customers_count: number;
    affected_ddts_count: number;
    affected_invoices_count: number;
  };
  warehouse_breakdown: RecallWarehouseBreakdownDto[];
  customer_deliveries: RecallCustomerDeliveryDto[];
  affected_serials: Record<string, unknown>[];
}

export interface PrecautionaryBlockPayload {
  reason: string;
  compliance_status: 'quarantine' | 'blocked';
  cascade_downstream?: boolean;
}

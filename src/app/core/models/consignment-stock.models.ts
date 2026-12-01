/**
 * Consignment stock, goods on approval and call-off stock (Mod 186): contract of the `/api/v1/consignment-stock` endpoints. Decimal values are JSON
 * numbers; dates are ISO strings. Every label comes from the API dictionary (`CONSIGNMENT.*` keys).
 */

// --- Enumerations (string values of the API) ---

/** `outbound_at_customer`: our goods at the customer (conto deposito attivo); `inbound_from_supplier`: supplier goods at our premises (conto deposito passivo). */
export const CONSIGNMENT_DIRECTIONS = ['outbound_at_customer', 'inbound_from_supplier'] as const;
export type ConsignmentStockDirection = (typeof CONSIGNMENT_DIRECTIONS)[number];

export const CONSIGNMENT_AGREEMENT_TYPES = [
  'consignment_call_off_stock',
  'goods_on_approval',
  'loan_for_use',
] as const;
export type ConsignmentAgreementType = (typeof CONSIGNMENT_AGREEMENT_TYPES)[number];

export const CONSIGNMENT_JURISDICTIONS = ['IT_EU', 'CH'] as const;
export type ConsignmentJurisdiction = (typeof CONSIGNMENT_JURISDICTIONS)[number];

export const CONSIGNMENT_AGREEMENT_STATUSES = ['active', 'suspended', 'terminated'] as const;
export type ConsignmentAgreementStatus = (typeof CONSIGNMENT_AGREEMENT_STATUSES)[number];

export const CONSIGNMENT_LOT_STATUSES = [
  'open',
  'partially_consumed',
  'closed',
  'expired_invoiced',
] as const;
export type ConsignmentLotStatus = (typeof CONSIGNMENT_LOT_STATUSES)[number];

export const CONSIGNMENT_TRAFFIC_LIGHTS = ['green', 'amber', 'red'] as const;
export type ConsignmentTrafficLight = (typeof CONSIGNMENT_TRAFFIC_LIGHTS)[number];

export const CONSIGNMENT_DECLARATION_TYPES = [
  'periodic_declaration',
  'shelf_difference_inventory',
  'expiry_auto_invoice',
] as const;
export type ConsignmentDeclarationType = (typeof CONSIGNMENT_DECLARATION_TYPES)[number];

export const CONSIGNMENT_DECLARATION_STATUSES = ['draft', 'posted'] as const;
export type ConsignmentDeclarationStatus = (typeof CONSIGNMENT_DECLARATION_STATUSES)[number];

export const CONSIGNMENT_MOVEMENT_TYPES = [
  'dispatch',
  'consumption',
  'return',
  'expiry_invoice',
] as const;
export type ConsignmentMovementType = (typeof CONSIGNMENT_MOVEMENT_TYPES)[number];

export const CONSIGNMENT_INTRASTAT_SECTIONS = ['intra_1_sexies', 'intra_2_quinquies'] as const;
export type ConsignmentIntrastatSection = (typeof CONSIGNMENT_INTRASTAT_SECTIONS)[number];

export const CONSIGNMENT_CONSUMPTION_MODES = ['direct', 'shelf_difference'] as const;
export type ConsignmentConsumptionMode = (typeof CONSIGNMENT_CONSUMPTION_MODES)[number];

export const CONSIGNMENT_TREATMENTS = ['balance_sheet', 'insurance_only'] as const;
export type ConsignmentTreatment = (typeof CONSIGNMENT_TREATMENTS)[number];

export type ConsignmentGeneratedDocumentType = 'sales_invoice' | 'purchase_order';

// --- Envelope ---

export interface ConsignmentPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface ConsignmentEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: ConsignmentPageMeta;
}

// --- Dashboard ---

export interface ConsignmentAgreementSummary {
  agreement_id: string;
  partner_name: string;
  direction: ConsignmentStockDirection;
  value: number;
  open_qty: number;
  nearest_deadline_date: string | null;
}

export interface ConsignmentDashboard {
  currency: string;
  our_stock_at_third_parties_value: number;
  third_party_stock_at_our_premises_value: number;
  balance_sheet_value: number;
  insurance_only_value: number;
  expiring_soon_count: number;
  overdue_count: number;
  auto_invoiced_count: number;
  open_lots_count: number;
  expiring_soon_value: number;
  by_agreement: ConsignmentAgreementSummary[];
}

// --- Agreements ---

export interface ConsignmentStockAgreement {
  id: string;
  partner_id: string;
  partner_name: string;
  direction: ConsignmentStockDirection;
  agreement_type: ConsignmentAgreementType;
  fiscal_jurisdiction: ConsignmentJurisdiction;
  virtual_logical_warehouse_id: string | null;
  virtual_warehouse_name: string | null;
  statutory_max_days_limit: number;
  auto_invoice_on_expiry: boolean;
  min_stock_threshold: number | null;
  max_stock_threshold: number | null;
  status: ConsignmentAgreementStatus;
  open_qty: number;
  open_value: number;
  created_at: string;
}

export interface ConsignmentStockAgreementPayload {
  partner_id: string;
  direction: ConsignmentStockDirection;
  agreement_type: ConsignmentAgreementType;
  fiscal_jurisdiction?: ConsignmentJurisdiction;
  statutory_max_days_limit?: number;
  auto_invoice_on_expiry?: boolean;
  min_stock_threshold?: number | null;
  max_stock_threshold?: number | null;
  status?: ConsignmentAgreementStatus;
}

export interface ConsignmentStockAgreementFilters {
  direction?: ConsignmentStockDirection | '';
  status?: ConsignmentAgreementStatus | '';
  partner_id?: string;
  page?: number;
  per_page?: number;
}

// --- Dispatch and returns ---

export interface ConsignmentDispatchLine {
  product_id: string;
  quantity: number;
  batch_or_serial_number?: string | null;
  unit_price?: number | null;
  tax_rate?: number | null;
}

export interface ConsignmentDispatchPayload {
  origin_warehouse_id: string;
  delivery_date?: string | null;
  notes?: string | null;
  supplier_ddt_number?: string | null;
  lines: ConsignmentDispatchLine[];
}

export interface ConsignmentDocumentResult {
  delivery_note_id: string;
  ddt_number: string;
  lots: ConsignmentLot[];
}

export interface ConsignmentReturnLine {
  lot_position_id?: string | null;
  product_id: string;
  quantity: number;
}

export interface ConsignmentReturnPayload {
  destination_warehouse_id: string;
  lines: ConsignmentReturnLine[];
}

// --- Lots (365 day monitor) ---

export interface ConsignmentLot {
  id: string;
  agreement_id: string;
  partner_name: string;
  direction: ConsignmentStockDirection;
  source_delivery_note_ddt_id: string;
  ddt_number: string;
  ddt_date: string;
  delivery_date: string;
  statutory_1year_deadline_date: string;
  days_remaining: number;
  traffic_light: ConsignmentTrafficLight;
  product_id: string;
  product_name: string;
  sku: string;
  batch_or_serial_number: string | null;
  initial_delivered_qty: number;
  consumed_invoiced_qty: number;
  returned_to_main_stock_qty: number;
  remaining_open_qty_at_partner: number;
  agreed_unit_price_at_delivery: number;
  currency: string;
  tax_rate: number;
  status: ConsignmentLotStatus;
}

export interface ConsignmentLotFilters {
  agreement_id?: string;
  direction?: ConsignmentStockDirection | '';
  status?: ConsignmentLotStatus | '';
  traffic_light?: ConsignmentTrafficLight | '';
  product_id?: string;
  page?: number;
  per_page?: number;
}

export interface ConsignmentForceInvoiceResult {
  generated_document_type: ConsignmentGeneratedDocumentType;
  generated_document_id: string;
  lot: ConsignmentLot;
}

// --- Consumption declarations ---

export interface ConsignmentConsumptionLinePayload {
  product_id: string;
  consumed_qty?: number | null;
  counted_remaining_qty?: number | null;
}

export interface ConsignmentConsumptionPayload {
  mode: ConsignmentConsumptionMode;
  period_date?: string | null;
  notes?: string | null;
  lines: ConsignmentConsumptionLinePayload[];
}

export interface ConsignmentAllocation {
  lot_position_id: string;
  ddt_number: string;
  ddt_date: string;
  quantity: number;
  unit_price: number;
  batch_or_serial_number: string | null;
}

export interface ConsignmentConsumptionLine {
  product_id: string;
  product_name: string;
  remaining_open_qty: number;
  counted_remaining_qty: number | null;
  consumed_qty: number;
  allocations: ConsignmentAllocation[];
}

export interface ConsignmentReplenishmentAlert {
  product_id: string;
  product_name: string;
  remaining_qty: number;
  min_stock_threshold: number;
  suggested_qty: number;
}

export interface ConsignmentConsumptionResult {
  declaration_id?: string | null;
  declaration_type: ConsignmentDeclarationType;
  lines: ConsignmentConsumptionLine[];
  total_net: number;
  total_gross: number;
  generated_document_type: ConsignmentGeneratedDocumentType | null;
  generated_document_id: string | null;
  replenishment_alerts: ConsignmentReplenishmentAlert[];
}

export interface ConsignmentDeclaration {
  id: string;
  agreement_id: string;
  partner_name?: string;
  declaration_type: ConsignmentDeclarationType;
  status: ConsignmentDeclarationStatus;
  period_date: string | null;
  total_net: number;
  total_gross: number;
  generated_document_type: ConsignmentGeneratedDocumentType | null;
  generated_document_id: string | null;
  created_at: string;
}

export interface ConsignmentDeclarationFilters {
  agreement_id?: string;
  declaration_type?: ConsignmentDeclarationType | '';
  page?: number;
  per_page?: number;
}

// --- Official register (Art. 50 DL 331/93) ---

export interface ConsignmentRegisterEntry {
  id: string;
  entry_number: string;
  entry_date: string;
  movement_type: ConsignmentMovementType;
  direction: ConsignmentStockDirection;
  partner_id: string;
  partner_name: string;
  partner_vat_number: string | null;
  partner_country: string | null;
  ddt_number: string | null;
  ddt_date: string | null;
  product_id: string;
  product_name: string;
  sku: string;
  batch_or_serial_number: string | null;
  quantity_loaded: number;
  quantity_unloaded: number;
  quantity_returned: number;
  invoice_reference: string | null;
  intrastat_section: ConsignmentIntrastatSection | null;
  fiscal_note: string | null;
}

export interface ConsignmentRegisterFilters {
  from?: string;
  to?: string;
  agreement_id?: string;
  partner_id?: string;
  movement_type?: ConsignmentMovementType | '';
  intrastat_section?: ConsignmentIntrastatSection | '';
  page?: number;
  per_page?: number;
}

// --- Valuation ---

export interface ConsignmentValuationLine {
  agreement_id: string;
  partner_name: string;
  direction: ConsignmentStockDirection;
  product_id: string;
  product_name: string;
  qty: number;
  unit_cost: number;
  value: number;
  treatment: ConsignmentTreatment;
}

export interface ConsignmentValuation {
  currency: string;
  balance_sheet: {
    our_stock_at_third_parties_value: number;
    own_warehouses_value?: number | null;
  };
  insurance_only: { third_party_stock_at_our_premises_value: number };
  lines: ConsignmentValuationLine[];
  legal_basis_note_key: string;
}

// --- Replenishment ---

export interface ConsignmentReplenishmentSuggestion {
  agreement_id: string;
  partner_name: string;
  direction: ConsignmentStockDirection;
  product_id: string;
  product_name: string;
  remaining_qty: number;
  min_stock_threshold: number;
  max_stock_threshold: number | null;
  suggested_qty: number;
}

export interface ConsignmentReplenishPayload {
  origin_warehouse_id?: string | null;
  lines: { product_id: string; quantity: number }[];
}

export interface ConsignmentReplenishResult {
  delivery_note_id: string | null;
  purchase_order_id: string | null;
}

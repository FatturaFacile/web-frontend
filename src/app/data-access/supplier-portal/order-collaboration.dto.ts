/** Wire shapes of the internal side of the order collaboration (`/supplier-portal/change-proposals` and `/asns`). */

export interface OrderReferenceDto {
  id: string;
  order_number: string;
  status?: string | null;
  currency?: string | null;
}

export interface LineValuesDto {
  quantity: string | null;
  unit_price: string | null;
  delivery_date: string | null;
}

export interface LineVarianceDto {
  quantity_percent: string | null;
  price_percent: string | null;
  delivery_days: number | string | null;
}

export interface ProposalLineDto {
  id: string;
  purchase_order_line_id: string;
  line_number: number;
  description: string | null;
  uom: string | null;
  original: LineValuesDto | null;
  proposed: LineValuesDto | null;
  variance: LineVarianceDto | null;
  note: string | null;
}

export interface ChangeProposalDto {
  id: string;
  status: string;
  purchase_order_id: string;
  purchase_order?: OrderReferenceDto | null;
  supplier_id: string;
  supplier_name?: string | null;
  header_note: string | null;
  submitted_at: string | null;
  original_total_net: string | null;
  proposed_total_net: string | null;
  total_variance_percent: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  confirmation_id: string | null;
  lines?: ProposalLineDto[];
}

export interface AsnLineDto {
  id: string;
  line_number: number;
  purchase_order_line_id: string;
  item_sku: string | null;
  description: string | null;
  uom: string | null;
  quantity_shipped: string | number;
  quantity_received: string | number | null;
  supplier_lot_number: string | null;
  production_date: string | null;
  lot_expiry_date: string | null;
  notes: string | null;
}

export interface AsnUnitDto {
  id?: string;
  sscc: string;
  unit_type: string;
  gross_weight_kg: string | null;
  lines?: { asn_line_id?: string | null; line_number?: number; quantity: string | number }[];
}

export interface AsnDto {
  id: string;
  asn_number: string;
  status: string;
  purchase_order_id: string;
  purchase_order?: { id: string; order_number: string } | null;
  supplier_id: string;
  supplier_name?: string | null;
  supplier_ddt_number: string | null;
  supplier_ddt_date: string | null;
  ship_date: string | null;
  expected_arrival_date: string | null;
  carrier_name: string | null;
  tracking_number: string | null;
  packages_count: number | null;
  gross_weight_kg: string | null;
  notes: string | null;
  submitted_at: string | null;
  receiving_started_at: string | null;
  received_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  last_purchase_receipt_id: string | null;
  lines?: AsnLineDto[];
  logistic_units?: AsnUnitDto[];
}

export interface ReceivingLineDto {
  asn_line_id: string;
  line_number: number;
  purchase_order_line_id: string;
  stock_item_id: string | null;
  sku: string | null;
  description: string | null;
  uom: string | null;
  quantity_shipped: string | number;
  quantity_received: string | number | null;
  quantity_expected: string | number | null;
  lot_number: string | null;
  production_date: string | null;
  expiration_date: string | null;
}

export interface ReceivingInfoDto {
  asn: {
    id: string;
    asn_number: string;
    status: string;
    supplier_ddt_number: string | null;
  };
  purchase_order: { id: string; order_number: string; status?: string | null };
  supplier_id: string;
  receivable: boolean;
  logistic_unit: { sscc: string; unit_type: string } | null;
  logistic_units: AsnUnitDto[] | null;
  lines: ReceivingLineDto[];
  receipt: {
    purchase_order_id: string;
    supplier_delivery_note_ref: string | null;
    lines: {
      purchase_order_line_id: string;
      quantity_received: string | number;
      lot_number: string | null;
      expiration_date: string | null;
    }[];
  };
}

import {
  GoodsReceipt,
  GrAbilities,
  GrLine,
  PoLookupLine,
  PoLookupResult,
} from '@domain/goods-receiving/goods-receiving.models';

/** Every ability granted. */
export const ALL_ABILITIES: GrAbilities = {
  update: true,
  delete: true,
  post: true,
  approve_tolerance: true,
  reject_tolerance: true,
  resolve_quality: true,
  raise_ncr: true,
  cancel: true,
  download_voucher: true,
};

/** No ability granted. */
export const NO_ABILITIES: GrAbilities = {
  update: false,
  delete: false,
  post: false,
  approve_tolerance: false,
  reject_tolerance: false,
  resolve_quality: false,
  raise_ncr: false,
  cancel: false,
  download_voucher: false,
};

export function poLine(patch: Partial<PoLookupLine> = {}): PoLookupLine {
  return {
    purchase_order_line_id: 'pol-1',
    line_number: 1,
    item_id: 'item-1',
    sku: 'SKU-1',
    barcode: '8000000000011',
    description: 'Steel bar',
    uom: 'PZ',
    ordered_quantity: 100,
    received_quantity: 0,
    remaining_quantity: 100,
    requires_quality_control: false,
    tracking_requirements: { lot_required: false, serial_required: false, expiry_required: false },
    over_delivery_tolerance_pct: 5,
    under_delivery_tolerance_pct: 10,
    enforcement_mode: 'block_require_buyer_approval',
    ...patch,
  };
}

export function poResult(patch: Partial<PoLookupResult> = {}): PoLookupResult {
  return {
    purchase_order_id: 'po-1',
    po_number: 'PO-2026-0001',
    status: 'confirmed',
    supplier_id: 'sup-1',
    supplier_name: 'Alfa Srl',
    supplier_code: 'ALFA',
    order_date: '2026-11-20',
    expected_delivery_date: '2026-12-04',
    warehouse_id: null,
    lines: [poLine()],
    ...patch,
  };
}

export function receiptLine(patch: Partial<GrLine> = {}): GrLine {
  return {
    id: 'rl-1',
    purchase_order_line_id: 'pol-1',
    line_number: 1,
    item_id: 'item-1',
    item_sku: 'SKU-1',
    description: 'Steel bar',
    ordered_quantity: 100,
    previously_received_quantity: 0,
    received_quantity: 100,
    accepted_quantity: 100,
    quarantined_quantity: 0,
    rejected_quantity: 0,
    unit_of_measure: 'PZ',
    remaining_quantity: 100,
    tolerance_status: 'within_tolerance',
    variance_pct: 0,
    over_delivery_pct_applied: 5,
    under_delivery_pct_applied: 10,
    enforcement_mode: 'block_require_buyer_approval',
    is_final_delivery: false,
    requires_quality_control: false,
    quality_status: 'not_required',
    quality_inspection_id: null,
    quality_inspection_status: null,
    destination_location_id: null,
    destination_location_code: 'A-01',
    notes: null,
    tracking_requirements: { lot_required: false, serial_required: false, expiry_required: false },
    tracking: [],
    ...patch,
  };
}

export function receipt(patch: Partial<GoodsReceipt> = {}): GoodsReceipt {
  return {
    id: 'r-1',
    receipt_number: 'GR-2026-0001',
    status: 'draft',
    purchase_order_id: 'po-1',
    purchase_order_number: 'PO-2026-0001',
    supplier_id: 'sup-1',
    supplier_name: 'Alfa Srl',
    warehouse_id: 'w1',
    warehouse_name: 'Main warehouse',
    supplier_ddt_number: 'DDT-9',
    supplier_ddt_date: '2026-12-01',
    physical_arrival_date: '2026-12-04',
    carrier_name: 'BRT',
    tracking_number: null,
    package_count: 3,
    package_condition: 'intact',
    package_condition_notes: null,
    tolerance_decision: null,
    tolerance_approved_by_name: null,
    tolerance_approved_at: null,
    tolerance_approval_notes: null,
    tolerance_rejected_at: null,
    internal_voucher_generated_at: null,
    notes: null,
    lines_count: 1,
    has_quality_control: false,
    tolerance_warnings: [],
    abilities: ALL_ABILITIES,
    created_at: '2026-12-04T08:00:00Z',
    updated_at: '2026-12-04T08:00:00Z',
    lines: [receiptLine()],
    ...patch,
  };
}

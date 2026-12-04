/**
 * Automatic cartonization, the carton-type master, item logistic profiles, multi-order pallet consolidation and the live
 * operations boxes of the WMS dashboard (Epic 153). Mirrors the API of the Wms module; quantities and weights are decimal strings.
 */

// --- Carton types and item profiles ---

export interface WlCartonType {
  id: string;
  code: string;
  name: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  tare_weight_kg: string;
  max_weight_kg: string | null;
  unit_cost: string | null;
  is_active: boolean;
}

export interface WlCartonTypePayload {
  code: string;
  name: string;
  length_cm: number;
  width_cm: number;
  height_cm: number;
  tare_weight_kg: number;
  max_weight_kg: number | null;
  unit_cost: number | null;
  is_active: boolean;
}

export interface WlItemProfile {
  stock_item_id: string;
  sku: string;
  name: string;
  weight_kg: string | null;
  volume_m3: string | null;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  is_stackable: boolean;
  has_dimensions: boolean;
  has_profile: boolean;
}

export interface WlItemProfilePayload {
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  is_stackable: boolean;
}

// --- Cartonization ---

export type WlUnpackableReason = 'volume' | 'weight' | 'dimensions';

export interface WlProposedParcel {
  carton_code: string;
  carton_name: string;
  length_cm: string;
  width_cm: string;
  height_cm: string;
  tare_kg: string;
  content_weight_kg: string;
  gross_weight_kg: string;
  content_volume_cm3: string;
  fill_percent: string;
  items: { sales_order_line_id: string; sku: string; quantity: string }[];
}

export interface WlCartonPlan {
  parcels: WlProposedParcel[];
  unpackable: {
    sales_order_line_id: string;
    sku: string;
    quantity: string;
    reason: WlUnpackableReason;
  }[];
  missing_dimensions: string[];
  summary: { parcel_count: number; gross_weight_kg: string; unpackable_count: number };
}

export interface WlCartonizePayload {
  apply?: boolean;
  replace_open?: boolean;
  carton_codes?: string[] | null;
}

export interface WlCartonizeResult {
  applied: boolean;
  plan: WlCartonPlan;
  parcels: unknown[];
}

// --- Pallet consolidation ---

export type WlGroupBy = 'postal_code' | 'address';
export type WlPalletContainer = 'euro_pallet' | 'industrial_pallet' | 'roll_cage';
export type WlPalletReason = 'dimensions' | 'footprint' | 'height' | 'weight';

export interface WlPalletCriteria {
  warehouse_id: string;
  carrier?: string | null;
  group_by?: WlGroupBy;
  container_type?: WlPalletContainer;
  max_weight_kg?: number | null;
  max_height_cm?: number | null;
  destination_keys?: string[] | null;
  sales_order_ids?: string[] | null;
}

export interface WlPlannedParcel {
  shipment_parcel_id: string;
  sales_order_id: string;
  layer_number: number;
  position: number;
  weight_kg: string;
  volume_m3: string;
  is_stackable: boolean;
}

export interface WlPlannedPallet {
  parcels: WlPlannedParcel[];
  parcels_count: number;
  orders_count: number;
  layers: number;
  parcels_weight_kg: string;
  gross_weight_kg: string;
  volume_m3: string;
  stack_height_cm: string;
  fill_percent: string;
  is_capped: boolean;
}

export interface WlPalletGroup {
  destination_key: string;
  destination_country: string | null;
  destination_postal_code: string | null;
  carrier: string | null;
  orders: { id: string; order_number: string }[];
  parcels_count: number;
  pallets: WlPlannedPallet[];
  unplaced: { shipment_parcel_id: string; sales_order_id: string; reason: WlPalletReason }[];
}

export interface WlPalletPlan {
  spec: {
    container_type: WlPalletContainer;
    length_cm: string;
    width_cm: string;
    tare_kg: string;
    max_weight_kg: string;
    max_height_cm: string;
    layer_fill_percent: string;
  };
  group_by: WlGroupBy;
  groups: WlPalletGroup[];
  summary: { groups: number; pallets: number; parcels: number; orders: number; unplaced: number };
}

export interface WlPalletBuildParcel {
  id: string;
  shipment_parcel_id: string;
  parcel_number: number | null;
  sscc_code: string | null;
  sales_order_id: string;
  order_number: string | null;
  layer_number: number;
  position: number;
  weight_kg: string;
  volume_m3: string;
  is_stackable: boolean;
}

export interface WlPalletBuild {
  id: string;
  warehouse_id: string;
  load_unit_id: string;
  lpn?: string | null;
  sscc?: string | null;
  container_type?: string | null;
  unit_status?: string | null;
  destination_key: string;
  destination_country: string | null;
  destination_postal_code: string | null;
  carrier: string | null;
  parcels_count: number;
  orders_count: number;
  parcels_weight_kg: string;
  gross_weight_kg: string;
  volume_m3: string;
  stack_height_cm: string;
  status: 'built' | 'dissolved';
  parcels?: WlPalletBuildParcel[];
  created_at: string | null;
}

// --- Dashboard: live operations ---

export interface WlLowStockRow {
  stock_item_id: string;
  sku: string;
  name: string;
  warehouse_id: string;
  warehouse_name: string | null;
  available: string;
  reorder_point: string;
  min_stock_level: string;
  level: 'critical' | 'low';
}

export interface WlExpiringLotRow {
  lot_id: string;
  lot_number: string;
  stock_item_id: string;
  sku: string;
  name: string;
  expires_on: string;
  days_left: number;
  quantity: string;
  is_quarantined: boolean;
}

export interface WlQuarantinedRow {
  stock_item_id: string;
  sku: string;
  name: string;
  lot_id: string | null;
  lot_number: string | null;
  reason: string | null;
  since: string | null;
  bins: string[];
  quantity: string;
}

export interface WlStockAlerts {
  totals: {
    low_stock: number;
    critical: number;
    expiring_lots: number;
    expired_lots: number;
    quarantined: number;
  };
  low_stock: WlLowStockRow[];
  expiring_lots: WlExpiringLotRow[];
  quarantined: WlQuarantinedRow[];
}

export interface WlAsnRow {
  id: string;
  asn_number: string;
  supplier_ddt_number: string;
  carrier_name: string | null;
  tracking_number: string | null;
  expected_arrival_date: string | null;
  packages_count: number | null;
  status: string;
  is_overdue: boolean;
}

export interface WlReceiptRow {
  id: string;
  receipt_number: string;
  status: string;
  arrival_date: string;
  package_count: number;
  carrier_name: string | null;
}

export interface WlTransferRow {
  id: string;
  transfer_number: string;
  status: string;
  source_warehouse: string | null;
  destination_warehouse: string | null;
  shipped_at: string | null;
}

export interface WlInboundQueue {
  totals: {
    asns: number;
    asns_overdue: number;
    receipts: number;
    in_transit: number;
    units_in_transit: number;
  };
  asns: WlAsnRow[];
  receipts: WlReceiptRow[];
  in_transit: WlTransferRow[];
}

export interface WlOutboundOrderRow {
  sales_order_id: string;
  order_number: string | null;
  wave_id: string;
  wave_number: string | null;
  stage: 'pick' | 'pack';
  status: string;
  since: string | null;
}

export interface WlOutboundShipmentRow {
  id: string;
  shipment_number: string;
  status: string;
  planned_at: string | null;
  parcels_count: number;
  pallets_count: number;
}

export interface WlOutboundQueue {
  totals: {
    awaiting_wave: number;
    awaiting_pick: number;
    awaiting_pack: number;
    awaiting_ship: number;
  };
  orders: WlOutboundOrderRow[];
  shipments: WlOutboundShipmentRow[];
}

export type WlDockStatus = 'free' | 'occupied' | 'blocked';

export interface WlDockBay {
  door_id: string;
  code: string;
  name: string | null;
  warehouse_id: string;
  direction: 'inbound' | 'outbound' | 'both';
  status: WlDockStatus;
  current: {
    carrier_name: string;
    reference: string | null;
    direction: string;
    since: string;
  } | null;
  next: {
    carrier_name: string;
    reference: string | null;
    direction: string;
    starts_at: string;
  } | null;
}

export interface WlDockBays {
  totals: { free: number; occupied: number; blocked: number; total: number };
  doors: WlDockBay[];
}

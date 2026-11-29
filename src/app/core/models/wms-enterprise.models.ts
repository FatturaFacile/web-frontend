/** Enterprise WMS (issue 154): wire models of the `/wms/enterprise/*`, `/wms/load-units`, `/wms/shipments` endpoints. */

export const WE_CONTAINER_TYPES = [
  'euro_pallet',
  'industrial_pallet',
  'roll_cage',
  'carton',
  'tote',
  'ibc',
  'drum',
  'custom',
] as const;
export type WeContainerType = (typeof WE_CONTAINER_TYPES)[number];

export const WE_LOAD_UNIT_STATUSES = [
  'created',
  'open',
  'sealed',
  'stored',
  'in_transit',
  'staged',
  'shipped',
  'consumed',
  'damaged',
] as const;
export type WeLoadUnitStatus = (typeof WE_LOAD_UNIT_STATUSES)[number];

export const WE_SHIPMENT_STATUSES = [
  'draft',
  'labelled',
  'manifested',
  'dispatched',
  'cancelled',
] as const;
export type WeShipmentStatus = (typeof WE_SHIPMENT_STATUSES)[number];

export const WE_MAP_METRICS = ['occupancy', 'abc', 'temperature', 'blocked'] as const;
export type WeMapMetric = (typeof WE_MAP_METRICS)[number];

export const WE_STORAGE_TYPES = [
  'pallet_rack',
  'flow_rack',
  'cantilever',
  'floor_bulk',
  'bin_box',
  'staging_lane',
] as const;
export type WeStorageType = (typeof WE_STORAGE_TYPES)[number];

export const WE_ZONE_TYPES = [
  'receiving',
  'storage',
  'bulk',
  'picking',
  'cold',
  'hazmat',
  'high_value',
  'packing',
  'shipping',
  'quarantine',
  'transit',
] as const;
export type WeZoneType = (typeof WE_ZONE_TYPES)[number];

export const WE_TASK_TYPES = ['putaway', 'pick', 'replenish', 'count', 'move'] as const;

export interface WeEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface WePageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface WePage<T> {
  data: T[];
  meta: WePageMeta;
}

export interface WeNamed {
  id: string;
  code: string;
  name?: string;
}

// --- Load units ---

export interface WeLoadUnitMetrics {
  net_weight_kg: string;
  gross_weight_kg: string;
  volume_m3: string;
  item_lines: number;
  units: number;
  quantity: string;
}

export interface WeLoadUnit {
  id: string;
  warehouse_id: string;
  bin_id: string | null;
  parent_load_unit_id: string | null;
  lpn: string;
  sscc: string | null;
  container_type: WeContainerType;
  status: WeLoadUnitStatus;
  tare_weight_kg: string;
  max_weight_kg: string | null;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  seal_number: string | null;
  is_hazmat: boolean;
  notes: string | null;
  sealed_at: string | null;
  shipped_at: string | null;
  bin?: { id: string; code: string; barcode: string } | null;
  warehouse?: WeNamed | null;
  metrics?: WeLoadUnitMetrics;
  created_at: string | null;
}

export interface WeLoadUnitFilters {
  warehouse_id?: string;
  bin_id?: string;
  status?: string;
  container_type?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface WeLoadUnitPayload {
  warehouse_id: string;
  bin_id?: string | null;
  container_type: WeContainerType;
  lpn?: string | null;
  tare_weight_kg?: number | null;
  max_weight_kg?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  is_hazmat?: boolean;
  notes?: string | null;
}

export interface WeContentPayload {
  stock_item_id: string;
  lot_id?: string | null;
  quantity: number;
}

export interface WeSplitPayload {
  container_type?: WeContainerType | null;
  lines: WeContentPayload[];
}

export interface WeTreeItem {
  stock_item_id: string;
  sku: string | null;
  name: string | null;
  lot_id: string | null;
  lot_number: string | null;
  quantity: string;
}

export interface WeTreeNode {
  id: string;
  lpn: string;
  sscc: string | null;
  container_type: WeContainerType;
  status: WeLoadUnitStatus;
  bin: { id: string; code: string; barcode: string } | null;
  metrics: WeLoadUnitMetrics;
  items: WeTreeItem[];
  children: WeTreeNode[];
}

export interface WeLabelData {
  payload: {
    sscc: string;
    lpn: string;
    container_type: string;
    bin: string;
    gross_weight_kg: string;
    net_weight_kg: string;
    items: string[];
    seal: string;
  };
  html: string;
  zpl: string;
}

export type WeLabelFormat = 'zpl' | 'pdf';

// --- Putaway ---

export interface WePutawayBreakdown {
  velocity: number;
  capacity: number;
  consolidation: number;
  distance: number;
}

export interface WePutawaySuggestion {
  bin_id: string;
  code: string;
  full_path_code: string | null;
  zone_code: string | null;
  score: number;
  breakdown: WePutawayBreakdown;
  distance_to_dock: number | null;
  reasons: string[];
}

export interface WePutawayResult {
  data: WePutawaySuggestion[];
  meta: { weights: WePutawayBreakdown };
}

// --- Map ---

export interface WeMapBin {
  id: string;
  code: string;
  full_path_code: string | null;
  barcode: string;
  bin_type: string;
  storage_type: WeStorageType | null;
  coord_x: number | null;
  coord_y: number | null;
  coord_z: number | null;
  abc_velocity_class: string | null;
  max_weight_kg: number | null;
  max_volume_cbm: number | null;
  max_handling_units: number | null;
  is_hazmat_allowed: boolean;
  min_temp_c: number | null;
  max_temp_c: number | null;
  is_locked: boolean;
  block_reason: string | null;
  occupancy_pct: number | null;
  weight_kg: string;
  volume_m3: string;
  sku_count: number;
  load_units: number;
  bucket: string;
}

export interface WeMapLevel {
  level: number;
  bins: WeMapBin[];
}

export interface WeMapRack {
  code: string;
  levels: WeMapLevel[];
}

export interface WeMapAisle {
  code: string;
  racks: WeMapRack[];
}

export interface WeMapZone {
  id: string;
  code: string;
  name: string;
  zone_type: string;
  temperature_control: string;
  aisles: WeMapAisle[];
}

export interface WeMap {
  warehouse_id: string;
  metric: WeMapMetric;
  summary: {
    bins: number;
    occupied_bins: number;
    blocked_bins: number;
    average_occupancy_pct: number;
  };
  buckets: Record<string, number>;
  zones: WeMapZone[];
}

export interface WeBulkRequest {
  zone_code: string;
  zone_name?: string | null;
  zone_type?: WeZoneType | null;
  aisles: number;
  racks: number;
  shelves: number;
  bins: number;
  max_weight_kg?: number | null;
  max_volume_cbm?: number | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  spacing?: number | null;
  storage_type?: WeStorageType | null;
  min_temp_c?: number | null;
  max_temp_c?: number | null;
  is_hazmat_allowed?: boolean;
  abc_velocity_class?: 'A' | 'B' | 'C' | null;
  max_handling_units?: number | null;
}

export interface WeBinPatch {
  bin_type?: string;
  storage_type?: WeStorageType;
  max_weight_kg?: number | null;
  max_volume_cbm?: number | null;
  max_handling_units?: number | null;
  min_temp_c?: number | null;
  max_temp_c?: number | null;
  is_hazmat_allowed?: boolean;
  abc_velocity_class?: 'A' | 'B' | 'C' | null;
  is_locked?: boolean;
  block_reason?: string | null;
}

// --- Overview ---

export interface WeCutoff {
  service_id: string;
  service_code: string;
  service_name: string;
  carrier_name: string | null;
  cutoff_time: string;
  seconds_remaining: number | null;
  open_shipments: number;
}

export interface WeOverview {
  warehouse: WeNamed | null;
  space: {
    bins: number;
    occupied_bins: number;
    blocked_bins: number;
    average_occupancy_pct: number;
    buckets: Record<string, number>;
  } | null;
  load_units: Record<WeLoadUnitStatus, number>;
  open_tasks: Record<string, number>;
  shipments: Record<WeShipmentStatus, number>;
  staged_units: number;
  cutoffs: WeCutoff[];
  dispatch_trend: { date: string; shipments: number }[];
}

// --- Carriers and shipments ---

export interface WeRateRow {
  zone: string;
  max_weight_kg: number;
  price: number;
}

export interface WeCarrierService {
  id: string;
  shipping_carrier_id: string;
  code: string;
  name: string;
  cutoff_time: string | null;
  volumetric_divisor: number;
  max_weight_kg: string | null;
  transit_days: number | null;
  tracking_url_template: string | null;
  currency: string;
  rate_card: WeRateRow[];
  is_active: boolean;
  carrier?: WeNamed | null;
}

export interface WeCarrierServicePayload {
  shipping_carrier_id?: string;
  code: string;
  name: string;
  cutoff_time?: string | null;
  volumetric_divisor: number;
  max_weight_kg?: number | null;
  transit_days?: number | null;
  tracking_url_template?: string | null;
  currency: string;
  rate_card?: WeRateRow[];
  is_active?: boolean;
}

export interface WeRecipient {
  name: string;
  address: string;
  postal_code: string;
  city: string;
  phone?: string | null;
}

export interface WeShipmentPackage {
  load_unit_id: string;
  lpn: string | null;
  sscc: string | null;
  weight_kg: string;
  volumetric_weight_kg: string;
}

export interface WeShipment {
  id: string;
  warehouse_id: string;
  carrier_service_id: string;
  dock_door_id: string | null;
  manifest_id: string | null;
  shipment_number: string;
  status: WeShipmentStatus;
  recipient: WeRecipient | null;
  destination_country: string | null;
  rate_zone: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  parcels_count: number;
  pallets_count: number;
  gross_weight_kg: string;
  volumetric_weight_kg: string;
  chargeable_weight_kg: string;
  estimated_cost: string | null;
  waybill_data: { cross_border?: boolean } | null;
  planned_at: string | null;
  dispatched_at: string | null;
  service?: { id: string; code: string; name: string; currency: string; carrier?: WeNamed | null };
  dock_door?: { id: string; code: string } | null;
  packages?: WeShipmentPackage[];
  created_at: string | null;
}

export interface WeShipmentPayload {
  warehouse_id: string;
  carrier_service_id: string;
  dock_door_id?: string | null;
  load_unit_ids: string[];
  recipient: WeRecipient;
  destination_country: string;
  rate_zone?: string | null;
  planned_at?: string | null;
}

export interface WeManifest {
  id: string;
  warehouse_id: string;
  shipping_carrier_id: string;
  manifest_number: string;
  manifest_date: string;
  status: string;
  shipments_count: number;
  parcels_count: number;
  total_weight_kg: string;
  closed_at: string | null;
  carrier?: WeNamed | null;
  shipments?: WeShipment[];
}

export interface WeManifestCloseRequest {
  warehouse_id: string;
  shipping_carrier_id: string;
  manifest_date?: string | null;
}

// --- Stock balances and ledger (read from the inventory endpoints) ---

export interface WeQuant {
  id: string;
  warehouse_bin_id: string;
  stock_item_id: string;
  lot_id: string | null;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  bin?: { id: string; code: string; barcode?: string } | null;
  item?: { id: string; sku: string; name: string } | null;
  lot?: {
    id: string;
    lot_number: string;
    is_quarantined?: boolean;
    compliance_status?: string;
  } | null;
}

export interface WeQuantFilters {
  warehouse_id?: string;
  warehouse_bin_id?: string;
  stock_item_id?: string;
  lot_id?: string;
  available_only?: boolean;
  page?: number;
  per_page?: number;
}

export interface WeMovement {
  id: string;
  movement_number: string;
  warehouse_id: string | null;
  stock_item_id: string | null;
  source_bin_id: string | null;
  destination_bin_id: string | null;
  movement_type: string;
  quantity: number;
  signed_quantity: number;
  unit_cost: number;
  total_valuation: number;
  stock_lot_id: string | null;
  reference_type: string | null;
  reference_id: string | null;
  item?: { id: string; sku: string; name: string } | null;
  source_bin?: { id: string; code: string } | null;
  destination_bin?: { id: string; code: string } | null;
  created_at: string | null;
}

export interface WeMovementFilters {
  warehouse_id?: string;
  stock_item_id?: string;
  movement_type?: string;
  page?: number;
  per_page?: number;
}

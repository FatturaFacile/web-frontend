/** Wave and batch picking optimization (Mod 056): wire models of the `/wms/picking/*` and `/wms/packing/*` endpoints. */

export const WP_STRATEGIES = ['wave', 'batch', 'cluster', 'zone'] as const;
export type WpStrategy = (typeof WP_STRATEGIES)[number];

export const WP_WAVE_STATUSES = [
  'draft',
  'released',
  'in_progress',
  'partially_picked',
  'picked',
  'packing',
  'completed',
  'cancelled',
] as const;
export type WpWaveStatus = (typeof WP_WAVE_STATUSES)[number];

export const WP_WAVE_ORDER_STATUSES = [
  'pending',
  'picking',
  'picked',
  'staged',
  'packed',
  'short_picked',
] as const;
export type WpWaveOrderStatus = (typeof WP_WAVE_ORDER_STATUSES)[number];

export const WP_LINE_STATUSES = ['pending', 'picked', 'short_picked', 'skipped'] as const;
export type WpLineStatus = (typeof WP_LINE_STATUSES)[number];

export const WP_TASK_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;
export type WpTaskStatus = (typeof WP_TASK_STATUSES)[number];

export const WP_SHORT_REASONS = ['out_of_stock', 'damaged', 'missing_location', 'other'] as const;
export type WpShortReason = (typeof WP_SHORT_REASONS)[number];

export const WP_CART_STATUSES = ['available', 'in_use', 'maintenance'] as const;
export type WpCartStatus = (typeof WP_CART_STATUSES)[number];

export const WP_SCALE_MODES = ['manual', 'serial_bridge', 'network_tcp', 'theoretical'] as const;
export type WpScaleMode = (typeof WP_SCALE_MODES)[number];

export const WP_DELIVERY_PRIORITIES = ['all', 'express', 'standard', 'economy'] as const;
export type WpDeliveryPriority = (typeof WP_DELIVERY_PRIORITIES)[number];

export const WP_WEIGHT_SOURCES = ['scale', 'manual', 'theoretical'] as const;
export type WpWeightSource = (typeof WP_WEIGHT_SOURCES)[number];

export const WP_LABEL_FORMATS = ['ZPL', 'PDF'] as const;
export type WpLabelFormat = (typeof WP_LABEL_FORMATS)[number];

export type WpScanStep = 'location' | 'item' | 'slot';

export interface WpPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface WpEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: WpPageMeta;
}

export interface WpNamed {
  id: string;
  code: string;
  name: string;
}

// --- Rules, carts and stations ---

export interface WpRule {
  id: string;
  warehouse_id: string;
  name: string;
  code: string;
  is_active: boolean;
  priority: number;
  carrier_ids: string[];
  cutoff_time: string | null;
  delivery_priority: WpDeliveryPriority;
  shipping_zone: string | null;
  country_codes: string[];
  postal_code_prefixes: string[];
  single_line_only: boolean;
  max_orders_per_wave: number | null;
  max_lines_per_wave: number | null;
  max_total_weight_kg: string | null;
  default_picking_strategy: WpStrategy;
  auto_release: boolean;
  notes: string | null;
  warehouse?: WpNamed | null;
}

export interface WpRulePayload {
  warehouse_id?: string;
  name: string;
  code: string;
  is_active: boolean;
  priority: number;
  carrier_ids: string[];
  cutoff_time: string | null;
  delivery_priority: WpDeliveryPriority;
  shipping_zone: string | null;
  country_codes: string[];
  postal_code_prefixes: string[];
  single_line_only: boolean;
  max_orders_per_wave: number | null;
  max_lines_per_wave: number | null;
  max_total_weight_kg: number | null;
  default_picking_strategy: WpStrategy;
  auto_release: boolean;
  notes: string | null;
}

export interface WpCartSlot {
  id: string;
  slot_number: number;
  slot_code: string;
  barcode: string;
  current_wave_order_id: string | null;
}

export interface WpCart {
  id: string;
  warehouse_id: string;
  code: string;
  barcode: string;
  slot_count: number;
  status: WpCartStatus;
  notes: string | null;
  warehouse?: WpNamed | null;
  slots?: WpCartSlot[];
}

export interface WpCartPayload {
  warehouse_id?: string;
  code: string;
  barcode: string | null;
  slot_count: number;
  status: WpCartStatus;
  notes: string | null;
}

export interface WpStation {
  id: string;
  warehouse_id: string;
  code: string;
  name: string;
  scale_mode: WpScaleMode;
  scale_endpoint: string | null;
  last_scale_weight_kg: string | null;
  last_scale_at: string | null;
  label_printer_name: string | null;
  doc_printer_name: string | null;
  is_active: boolean;
  warehouse?: WpNamed | null;
}

export interface WpStationPayload {
  warehouse_id?: string;
  code: string;
  name: string;
  scale_mode: WpScaleMode;
  scale_endpoint: string | null;
  label_printer_name: string | null;
  doc_printer_name: string | null;
  is_active: boolean;
}

export interface WpScaleReading {
  mode: WpScaleMode;
  available: boolean;
  weight_kg: string | null;
  read_at: string | null;
}

// --- Planning ---

/** Filters that select the orders of a wave (a saved rule or typed in), also the body of a preview. */
export interface WpWaveRequest {
  rule_id?: string | null;
  warehouse_id?: string | null;
  strategy?: WpStrategy | null;
  customer_id?: string | null;
  carrier_ids?: string[];
  delivery_date_from?: string | null;
  delivery_date_to?: string | null;
  cutoff_time?: string | null;
  product_category_id?: string | null;
  single_line_only?: boolean | null;
  shipping_zone?: string | null;
  country_codes?: string[];
  postal_code_prefixes?: string[];
  delivery_priority?: WpDeliveryPriority | null;
  max_orders?: number | null;
  max_lines?: number | null;
  max_weight_kg?: number | null;
  sales_order_ids?: string[];
  cart_id?: string | null;
  staging_bin_id?: string | null;
  assigned_user_id?: string | null;
  planned_start_at?: string | null;
  notes?: string | null;
  auto_release?: boolean | null;
}

export interface WpPreviewOrder {
  sales_order_id: string;
  order_number: string;
  customer: string;
  lines: number;
  units: string;
  weight_kg: string;
  shortages: { sales_order_item_id: string; stock_item_id: string; short: string }[];
}

export interface WpPreviewTotals {
  orders: number;
  lines: number;
  units: string;
  weight_kg: string;
  required_cart_slots: number;
  cart_slots_available: number | null;
  estimated_walk_distance_meters: number;
  baseline_walk_distance_meters: number;
  distance_saved_percent: number;
  tasks: number;
}

export interface WpPreview {
  strategy: WpStrategy;
  orders: WpPreviewOrder[];
  totals: WpPreviewTotals;
  skipped: { sales_order_id: string; order_number: string; reason: string }[];
}

// --- Waves, tasks and lines ---

export interface WpWave {
  id: string;
  warehouse_id: string;
  wave_number: string;
  rule_id: string | null;
  strategy: WpStrategy;
  status: WpWaveStatus;
  carrier_id: string | null;
  cart_id: string | null;
  staging_bin_id: string | null;
  cutoff_at: string | null;
  planned_start_at: string | null;
  released_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  total_orders: number;
  total_lines: number;
  total_units: string;
  total_weight_kg: string;
  units_picked?: string;
  estimated_walk_distance_meters: string;
  baseline_walk_distance_meters: string;
  distance_saved_percent: string;
  assigned_user_id: string | null;
  notes: string | null;
  warehouse?: WpNamed | null;
  cart?: { id: string; code: string; barcode: string } | null;
}

export interface WpLocation {
  bin_id: string;
  bin_code: string;
  barcode: string;
  zone_code: string;
  aisle: string;
  bay: number | null;
  level: number | null;
  x: number;
  y: number;
  z: number;
}

export interface WpAllocation {
  id: string;
  sales_order_id: string;
  sales_order_line_id: string;
  picking_wave_order_id: string | null;
  target_cart_slot_id: string | null;
  quantity: string;
  quantity_picked: string;
}

export interface WpTaskLine {
  id: string;
  picking_task_id: string;
  picking_wave_id: string;
  sales_order_id: string | null;
  sales_order_item_id: string | null;
  product_id: string | null;
  stock_item_id: string | null;
  lot_id: string | null;
  serial_number: string | null;
  source_location_id: string | null;
  target_cart_slot_id: string | null;
  route_sequence: number;
  step_distance_meters: string;
  quantity_requested: string;
  quantity_picked: string;
  quantity_short: string;
  short_reason: WpShortReason | null;
  status: WpLineStatus;
  picked_by_user_id: string | null;
  picked_at: string | null;
  adjustment_reference: string | null;
  location: WpLocation | null;
  bin?: { id: string; code: string; barcode: string } | null;
  item?: { id: string; sku: string; name: string; barcode: string | null } | null;
  target_slot?: { id: string; slot_code: string; barcode: string } | null;
  allocations?: WpAllocation[];
}

export interface WpTask {
  id: string;
  picking_wave_id: string;
  warehouse_id: string;
  zone_id: string | null;
  handoff_sequence: number;
  assigned_user_id: string | null;
  status: WpTaskStatus;
  total_lines: number;
  estimated_walk_distance_meters: string;
  started_at: string | null;
  completed_at: string | null;
  wave?: { id: string; wave_number: string; strategy: WpStrategy; status: WpWaveStatus } | null;
  lines?: WpTaskLine[];
}

export interface WpWaveOrder {
  id: string;
  sales_order_id: string;
  order_number: string | null;
  customer: string | null;
  sequence_no: number;
  tote_barcode: string | null;
  cart_slot_code: string | null;
  picking_cart_slot_id: string | null;
  status: WpWaveOrderStatus;
}

export interface WpWaveDetail extends WpWave {
  orders: WpWaveOrder[];
  tasks: WpTask[];
  locations: WpLocation[];
}

export interface WpWaveFilters {
  warehouse_id?: string;
  wave_status?: WpWaveStatus | '';
  strategy?: WpStrategy | '';
  assigned_user_id?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface WpPickListLine {
  route_sequence: number;
  bin_code: string | null;
  aisle: string | null;
  bay: number | null;
  level: number | null;
  zone_code: string | null;
  sku: string | null;
  name: string | null;
  lot_number: string | null;
  quantity: string;
  slot_code: string | null;
  orders: (string | { order_number: string; quantity: string; tote_barcode: string | null })[];
}

export interface WpPickList {
  wave_id: string;
  wave_number: string;
  strategy: WpStrategy;
  status: WpWaveStatus;
  orders: { order_number: string; tote_barcode: string | null; cart_slot_code: string | null }[];
  estimated_walk_distance_meters: string;
  distance_saved_percent: string;
  tasks: {
    task_id: string;
    handoff_sequence: number;
    zone_id: string | null;
    estimated_walk_distance_meters: string;
    lines: WpPickListLine[];
  }[];
}

// --- Execution ---

export interface WpScanResult {
  valid: boolean;
  step: WpScanStep;
  next_step: WpScanStep | null;
  reason: string | null;
}

export interface WpShortPreview {
  bin_id: string | null;
  bin_code: string | null;
  stock_item_id: string | null;
  sku: string | null;
  quantity_requested: string;
  quantity_picked: string;
  quantity_short: string;
  book_on_hand: string;
  book_reserved: string;
  adjustment_quantity: string;
  book_after: string;
}

export interface WpReconciliation {
  reference: string | null;
  adjusted: string;
  reallocatable: string;
}

export interface WpShortResult {
  data: WpTaskLine;
  reconciliation: WpReconciliation;
}

// --- Packing ---

export interface WpPackingLine {
  sales_order_line_id: string;
  product_id: string;
  stock_item_id: string;
  sku: string;
  description: string;
  barcode: string | null;
  ordered: string;
  picked: string;
  packed: string;
  remaining: string;
  unit_weight_kg: string;
}

export interface WpPackagingType {
  code: string;
  tare_kg: number;
  length_cm: number;
  width_cm: number;
  height_cm: number;
}

export interface WpParcelItem {
  id: string;
  sales_order_line_id: string;
  product_id: string | null;
  lot_id: string | null;
  quantity: string;
}

export interface WpParcel {
  id: string;
  packing_session_id: string;
  sales_order_id: string;
  delivery_note_id: string | null;
  parcel_number: number;
  sscc_code: string | null;
  tracking_number: string | null;
  packaging_type_code: string | null;
  length_cm: string | null;
  width_cm: string | null;
  height_cm: string | null;
  theoretical_weight_kg: string;
  actual_weight_kg: string | null;
  weight_source: WpWeightSource;
  carrier_label_format: WpLabelFormat | null;
  has_label: boolean;
  status: 'open' | 'closed';
  packed_at: string | null;
  items?: WpParcelItem[];
}

export interface WpNextOrder {
  wave_order_id: string;
  sales_order_id: string;
  order_number: string;
  tote_barcode: string | null;
  cart_slot_code: string | null;
}

export interface WpSession {
  id: string;
  picking_wave_id: string | null;
  sales_order_id: string;
  packing_station_id: string;
  operator_user_id: string | null;
  status: 'open' | 'weighing' | 'closed' | 'cancelled';
  delivery_note_id: string | null;
  delivery_note_number: string | null;
  started_at: string | null;
  closed_at: string | null;
  order: {
    id: string;
    order_number: string;
    customer: string;
    address_lines: string[];
    shipping_method: string | null;
  } | null;
  wave_order: {
    id: string;
    tote_barcode: string | null;
    cart_slot_code: string | null;
    status: WpWaveOrderStatus;
  } | null;
  lines: WpPackingLine[];
  packaging_types: WpPackagingType[];
  next_order: WpNextOrder | null;
  parcels: WpParcel[];
}

export interface WpSessionEnvelope extends WpEnvelope<WpSession> {
  resolved_via?: 'slot' | 'tote' | 'wave' | 'order';
}

export interface WpParcelPayload {
  packaging_type_code?: string | null;
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  items?: { sales_order_line_id: string; quantity: number; lot_id?: string | null }[];
}

export interface WpVentilationTarget {
  sales_order_id: string;
  order_number: string;
  tote_barcode: string | null;
  cart_slot_code: string | null;
  sales_order_line_id: string;
  remaining: string;
}

export interface WpVentilation {
  stock_item_id: string;
  sku: string;
  name: string;
  targets: WpVentilationTarget[];
}

export interface WpPackingList {
  order_number: string;
  customer: string;
  address_lines: string[];
  delivery_note_number: string | null;
  parcel_count: number;
  total_weight_kg: string;
  parcels: {
    parcel_id: string;
    parcel_number: number;
    sscc_code: string | null;
    tracking_number: string | null;
    packaging_type_code: string | null;
    weight_kg: string;
    items: {
      sales_order_line_id: string;
      sku: string | null;
      description: string | null;
      lot_number: string | null;
      quantity: string;
    }[];
  }[];
}

export interface WpCloseResult {
  session: WpSession;
  delivery_note: { id: string; number: string };
  packing_list: WpPackingList;
  next_order: WpNextOrder | null;
}

export interface WpLookups {
  carriers: WpNamed[];
  categories: WpNamed[];
}

export interface WpLookupOption {
  id: string;
  label: string;
}

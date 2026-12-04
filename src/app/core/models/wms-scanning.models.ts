/** Types of the mobile and handheld scanning API (Mod 055, issue 342): `/api/v1/wms/scanning`, `/sync`, `/devices`, `/scanner-profiles`. */

// --- Enumerations (the labels are the `WMSSCAN.V.*` dictionary keys) ---

export const WS_WORKFLOWS = [
  'lookup',
  'receiving',
  'putaway',
  'picking',
  'packing',
  'inventory_count',
  'transfer',
] as const;
export type WsWorkflow = (typeof WS_WORKFLOWS)[number];

/** The flows that post stock or change a record (everything but the inspector). */
export const WS_GUIDED_WORKFLOWS = [
  'receiving',
  'putaway',
  'picking',
  'packing',
  'inventory_count',
  'transfer',
] as const;
export type WsGuidedWorkflow = (typeof WS_GUIDED_WORKFLOWS)[number];

export const WS_SIGNALS = ['success', 'warning', 'error'] as const;
export type WsSignal = (typeof WS_SIGNALS)[number];

export const WS_AUDIO_CUES = ['chime_high', 'beep_double', 'buzz_low'] as const;
export type WsAudioCue = (typeof WS_AUDIO_CUES)[number];

export const WS_DRIVERS = [
  'zebra_datawedge',
  'honeywell_mobility',
  'datalogic_sdk',
  'uhf_rfid_reader',
  'mobile_camera',
  'keyboard_wedge',
] as const;
export type WsDriver = (typeof WS_DRIVERS)[number];

export const WS_DEVICE_STATUSES = ['active', 'inactive', 'retired'] as const;
export type WsDeviceStatus = (typeof WS_DEVICE_STATUSES)[number];

export const WS_SYNC_STATUSES = ['processed', 'conflict', 'resolved', 'discarded'] as const;
export type WsSyncStatus = (typeof WS_SYNC_STATUSES)[number];

export const WS_SHORT_REASONS = ['out_of_stock', 'damaged', 'missing_location', 'other'] as const;
export type WsShortReason = (typeof WS_SHORT_REASONS)[number];

export const WS_CONTAINER_TYPES = [
  'euro_pallet',
  'industrial_pallet',
  'roll_cage',
  'carton',
  'tote',
  'ibc',
  'drum',
  'custom',
] as const;
export type WsContainerType = (typeof WS_CONTAINER_TYPES)[number];

export const WS_CONNECTIVITY = ['wifi', 'cellular', 'ethernet', 'offline'] as const;
export type WsConnectivity = (typeof WS_CONNECTIVITY)[number];

export const WS_CONFLICT_ACTIONS = ['retry', 'accept', 'discard'] as const;
export type WsConflictAction = (typeof WS_CONFLICT_ACTIONS)[number];

/** How a sync log entry was closed: by a supervisor (retry, accept, discard) or by the conflict policy (`auto`). */
export type WsSyncResolution = WsConflictAction | 'auto';

/** What the server does with a refused offline event before a supervisor sees it. */
export const WS_CONFLICT_POLICIES = [
  'manual',
  'server_wins',
  'last_write_wins',
  'merge_quantities',
] as const;
export type WsConflictPolicy = (typeof WS_CONFLICT_POLICIES)[number];

/** What a transfer scan does: move stock between two bins, ship an approved order, receive an order in transit. */
export const WS_TRANSFER_LEGS = ['move', 'ship', 'receive'] as const;
export type WsTransferLeg = (typeof WS_TRANSFER_LEGS)[number];

export const WS_ENTITY_TYPES = ['load_unit', 'bin', 'serial', 'lot', 'item', 'unknown'] as const;
export type WsEntityType = (typeof WS_ENTITY_TYPES)[number];

export const WS_EXPIRY_STATUSES = ['none', 'valid', 'near_expiry', 'expired'] as const;
export type WsExpiryStatus = (typeof WS_EXPIRY_STATUSES)[number];

export const WS_LED_COLORS = ['green', 'amber', 'red', 'off'] as const;
export type WsLedColor = (typeof WS_LED_COLORS)[number];

export const WS_UHF_SESSIONS = ['S0', 'S1', 'S2', 'S3'] as const;
export type WsUhfSession = (typeof WS_UHF_SESSIONS)[number];

export type WsCountMode = 'add' | 'set';
export type WsOperation = 'commit' | 'burst';

// --- Envelopes ---

/** Answer of the scan actions: `{success, message, data, meta}`. */
export interface WsEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface WsPageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

/** A Laravel resource collection: `{data, links, meta}`. */
export interface WsPage<T> {
  data: T[];
  links?: Record<string, string | null>;
  meta: WsPageMeta;
}

// --- Feedback directive and outcomes ---

/** What the terminal shows and plays after a scan (green, amber or red with the matching tone and vibration). */
export interface WsFeedback {
  feedback_signal: WsSignal;
  haptic_pattern: number[];
  audio_cue: string;
  error_code: string | null;
  code: string;
  /** Already localised by the API: shown as it is. */
  message: string;
  next_expected_scan: string | null;
  details: Record<string, unknown>;
}

export interface WsOutcome<T = Record<string, unknown>> {
  accepted: boolean;
  feedback: WsFeedback;
  data: T;
}

// --- Decoding and resolution ---

export interface WsGs1Element {
  ai: string;
  key: string;
  kind: string;
  raw: string;
  value: string;
  unit: string | null;
  valid: boolean;
  error: string | null;
  /** Localised name of the application identifier. */
  label: string;
}

export interface WsEpc {
  scheme?: string;
  uri?: string;
  gtin?: string;
  sscc?: string;
  serial?: string | number;
  filter?: number | string;
  [key: string]: unknown;
}

export interface WsDecodedScan {
  raw: string;
  normalized: string;
  symbology_identifier: string | null;
  symbology: string;
  kind: string;
  is_gs1: boolean;
  valid: boolean;
  elements: WsGs1Element[];
  attributes: Record<string, string>;
  epc: WsEpc | null;
  errors: string[];
  warnings: string[];
}

export interface WsResolvedItem {
  id: string;
  sku: string;
  name: string;
  uom: string | null;
  tracking_type: string;
  gtin: string | null;
  product_id: string | null;
}

export interface WsResolvedLot {
  id: string | null;
  lot_number: string;
  exists: boolean;
  expiration_date: string | null;
  is_quarantined: boolean;
  auto_create_eligible: boolean;
}

export interface WsResolvedSerial {
  id: string;
  serial_number: string;
  status: string;
  warehouse_bin_id: string | null;
  lot_id: string | null;
}

export interface WsResolvedBin {
  id: string;
  code: string;
  barcode: string | null;
  bin_type: string | null;
  warehouse_id: string | null;
  zone_id: string | null;
  zone_type: string | null;
  is_locked: boolean;
}

export interface WsResolvedLoadUnit {
  id: string;
  lpn: string;
  sscc: string | null;
  status: string;
  container_type: string | null;
  warehouse_id: string | null;
  bin_id: string | null;
}

export interface WsExpiry {
  date: string | null;
  status: WsExpiryStatus;
  days_left: number | null;
}

export interface WsStockBin {
  bin_id: string;
  barcode: string | null;
  lot_id: string | null;
  on_hand: string;
  available: string;
}

export interface WsStockFigures {
  on_hand: string;
  reserved: string;
  available: string;
  bins: WsStockBin[];
}

export interface WsResolution {
  resolved: boolean;
  entity_type: WsEntityType;
  matched_by: string[];
  item: WsResolvedItem | null;
  lot: WsResolvedLot | null;
  serial: WsResolvedSerial | null;
  bin: WsResolvedBin | null;
  load_unit: WsResolvedLoadUnit | null;
  expiry: WsExpiry;
  scanned_quantity: string | null;
  weights: Record<string, string>;
  stock: WsStockFigures | null;
}

/** `POST /scanning/resolve`. */
export interface WsResolveResult {
  decoded: WsDecodedScan;
  resolution: WsResolution;
  feedback: WsFeedback;
}

// --- Guided flows ---

/** The keys a flow reads (`context` of the request): order, pick line, count session, load unit, bins, quantities... */
export interface WsScanContext {
  purchase_order_id?: string;
  pick_line_id?: string;
  session_id?: string;
  load_unit_id?: string;
  stock_item_id?: string;
  lot_id?: string | null;
  bin_code?: string;
  source_bin_code?: string;
  destination_bin_code?: string;
  scanned_quantity?: number;
  allow_over_receipt?: boolean;
  allow_override?: boolean;
  create_load_unit?: boolean;
  container_type?: WsContainerType;
  action?: 'open' | 'pack' | 'seal';
  gross_weight_kg?: number;
  seal_number?: string;
  short_reason?: WsShortReason;
  lot_number?: string;
  expiration_date?: string;
  serial_number?: string;
  delivery_note_ref?: string;
  blind?: boolean;
  /** Transfer flow: what the scans do, the order they belong to and the items scanned so far. */
  leg?: WsTransferLeg;
  transfer_order_id?: string;
  final?: boolean;
  damaged_qty?: number;
  lines?: WsTransferScanLine[];
}

export interface WsVerifyRequest {
  scan: string;
  step?: string;
  device_uid?: string;
  warehouse_id?: string | null;
  quantity?: number;
  context?: WsScanContext;
}

export interface WsCommitRequest extends WsVerifyRequest {
  device_uid: string;
  client_event_uuid: string;
  sequence_number?: number;
  scanned_at?: string;
}

/** Answer of a verification: the outcome with what was decoded and resolved. */
export interface WsVerifyResult<T = Record<string, unknown>> extends WsOutcome<T> {
  decoded: WsDecodedScan;
  resolution: WsResolution;
}

export interface WsConflictInfo {
  code: string;
  message: string;
}

/** The conflict policy that closed an offline event without a supervisor, and why. */
export interface WsAutoResolution {
  policy: WsConflictPolicy;
  note: string;
  conflict_code: string | null;
}

/** Answer of a post: the ledger entry of the event (also the body of a 422). */
export interface WsSubmitResult<T = Record<string, unknown>> {
  client_event_uuid: string;
  sequence_number: number;
  status: WsSyncStatus;
  already_processed: boolean;
  result: WsOutcome<T> | null;
  conflict: WsConflictInfo | null;
  /** Set when a conflict policy applied or dropped the event (status resolved or discarded). */
  auto_resolution?: WsAutoResolution | null;
}

// --- Transfer flow ---

/** One line of a transfer order as the API describes it; quantities are decimal strings. */
export interface WsTransferLine {
  id: string;
  stock_item_id: string;
  sku: string | null;
  lot_id: string | null;
  lot_number: string | null;
  quantity: string;
  quantity_shipped: string;
  quantity_received: string;
  quantity_damaged: string;
  outstanding: string;
}

export interface WsTransferOrder {
  id: string;
  transfer_number: string;
  status: string;
  source_warehouse_id: string;
  destination_warehouse_id: string;
  transit_bin_id: string | null;
  lines: WsTransferLine[];
}

/** An item scanned for a shipment or a receipt: what the terminal sends back as `lines`. */
export interface WsTransferScanLine {
  stock_item_id: string;
  lot_id?: string | null;
  quantity: number;
  damaged_qty?: number;
}

export interface WsTransferOrderData {
  order: WsTransferOrder;
  leg: WsTransferLeg;
}

export interface WsTransferItemData {
  item: WsResolvedItem;
  entry: { stock_item_id: string; lot_id: string | null; quantity: string; damaged_qty: string };
  progress?: { scanned: string; total: string };
  complete: boolean;
}

export interface WsTransferPostData {
  order?: WsTransferOrder;
  movement_id?: string;
  destination_bin_id?: string;
}

// --- Data of the step answers ---

export interface WsOrderLine {
  line_id: string;
  line_number: number | null;
  stock_item_id: string;
  sku: string;
  ordered: string;
  received: string;
  remaining: string;
}

export interface WsOrder {
  id: string;
  number: string;
  supplier_id: string | null;
  status: string;
  lines: WsOrderLine[];
}

export interface WsReceivingDocumentData {
  order: WsOrder;
}

export interface WsReceivingLocationData {
  bin: { id: string; code: string; zone_type: string | null };
}

export interface WsReceivingItemData {
  item: WsResolvedItem;
  lot_number: string | null;
  expiration_date: string | null;
  serial_number: string | null;
  quantity: string;
  line: (WsOrderLine & { remaining_after?: string }) | null;
  expiry: WsExpiry;
}

export interface WsPutawaySource {
  type: 'load_unit' | 'item';
  id?: string;
  lpn?: string;
  sscc?: string | null;
  stock_item_id?: string;
  sku?: string;
  lot_id?: string | null;
  quantity?: string;
  bin_id: string;
}

export interface WsPutawaySuggestion {
  bin_id: string;
  code: string;
  full_path_code?: string | null;
  zone_code?: string | null;
  score?: number;
  distance_to_dock?: number | null;
}

export interface WsPutawaySourceData {
  source: WsPutawaySource;
  suggestions: WsPutawaySuggestion[];
  expiry: WsExpiry;
}

export interface WsPickItemData {
  item_verified: boolean;
  scanned_quantity: string;
  quantity_to_pick: string;
  remaining: string;
  lot: WsResolvedLot | null;
  expiry: WsExpiry;
}

export interface WsLoadUnitRollup {
  gross_weight_kg?: string;
  [key: string]: unknown;
}

export interface WsPackedUnit {
  id: string;
  lpn: string;
  sscc: string | null;
  status: string;
  bin_id: string | null;
  rollup: WsLoadUnitRollup;
}

export interface WsPackingData {
  load_unit?: WsPackedUnit;
  ready_for_dispatch?: boolean;
  expected_gross_weight_kg?: string;
  gross_weight_kg?: number | null;
  quantity?: string;
}

export interface WsCountLine {
  line_id: string;
  bin_id: string;
  bin_code: string | null;
  stock_item_id: string;
  sku: string | null;
  lot_id: string | null;
  counted_quantity: string | null;
  /** Null for a blind session. */
  system_quantity: string | null;
  discrepancy_quantity: string | null;
  recount_required: boolean;
}

export interface WsBurstData {
  session_id: string;
  blind: boolean;
  lines: WsCountLine[];
  scans: number;
  counted_units: string;
  duplicates: number;
  unresolved: string[];
  current_bin: { id: string; code: string } | null;
}

export interface WsBurstScan {
  scan: string;
  quantity?: number;
}

export interface WsBurstRequest {
  device_uid: string;
  client_event_uuid: string;
  sequence_number?: number;
  scanned_at?: string;
  bin_code?: string | null;
  mode?: WsCountMode;
  blind?: boolean;
  scans: WsBurstScan[];
}

export interface WsCountSummary {
  session_id: string;
  session_number: string;
  status: string;
  blind: boolean;
  lines_total: number;
  lines_counted: number;
  lines_with_variance: number;
  variance_value: string;
  recount_required: number;
  lines: WsCountLine[];
}

export interface WsReconcileResult {
  adjustment_id: string;
  session_id: string;
}

// --- Offline queue and sync ---

/** An event of the offline queue of a terminal. */
export interface WsQueuedEvent {
  client_event_uuid: string;
  device_uid: string;
  sequence_number: number;
  /** UTC ISO time of the scan. */
  scanned_at: string;
  workflow: WsGuidedWorkflow;
  operation: WsOperation;
  payload: Record<string, unknown>;
}

export interface WsPushRequest {
  events: WsQueuedEvent[];
}

export interface WsPushResult {
  processed: number;
  duplicates: number;
  conflicts: number;
  /** Events a conflict policy closed (applied again or dropped) without a supervisor. */
  auto_resolved?: number;
  results: WsSubmitResult[];
}

export interface WsPullRequest {
  device_uid?: string;
  warehouse_id?: string | null;
  since?: string | null;
  limit?: number;
  offset?: number;
}

export interface WsSnapshotItem {
  id: string;
  sku: string;
  name: string;
  uom: string | null;
  tracking_type: string;
  gtin: string | null;
  barcode_custom: string | null;
  product_barcode: string | null;
}

export interface WsSnapshotBin {
  id: string;
  code: string;
  barcode: string | null;
  warehouse_id: string | null;
  zone_type: string | null;
  bin_type: string | null;
  is_locked: boolean;
}

export interface WsGs1Definition {
  ai: string;
  key: string;
  kind: string;
  length?: number | null;
  max?: number;
  unit: string | null;
}

export interface WsGs1Rules {
  near_expiry_days: number;
  group_separator_ascii: number;
  internal_roles: Record<string, string>;
  application_identifiers: WsGs1Definition[];
  /** Italian pharmaceutical code: Code 39 "A" + 9 digits, GTIN "380" / "0380" + AIC + check digit. */
  pharma_aic?: {
    length: number;
    code39_prefix: string;
    gtin13_prefix: string;
    gtin14_prefix: string;
  };
}

export interface WsSnapshotPickLine {
  pick_line_id: string;
  pick_list_id: string;
  pick_list_number: string | null;
  sequence: number | null;
  bin_id: string;
  bin_code: string | null;
  bin_barcode: string | null;
  stock_item_id: string;
  sku: string | null;
  lot_id: string | null;
  lot_number: string | null;
  quantity_to_pick: string;
}

export interface WsSnapshotCountLine {
  line_id: string;
  bin_code: string | null;
  sku: string | null;
  lot_id: string | null;
  system_quantity: string | null;
  counted_quantity: string | null;
}

export interface WsSnapshotCountSession {
  id: string;
  session_number: string;
  warehouse_id: string | null;
  is_blind: boolean;
  lines: WsSnapshotCountLine[];
}

export interface WsSnapshotDevice {
  id: string;
  device_uid: string;
  vendor_driver: WsDriver;
  warehouse_id: string | null;
  profile: {
    code: string;
    config: Record<string, unknown> | null;
    symbologies: string[] | null;
    feedback_rules: Record<string, unknown> | null;
    wedge: WsWedgeProfile | null;
  } | null;
}

export interface WsSnapshot {
  server_time: string;
  cursor: string;
  full: boolean;
  has_more: boolean;
  next_offset: number | null;
  items: WsSnapshotItem[];
  bins: WsSnapshotBin[];
  gs1_rules: WsGs1Rules;
  tasks: {
    pick_lines: WsSnapshotPickLine[];
    count_sessions: WsSnapshotCountSession[];
    /** Approved orders to ship and orders in transit to receive (absent in a snapshot cached by an older terminal). */
    transfer_orders?: WsTransferOrder[];
  };
  /** The conflict policy that applies to this device. */
  sync?: { conflict_policy: WsConflictPolicy };
  device: WsSnapshotDevice | null;
}

// --- Scan activity ---

export interface WsScanEvent {
  id: string;
  device_id: string | null;
  device_name?: string | null;
  warehouse_id: string | null;
  user_id: string | null;
  workflow: WsWorkflow;
  step: string | null;
  operation: string;
  raw_scan: string;
  symbology: string | null;
  scan_kind: string | null;
  resolved_type: string | null;
  parsed: Record<string, unknown>;
  signal: WsSignal;
  error_code: string | null;
  message: string | null;
  latency_ms: number | null;
  client_event_uuid: string | null;
  scanned_at: string;
}

export interface WsEventFilters {
  device_id?: string;
  warehouse_id?: string;
  user_id?: string;
  workflow?: WsWorkflow;
  signal?: WsSignal;
  vendor_driver?: WsDriver;
  status?: string;
  sync_status?: WsSyncStatus;
  search?: string;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface WsOverview {
  window_hours: number;
  scans: number;
  success: number;
  warnings: number;
  errors: number;
  error_rate: number;
  average_latency_ms: number;
  by_workflow: Record<string, number>;
  devices_total: number;
  devices_online: number;
  open_conflicts: number;
}

export interface WsSyncLog {
  id: string;
  device_id: string | null;
  device_uid: string;
  user_id: string | null;
  client_event_uuid: string;
  sequence_number: number;
  workflow: WsGuidedWorkflow;
  operation: WsOperation;
  payload: Record<string, unknown>;
  result: WsOutcome | null;
  status: WsSyncStatus;
  conflict_code: string | null;
  conflict_message: string | null;
  scanned_at: string;
  processed_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution: WsSyncResolution | null;
  resolution_note: string | null;
  /** The conflict policy that closed the event without a supervisor. */
  auto_resolution_policy?: WsConflictPolicy | null;
}

/** The company-wide conflict policy of the offline sync (`GET/PUT /wms/sync/settings`). */
export interface WsSyncSettings {
  conflict_policy: WsConflictPolicy;
  policies: WsConflictPolicy[];
  updated_at: string | null;
}

export interface WsConflictResolution {
  action: WsConflictAction;
  note?: string | null;
}

// --- Devices and profiles ---

export interface WsDevice {
  id: string;
  device_uid: string;
  name: string;
  vendor_driver: WsDriver;
  model: string | null;
  os_version: string | null;
  app_version: string | null;
  status: WsDeviceStatus;
  warehouse_id: string | null;
  warehouse_zone_id: string | null;
  profile_id: string | null;
  assigned_user_id: string | null;
  battery_level: number | null;
  is_charging: boolean | null;
  connectivity: WsConnectivity | null;
  is_online: boolean;
  last_ip: string | null;
  registered_at: string | null;
  last_heartbeat_at: string | null;
  telemetry: Record<string, unknown>;
  profile?: { id: string; code: string; name: string } | null;
  warehouse?: { id: string; name: string } | null;
}

export interface WsDevicePayload {
  device_uid?: string;
  name?: string | null;
  vendor_driver: WsDriver;
  model?: string | null;
  os_version?: string | null;
  app_version?: string | null;
  warehouse_id?: string | null;
  warehouse_zone_id?: string | null;
  profile_id?: string | null;
  assigned_user_id?: string | null;
  status?: WsDeviceStatus;
}

export interface WsHeartbeat {
  battery_level?: number | null;
  is_charging?: boolean | null;
  connectivity?: WsConnectivity | null;
  app_version?: string | null;
  telemetry?: {
    signal_dbm?: number;
    queued_events?: number;
    free_storage_mb?: number;
    scanner_status?: string;
  };
}

export interface WsDeviceFilters {
  warehouse_id?: string;
  vendor_driver?: WsDriver;
  status?: WsDeviceStatus;
  search?: string;
  per_page?: number;
  page?: number;
}

export interface WsWedgeProfile {
  prefix?: string | null;
  suffix?: string | null;
  inter_char_ms?: number | null;
  min_length?: number | null;
}

export interface WsProfileConfig {
  action?: string;
  category?: string;
  data_extra?: string;
  intent_delivery?: number;
  scanner_selection?: string;
  antenna_power_dbm?: number;
  session?: WsUhfSession;
  rssi_threshold_dbm?: number;
  dedup_window_ms?: number;
  torch?: boolean;
  scan_interval_ms?: number;
  [key: string]: unknown;
}

export interface WsFeedbackRule {
  beep?: string | null;
  vibrate_ms?: number[] | null;
  led?: WsLedColor | null;
  duration_ms?: number | null;
}

export type WsFeedbackRules = Partial<Record<WsSignal, WsFeedbackRule>>;

export interface WsProfile {
  id: string;
  code: string;
  name: string;
  vendor_driver: WsDriver;
  description: string | null;
  config: WsProfileConfig;
  symbologies: string[];
  feedback_rules: WsFeedbackRules;
  wedge: WsWedgeProfile;
  /** The conflict policy of the devices on this profile; null follows the company setting. */
  conflict_policy?: WsConflictPolicy | null;
  is_default: boolean;
  is_active: boolean;
  devices_count?: number | null;
  created_at: string | null;
}

export interface WsProfilePayload {
  code: string;
  name: string;
  vendor_driver: WsDriver;
  description?: string | null;
  config?: WsProfileConfig;
  symbologies?: string[];
  feedback_rules?: WsFeedbackRules;
  wedge?: WsWedgeProfile;
  conflict_policy?: WsConflictPolicy | null;
  is_default?: boolean;
  is_active?: boolean;
}

export interface WsProfileFilters {
  vendor_driver?: WsDriver;
  search?: string;
  per_page?: number;
  page?: number;
}

export interface WsProvisioning {
  driver: WsDriver;
  format: string;
  profile_name: string;
  filename: string;
  device_uid: string;
  payload: Record<string, unknown>;
  checksum: string;
  generated_at: string;
}

export interface WsReferenceDriver {
  driver: WsDriver;
  is_rfid: boolean;
  defaults: WsProfileConfig;
}

export interface WsReference {
  drivers: WsReferenceDriver[];
  symbologies: string[];
  default_symbologies: string[];
  feedback_defaults: WsFeedbackRules;
  near_expiry_days: number;
  heartbeat_stale_minutes: number;
  application_identifiers: { ai: string; key: string; kind: string; unit: string | null }[];
}

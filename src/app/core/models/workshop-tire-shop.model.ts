/**
 * Models of the workshop and tire shop vertical (Mod 124, issue #370): vehicle registry, tire hotel, bay planner, work orders, seasonal campaigns.
 * They mirror `modules/117_WorkshopTireShop/FRONTEND_CONTRACT.md` of the API. Amounts the API sends as decimal strings stay strings.
 */

export const WTS_SEASONS = ['winter', 'summer', 'all_season'] as const;
export type WtsSeason = (typeof WTS_SEASONS)[number];

export const WTS_RIM_TYPES = ['alloy', 'steel', 'none'] as const;
export type WtsRimType = (typeof WTS_RIM_TYPES)[number];

export const WTS_DEPOSIT_STATUSES = [
  'checked_in',
  'picking_requested',
  'prepared_for_bay',
  'checked_out',
  'disposed',
] as const;
export type WtsDepositStatus = (typeof WTS_DEPOSIT_STATUSES)[number];

export const WTS_VEHICLE_CLASSES = ['passenger', 'commercial', 'special'] as const;
export type WtsVehicleClass = (typeof WTS_VEHICLE_CLASSES)[number];

export const WTS_COUNTRIES = ['CH', 'IT'] as const;
export type WtsCountry = (typeof WTS_COUNTRIES)[number];

export const WTS_BAY_TYPES = ['mechanic', 'alignment', 'tire_change'] as const;
export type WtsBayType = (typeof WTS_BAY_TYPES)[number];

export const WTS_WORK_ORDER_STATUSES = [
  'draft',
  'booked',
  'checked_in',
  'in_progress',
  'completed',
  'invoiced',
  'cancelled',
] as const;
export type WtsWorkOrderStatus = (typeof WTS_WORK_ORDER_STATUSES)[number];

export const WTS_CAMPAIGN_KINDS = ['season', 'inspection'] as const;
export type WtsCampaignKind = (typeof WTS_CAMPAIGN_KINDS)[number];

export const WTS_CAMPAIGN_CHANNELS = ['email', 'sms', 'whatsapp'] as const;
export type WtsCampaignChannel = (typeof WTS_CAMPAIGN_CHANNELS)[number];

export const WTS_DISPATCH_STATUSES = ['pending', 'sent', 'failed', 'skipped'] as const;
export type WtsDispatchStatus = (typeof WTS_DISPATCH_STATUSES)[number];

export const WTS_SERVICE_ENTRY_TYPES = [
  'service',
  'tire_change',
  'inspection',
  'repair',
  'recall',
  'other',
] as const;
export type WtsServiceEntryType = (typeof WTS_SERVICE_ENTRY_TYPES)[number];

export const WTS_TIRE_CATEGORIES = ['passenger', 'light_truck', 'truck', 'motorcycle'] as const;
export type WtsTireCategory = (typeof WTS_TIRE_CATEGORIES)[number];

export const WTS_ALERT_SEVERITIES = ['danger', 'warning', 'info'] as const;
export type WtsAlertSeverity = (typeof WTS_ALERT_SEVERITIES)[number];

export const WTS_VAT_REGIMES = ['standard', 'reduced', 'exempt'] as const;
export type WtsVatRegime = (typeof WTS_VAT_REGIMES)[number];

export const WTS_INSPECTION_STATUSES = ['ok', 'warning', 'critical', 'overdue', 'unknown'] as const;
export type WtsInspectionStatus = (typeof WTS_INSPECTION_STATUSES)[number];

/** Wheel positions of the API (front left, front right, rear left, rear right); the labels are AS, AD, PS, PD. */
export const WTS_WHEELS = ['fl', 'fr', 'rl', 'rr'] as const;
export type WtsWheel = (typeof WTS_WHEELS)[number];

export const WTS_WHEEL_CODES = ['AS', 'AD', 'PS', 'PD'] as const;
export type WtsWheelCode = (typeof WTS_WHEEL_CODES)[number];

export const WTS_DAMAGE_ZONES = ['front', 'rear', 'left', 'right', 'roof'] as const;
export type WtsDamageZone = (typeof WTS_DAMAGE_ZONES)[number];

export const WTS_DAMAGE_TYPES = ['scratch', 'dent', 'crack', 'other'] as const;
export type WtsDamageType = (typeof WTS_DAMAGE_TYPES)[number];

/** Error codes of the problem responses (`workshopTireShop.error.<code>`). */
export const WTS_ERROR_CODES = [
  'plate_taken',
  'type_approval_invalid',
  'bin_not_found',
  'bin_full',
  'deposit_invalid_transition',
  'work_order_locked',
  'schedule_invalid',
  'bay_not_found',
  'bay_inactive',
  'bay_overlap',
  'courtesy_car_is_vehicle',
  'courtesy_car_needs_schedule',
  'courtesy_car_unavailable',
  'work_order_invalid_transition',
  'use_invoice_conversion',
  'work_order_needs_schedule',
  'work_order_not_invoiceable',
  'work_order_not_completed',
  'customer_required',
  'pfu_bracket_missing',
  'vrg_tariff_missing',
  'bay_code_taken',
  'tariff_code_taken',
  'tariff_read_only',
  'bay_type_mismatch',
  'no_bay_available',
  'booking_link_invalid',
  'vehicle_not_found',
] as const;
export type WtsErrorCode = (typeof WTS_ERROR_CODES)[number];

// --- Envelopes ---

export interface WtsPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface WtsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: WtsPageMeta;
}

/** RFC 7807 problem of a refused call: `detail` is already translated by the API, `code` is for branching. */
export interface WtsProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

// --- Dictionary and dashboard ---

export interface WtsTreadConfig {
  legal_minimum_mm: number;
  winter_recommended_mm: number;
}

export interface WtsInspectionRuleConfig {
  first_years: number;
  then_years: number[];
  rule: string;
}

export interface WtsBookingConfig {
  slot_minutes: number;
  day_start: string;
  day_end: string;
  default_duration_minutes: Record<WtsBayType, number>;
}

export interface WtsCatalogs {
  enums?: Record<string, string[]>;
  tread?: WtsTreadConfig;
  inspection_rules?: Record<string, Record<string, WtsInspectionRuleConfig>>;
  vat?: Record<string, Record<WtsVatRegime, number>>;
  booking?: WtsBookingConfig;
  deposit_transitions?: Record<string, string[]>;
  work_order_transitions?: Record<string, string[]>;
}

export interface WtsDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: WtsCatalogs;
}

export interface WtsDashboard {
  vehicles: number;
  inspections_due_30_days: number;
  inspections_overdue: number;
  deposits_in_warehouse: number;
  picking_queue: number;
  open_work_orders: number;
  appointments_today: number;
  to_invoice: number;
  last_campaign_run?: {
    id: string;
    run_date: string;
    dispatched: number;
    failed: number;
  } | null;
}

export interface WtsProvisionResult {
  bays_created: number;
  bins_created: number;
}

// --- Vehicles ---

export interface WtsTypeApproval {
  raw?: string;
  normalized?: string;
  valid: boolean;
  kind: string | null;
  issues: string[];
}

export interface WtsVehicle {
  id: string;
  customer_id: string | null;
  customer_name?: string;
  license_plate: string;
  vin_number: string | null;
  swiss_type_approval_code: string | null;
  country_code: WtsCountry;
  vehicle_class: WtsVehicleClass;
  make: string | null;
  model: string | null;
  version: string | null;
  engine_code: string | null;
  fuel_type: string | null;
  kw_power: number | null;
  first_registration_date: string | null;
  current_mileage_km: number | null;
  next_inspection_due_date: string | null;
  next_inspection_rule: string | null;
  approved_tire_sizes: string[];
  digital_service_book_notes: string | null;
  created_at: string | null;
}

export interface WtsVehiclePayload {
  license_plate: string;
  customer_id?: string | null;
  vin_number?: string | null;
  swiss_type_approval_code?: string | null;
  country_code?: WtsCountry;
  vehicle_class?: WtsVehicleClass;
  make?: string | null;
  model?: string | null;
  version?: string | null;
  engine_code?: string | null;
  fuel_type?: string | null;
  kw_power?: number | null;
  first_registration_date?: string | null;
  current_mileage_km?: number | null;
  next_inspection_due_date?: string | null;
  approved_tire_sizes?: string[];
  digital_service_book_notes?: string | null;
}

export interface WtsVehicleSpec {
  license_plate: string | null;
  vin_number: string | null;
  swiss_type_approval_code: string | null;
  country_code: WtsCountry | null;
  vehicle_class: WtsVehicleClass | null;
  make: string | null;
  model: string | null;
  version: string | null;
  engine_code: string | null;
  fuel_type: string | null;
  kw_power: number | null;
  first_registration_date: string | null;
  approved_tire_sizes: string[];
  source: string | null;
  is_mock: boolean;
}

export interface WtsLookupResult {
  found: boolean;
  key: { type: string; value: string };
  from_cache: boolean;
  source: string | null;
  vehicle: WtsVehicleSpec | null;
  existing_vehicle_id: string | null;
  type_approval: WtsTypeApproval | null;
}

export interface WtsLookupFilters {
  query: string;
  type?: 'plate' | 'vin' | 'type_approval';
  refresh?: boolean;
}

export interface WtsInspection {
  due_date: string | null;
  days_left: number | null;
  status: WtsInspectionStatus;
  country_code: WtsCountry;
  rule_code: string;
  rule_label_key: string;
  first_years: number | null;
  then_years: number[];
}

export interface WtsServiceEntryPart {
  description: string;
  sku?: string | null;
  quantity?: number | null;
}

export interface WtsServiceEntryLot {
  description: string;
  batch_lot: string;
}

export interface WtsServiceDeadline {
  label: string;
  due_date?: string | null;
  due_mileage_km?: number | null;
}

export interface WtsServiceEntry {
  id: string;
  vehicle_id: string;
  entry_date: string;
  mileage_km: number | null;
  entry_type: WtsServiceEntryType;
  work_order_id: string | null;
  parts: WtsServiceEntryPart[];
  batch_lots: WtsServiceEntryLot[];
  technician_notes: string | null;
  next_deadlines: WtsServiceDeadline[];
  created_at: string | null;
}

export interface WtsServiceEntryPayload {
  entry_date?: string | null;
  mileage_km?: number | null;
  entry_type?: WtsServiceEntryType;
  work_order_id?: string | null;
  parts?: WtsServiceEntryPart[];
  batch_lots?: WtsServiceEntryLot[];
  technician_notes?: string | null;
  next_deadlines?: WtsServiceDeadline[];
}

export interface WtsVehicleOverview {
  vehicle: WtsVehicle;
  inspection: WtsInspection;
  active_deposits: WtsDeposit[];
  open_work_orders: WtsWorkOrder[];
  service_history: WtsServiceEntry[];
}

export interface WtsVehicleFilters {
  search?: string;
  customer_id?: string;
  per_page?: number;
  page?: number;
}

export interface WtsRegulatoryPreview {
  country_code: WtsCountry;
  rule_code: string;
  rule_label_key: string;
  next_inspection_due_date: string | null;
  type_approval: WtsTypeApproval | null;
}

export interface WtsRegulatoryQuery {
  country_code: WtsCountry;
  vehicle_class: WtsVehicleClass;
  first_registration_date?: string;
  type_approval?: string;
}

// --- Tire hotel ---

export interface WtsTreadWarning {
  code: string;
  severity: WtsAlertSeverity;
  position_code: WtsWheelCode;
  depth_mm: number;
  threshold_mm: number;
  message: string;
}

export interface WtsDeposit {
  id: string;
  deposit_code: string;
  vehicle_id: string;
  license_plate?: string | null;
  customer_id: string | null;
  customer_name?: string;
  season_type: WtsSeason;
  tire_brand: string | null;
  tire_model: string | null;
  tire_size: string;
  dot_code: string | null;
  tread_depth_fl_mm: number | null;
  tread_depth_fr_mm: number | null;
  tread_depth_rl_mm: number | null;
  tread_depth_rr_mm: number | null;
  with_rims: boolean;
  rim_type: WtsRimType;
  rim_condition_notes: string | null;
  warehouse_location_bin_id: string | null;
  bin_barcode: string | null;
  storage_fee_tariff_id: string | null;
  status: WtsDepositStatus;
  allowed_transitions: WtsDepositStatus[];
  checked_in_at: string;
  picking_requested_at: string | null;
  picking_due_at: string | null;
  picking_work_order_id: string | null;
  prepared_at: string | null;
  checked_out_at: string | null;
  warnings: WtsTreadWarning[];
  notes: string | null;
}

export interface WtsDepositFilters {
  search?: string;
  status?: WtsDepositStatus | '';
  season_type?: WtsSeason | '';
  vehicle_id?: string;
  customer_id?: string;
  /** Only the sets that are in the warehouse or on their way (not checked out or disposed of). */
  active?: boolean;
  per_page?: number;
  page?: number;
}

export interface WtsCheckInPayload {
  vehicle_id: string;
  customer_id?: string | null;
  season_type: WtsSeason;
  tire_size: string;
  tire_brand?: string | null;
  tire_model?: string | null;
  dot_code?: string | null;
  tread_depth_fl_mm?: number | null;
  tread_depth_fr_mm?: number | null;
  tread_depth_rl_mm?: number | null;
  tread_depth_rr_mm?: number | null;
  with_rims?: boolean;
  rim_type?: WtsRimType;
  rim_condition_notes?: string | null;
  storage_fee_tariff_id?: string | null;
  warehouse_location_bin_id?: string | null;
  notes?: string | null;
}

export interface WtsLabel {
  position: string;
  position_code: WtsWheelCode;
  zpl: string;
}

export interface WtsCheckInResult {
  deposit: WtsDeposit;
  warnings: WtsTreadWarning[];
  labels: WtsLabel[];
  receipt_html: string;
}

export interface WtsPickingWorkOrder {
  id: string;
  order_number: string;
  status: WtsWorkOrderStatus;
  bay_id: string | null;
  bay_code: string | null;
}

export interface WtsPickingRow {
  deposit_id: string;
  deposit_code: string;
  status: WtsDepositStatus;
  season_type: WtsSeason;
  tire_size: string;
  bin: string | null;
  license_plate: string;
  customer_name: string;
  picking_requested_at: string | null;
  prepared_at: string | null;
  appointment_at: string | null;
  minutes_until_appointment: number | null;
  work_order: WtsPickingWorkOrder | null;
}

export interface WtsMapDepositRow {
  id: string;
  deposit_code: string;
  license_plate: string;
  customer_id: string | null;
  customer_name: string;
  season_type: WtsSeason;
  tire_size: string;
  status: WtsDepositStatus;
  checked_in_at: string;
  matches: boolean;
}

export interface WtsMapBin {
  id: string;
  code: string;
  barcode: string | null;
  zone_code: string | null;
  aisle_code: string | null;
  rack_code: string | null;
  shelf_code: string | null;
  capacity_sets: number;
  is_locked: boolean;
  x: number | null;
  y: number | null;
  occupied: number;
  free: number;
  matches: boolean;
  deposits: WtsMapDepositRow[];
}

export interface WtsMapRack {
  code: string;
  bins: WtsMapBin[];
}

export interface WtsMapAisle {
  code: string;
  racks: WtsMapRack[];
}

export interface WtsMapZone {
  code: string;
  aisles: WtsMapAisle[];
}

export interface WtsMapTotals {
  bins: number;
  capacity_sets: number;
  occupied_sets: number;
  free_sets: number;
  utilisation_pct: number;
  unassigned_sets: number;
}

export interface WtsWarehouseMap {
  zones: WtsMapZone[];
  totals: WtsMapTotals;
  unassigned_deposits: WtsMapDepositRow[];
  matched_deposit_ids: string[];
}

export interface WtsWarehouseMapFilters {
  q?: string;
  customer_id?: string;
  season_type?: WtsSeason | '';
}

// --- Bays, planner and booking ---

export interface WtsBay {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  bay_type: WtsBayType;
  capacity: number;
  color: string | null;
  sort_order: number;
}

export interface WtsBayPayload {
  code?: string;
  name?: string;
  bay_type?: WtsBayType;
  capacity?: number;
  color?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface WtsTireReadiness {
  has_deposit: boolean;
  deposit_id: string | null;
  deposit_code: string | null;
  season_type: WtsSeason | null;
  status: WtsDepositStatus | null;
  ready: boolean;
  picking_requested: boolean;
  picking_triggered: boolean;
  bin: string | null;
  picking_due_at: string | null;
}

export interface WtsPlannerBooking {
  id: string;
  order_number: string;
  status: WtsWorkOrderStatus;
  service_kind: WtsBayType;
  scheduled_start: string | null;
  scheduled_end: string | null;
  license_plate: string;
  vehicle_label: string;
  customer_name: string;
  courtesy_car_vehicle_id: string | null;
  tire_readiness: WtsTireReadiness | null;
}

export interface WtsPlannerBay extends WtsBay {
  bookings: WtsPlannerBooking[];
}

export interface WtsPlanner {
  from: string;
  to: string;
  bays: WtsPlannerBay[];
  unscheduled: WtsPlannerBooking[];
}

export interface WtsPlannerQuery {
  from: string;
  to: string;
  bay_type?: WtsBayType | '';
}

export interface WtsSlotBay {
  id: string;
  code: string;
  name: string;
}

export interface WtsSlot {
  start: string;
  end: string;
  bays: WtsSlotBay[];
}

export interface WtsSlots {
  date: string;
  bay_type: WtsBayType;
  duration_minutes: number;
  slots: WtsSlot[];
  tire_readiness: WtsTireReadiness | null;
}

export interface WtsSlotsQuery {
  date: string;
  bay_type: WtsBayType;
  duration_minutes?: number;
  vehicle_id?: string;
  plate?: string;
}

export interface WtsBookingPayload {
  vehicle_id?: string;
  plate?: string;
  link_token?: string;
  bay_type: WtsBayType;
  start: string;
  duration_minutes?: number;
  bay_id?: string;
  notes?: string | null;
  courtesy_car_vehicle_id?: string | null;
}

// --- Work orders ---

export interface WtsDamageMark {
  zone: string;
  x: number;
  y: number;
  type: string;
  photo_urls: string[];
}

export interface WtsTimeLog {
  technician_user_id: string | null;
  started_at: string;
  ended_at: string | null;
}

export interface WtsLaborLine {
  id?: string;
  labor_guide_code: string | null;
  description: string;
  hours: number;
  hourly_rate: number;
  vat_rate: number;
  technician_user_id: string | null;
}

export interface WtsPartLine {
  id?: string;
  product_id: string | null;
  sku: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  is_tire: boolean;
  is_new_tire: boolean;
  tire_weight_kg: number | null;
  tire_category: WtsTireCategory | null;
  batch_lot: string | null;
  stock_reserved?: boolean;
  stock_issued?: boolean;
}

export interface WtsWorkOrder {
  id: string;
  order_number: string;
  vehicle_id: string;
  license_plate?: string | null;
  customer_id: string | null;
  customer_name?: string;
  bay_id: string | null;
  service_kind: WtsBayType;
  scheduled_start: string | null;
  scheduled_end: string | null;
  intake_mileage_km: number | null;
  fuel_level_percentage: number | null;
  walkaround_damage: WtsDamageMark[];
  courtesy_car_vehicle_id: string | null;
  technician_time_logs: WtsTimeLog[];
  linked_tire_deposit_id: string | null;
  status: WtsWorkOrderStatus;
  allowed_transitions: WtsWorkOrderStatus[];
  country_code: WtsCountry | null;
  currency: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  invoiced_at: string | null;
  notes: string | null;
  labor_lines?: WtsLaborLine[];
  part_lines?: WtsPartLine[];
}

export interface WtsWorkOrderPayload {
  vehicle_id?: string;
  customer_id?: string | null;
  bay_id?: string | null;
  service_kind?: WtsBayType;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  intake_mileage_km?: number | null;
  fuel_level_percentage?: number | null;
  walkaround_damage?: WtsDamageMark[];
  courtesy_car_vehicle_id?: string | null;
  technician_time_logs?: WtsTimeLog[];
  linked_tire_deposit_id?: string | null;
  notes?: string | null;
  labor_lines?: WtsLaborLine[];
  part_lines?: WtsPartLine[];
}

export interface WtsWorkOrderFilters {
  search?: string;
  status?: WtsWorkOrderStatus | '';
  vehicle_id?: string;
  customer_id?: string;
  bay_id?: string;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface WtsOrderWarning {
  code: string;
  severity?: WtsAlertSeverity;
  message?: string;
}

export interface WtsWorkOrderOutcome {
  order: WtsWorkOrder;
  tire_readiness?: WtsTireReadiness;
  warnings: WtsOrderWarning[];
}

export interface WtsInvoiceLine {
  kind: 'labor' | 'part' | 'regulatory';
  code: string | null;
  description: string;
  quantity: string;
  unit_price: string;
  vat_rate: string;
  net: string;
  vat: string;
  gross: string;
}

export interface WtsInvoiceResult {
  preview: boolean;
  already_invoiced: boolean;
  order: WtsWorkOrder;
  invoice: { id: string; number: string } | null;
  currency: string;
  jurisdiction: WtsCountry;
  lines: WtsInvoiceLine[];
  totals: { net: string; vat: string; gross: string };
}

// --- Campaigns ---

export interface WtsCampaignSettings {
  enabled: boolean;
  inspection_windows: number[];
  season_windows: number[];
  season_switch: { summer_from: string; winter_from: string };
  channels: WtsCampaignChannel[];
  template_codes: { inspection?: string | null; season?: string | null };
  booking_base_url: string | null;
}

export interface WtsCampaignRun {
  id: string;
  run_date: string;
  trigger: string;
  dry_run: boolean;
  candidates_count: number;
  dispatched_count: number;
  skipped_count: number;
  failed_count: number;
  started_at: string;
  finished_at: string | null;
}

export interface WtsCampaignCandidate {
  kind: WtsCampaignKind;
  window_days: number;
  period: string;
  vehicle_id: string;
  license_plate: string;
  customer_id: string | null;
  deposit_id: string | null;
  status: string;
}

export interface WtsCampaignRunResult {
  run: WtsCampaignRun | null;
  candidates: WtsCampaignCandidate[];
  counts: { candidates: number; dispatched: number; skipped: number; failed: number };
}

export interface WtsCampaignDispatch {
  id: string;
  campaign_run_id: string;
  vehicle_id: string;
  deposit_id: string | null;
  customer_id: string | null;
  kind: WtsCampaignKind;
  window_days: number;
  period: string;
  channel: WtsCampaignChannel | null;
  status: WtsDispatchStatus;
  sent_at: string | null;
  booking_link: string | null;
  error: string | null;
}

// --- Tariffs ---

export interface WtsStorageTariff {
  id: string;
  code: string;
  is_global: boolean;
  season: WtsSeason;
  fee_amount: number;
  currency: string;
  per_months: number;
  vat_rate_key: string;
  is_active: boolean;
}

export interface WtsStorageTariffPayload {
  code?: string;
  season?: WtsSeason;
  fee_amount?: number;
  currency?: string;
  per_months?: number;
  vat_rate_key?: string;
  is_active?: boolean;
}

export interface WtsPfuBracket {
  id: string;
  code: string;
  is_global: boolean;
  min_weight_kg: number;
  max_weight_kg: number;
  contribution_amount: number;
  currency: string;
  valid_from: string;
  valid_to: string | null;
  vat_regime: WtsVatRegime;
  is_indicative: boolean;
  reference_note: string | null;
}

export interface WtsChDisposalTariff {
  id: string;
  code: string;
  is_global: boolean;
  tire_category: WtsTireCategory;
  amount_per_unit: number;
  currency: string;
  valid_from: string;
  valid_to: string | null;
  vat_regime: WtsVatRegime;
  is_indicative: boolean;
  reference_note: string | null;
}

export interface WtsBookingResult {
  order: WtsWorkOrder;
  tire_readiness: WtsTireReadiness;
  warnings: WtsOrderWarning[];
}

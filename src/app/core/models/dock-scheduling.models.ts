import { AdrLoadAssessment, AdrLoadItem } from './adr-load.model';
/**
 * Dock scheduling and yard management (Mod 237): contract of the `/api/v1/dock-scheduling` endpoints and of the public carrier portal and
 * gatehouse kiosk (`/api/v1/public/dock-booking`, `/dock-kiosk`, `/dock-scheduling`). Dates are ISO-8601 strings; labels never come from the
 * API: the screens build dictionary keys from the enumeration values (`DOCK_SCHEDULING.UI.STATUS.<status>`).
 */

// --- Enumerations (string values of the API) ---

export const DOCK_TYPES = ['hydraulic_ramp', 'van_bay', 'cold_storage', 'side_forklift'] as const;
export type DockType = (typeof DOCK_TYPES)[number];

export const DOCK_EQUIPMENT = ['forklift', 'pallet_jack', 'dock_leveler', 'cold_seal'] as const;
export type DockEquipment = (typeof DOCK_EQUIPMENT)[number];

export const DOCK_DIRECTIONS = ['inbound', 'outbound'] as const;
export type DockDirection = (typeof DOCK_DIRECTIONS)[number];

export const DOCK_APPOINTMENT_STATUSES = [
  'pending_carrier',
  'confirmed',
  'checked_in',
  'in_yard_queue',
  'called_to_dock',
  'loading_unloading',
  'completed',
  'no_show',
  'cancelled',
] as const;
export type DockAppointmentStatus = (typeof DOCK_APPOINTMENT_STATUSES)[number];

export const DOCK_REFERENCE_TYPES = ['purchase_order', 'shipment', 'ddt', 'manual'] as const;
export type DockReferenceType = (typeof DOCK_REFERENCE_TYPES)[number];

export const DOCK_DRIVER_LANGUAGES = ['it', 'de', 'fr', 'en', 'pl', 'ro'] as const;
export type DockDriverLanguage = (typeof DOCK_DRIVER_LANGUAGES)[number];

export const DOCK_LIABILITIES = [
  'within_grace_period',
  'carrier_late_arrival_excluded',
  'facility_delay_demurrage_risk',
  'force_majeure',
] as const;
export type DockLiability = (typeof DOCK_LIABILITIES)[number];

export const DOCK_MILESTONES = [
  'ARRIVED_AT_GATE',
  'CALLED_TO_DOCK',
  'OPERATIONS_STARTED',
  'OPERATIONS_COMPLETED',
  'EXITED_GATE',
] as const;
export type DockMilestone = (typeof DOCK_MILESTONES)[number];

export const DOCK_SEVERITIES = ['ok', 'warning', 'critical'] as const;
export type DockSeverity = (typeof DOCK_SEVERITIES)[number];

export const DOCK_CALL_CHANNELS = ['sms', 'whatsapp', 'display'] as const;
export type DockCallChannel = (typeof DOCK_CALL_CHANNELS)[number];

// --- Envelope ---

export interface DockPageMeta {
  page: number;
  per_page: number;
  total: number;
}

export interface DockEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: DockPageMeta;
}

// --- Lookups ---

export interface DockWarehouseRef {
  id: string;
  name: string;
}

export interface DockLookups {
  dock_types: DockType[];
  equipment: DockEquipment[];
  directions: DockDirection[];
  statuses: DockAppointmentStatus[];
  reference_types: DockReferenceType[];
  languages: DockDriverLanguage[];
  liabilities: DockLiability[];
  milestones: DockMilestone[];
  warehouses: DockWarehouseRef[];
  grace_period_minutes: number;
  thresholds: { warning: number; critical: number };
}

// --- Docks ---

export interface DockBreak {
  start: string;
  end: string;
}

export interface DockDayHours {
  open: string;
  close: string;
  breaks: DockBreak[];
}

/** Key `"1"` (Monday) to `"7"` (Sunday); `null` marks a closed day. */
export type DockWeeklyHours = Record<string, DockDayHours | null>;

export interface DockOperatingHours {
  weekly: DockWeeklyHours;
  buffer_minutes: number;
}

export interface DockSlotRules {
  base_minutes: number;
  minutes_per_pallet: number;
  minutes_per_parcel: number;
  min_slot_minutes: number;
  max_slot_minutes: number;
  grid_minutes: number;
}

export interface LoadingDock {
  id: string;
  warehouse_id: string;
  warehouse_name: string | null;
  code: string;
  name: string;
  dock_type: DockType;
  hourly_capacity_pallets: number | null;
  max_vehicle_length_m: number | null;
  required_equipment: DockEquipment[];
  operating_hours: DockOperatingHours;
  slot_calculation_rules: DockSlotRules;
  is_active: boolean;
}

export interface LoadingDockPayload {
  warehouse_id: string;
  code: string;
  name: string;
  dock_type: DockType;
  hourly_capacity_pallets: number | null;
  max_vehicle_length_m: number | null;
  required_equipment: DockEquipment[];
  operating_hours: DockOperatingHours;
  slot_calculation_rules: DockSlotRules;
  is_active: boolean;
}

export interface LoadingDockFilters {
  warehouse_id?: string;
  is_active?: boolean;
}

export interface DockSlotEstimate {
  duration_minutes: number;
  base_minutes: number;
  pallet_minutes: number;
  parcel_minutes: number;
  rounded_to_grid: boolean;
  grid_minutes: number;
}

export interface DockSlotEstimateQuery {
  loading_dock_id?: string;
  pallet_count: number;
  parcel_count?: number;
}

// --- Availability ---

export interface DockAvailabilityDockRef {
  id: string;
  code: string;
  name: string;
  dock_type: DockType;
}

export interface DockWindow {
  start: string;
  end: string;
}

export interface DockBookingBlock {
  id: string;
  start: string;
  end: string;
  status: DockAppointmentStatus;
}

export interface DockAvailabilityDock {
  dock: DockAvailabilityDockRef;
  open_windows: DockWindow[];
  slots: DockWindow[];
  bookings: DockBookingBlock[];
}

export interface DockAvailability {
  date: string;
  duration_minutes: number;
  docks: DockAvailabilityDock[];
}

export interface DockAvailabilityQuery {
  date: string;
  loading_dock_id?: string;
  warehouse_id?: string;
  pallet_count?: number;
  parcel_count?: number;
  requires_cold_chain?: 0 | 1;
  equipment?: DockEquipment[];
  exclude_appointment_id?: string;
}

// --- Appointments ---

export interface DockYardState {
  assigned_waiting_bay: string | null;
  assigned_dock_id: string | null;
  gate_check_in_at: string | null;
  called_to_dock_at: string | null;
  dock_arrived_at: string | null;
  gate_exit_at: string | null;
}

export interface DockAppointment {
  id: string;
  booking_reference: string;
  loading_dock_id: string | null;
  dock: { id: string; code: string; name: string } | null;
  warehouse_id: string;
  direction: DockDirection;
  appointment_date: string | null;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  calculated_duration_minutes: number;
  reference_type: DockReferenceType;
  reference_id: string | null;
  reference_number: string | null;
  pallet_count: number;
  parcel_count: number;
  cargo_notes: string | null;
  requires_cold_chain: boolean;
  special_equipment_needed: DockEquipment[];
  carrier_company_name: string | null;
  tractor_plate: string | null;
  trailer_plate: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_email: string | null;
  driver_language: DockDriverLanguage | null;
  status: DockAppointmentStatus;
  token_expires_at: string | null;
  qr_access_code: string | null;
  yard: DockYardState | null;
  adr?: AdrLoadAssessment;
  adr_items?: AdrLoadItem[];
  booking_link?: DockBookingLink | null;
}

export interface DockBookingLink {
  token: string;
  path: string;
  expires_at: string | null;
}

export interface DockAppointmentFilters {
  date_from?: string;
  date_to?: string;
  status?: DockAppointmentStatus;
  loading_dock_id?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface DockAppointmentPayload {
  loading_dock_id?: string | null;
  direction?: DockDirection;
  scheduled_start_at?: string | null;
  reference_type: DockReferenceType;
  reference_id?: string | null;
  reference_number?: string | null;
  pallet_count: number;
  parcel_count?: number;
  cargo_notes?: string | null;
  requires_cold_chain?: boolean;
  special_equipment_needed?: DockEquipment[];
  carrier_company_name?: string | null;
  tractor_plate?: string | null;
  trailer_plate?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  driver_email?: string | null;
  driver_language?: DockDriverLanguage | null;
  warehouse_id?: string | null;
  send_link?: boolean;
}

/** Tenant settings of the module: free time, arrival tolerance and lifetime of the carrier booking link. */
export interface DockSettings {
  grace_period_minutes: number;
  late_arrival_tolerance_minutes: number;
  booking_link_ttl_hours: number;
}

/** Appointment booked from a purchase order: the pending slot and the carrier link (reference and direction come from the order). */
export type DockPurchaseOrderBookingPayload = Omit<
  DockAppointmentPayload,
  'reference_type' | 'reference_id' | 'direction'
>;

export interface DockReschedulePayload {
  loading_dock_id?: string | null;
  scheduled_start_at: string;
}

// --- Yard ---

export interface DockYardCard {
  appointment_id: string;
  booking_reference: string;
  tractor_plate: string | null;
  trailer_plate: string | null;
  carrier_company_name: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  status: DockAppointmentStatus;
  waiting_bay: string | null;
  dock: { id: string; code: string; name: string } | null;
  pallet_count: number;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  gate_check_in_at: string | null;
  called_to_dock_at: string | null;
  operations_started_at: string | null;
  elapsed_minutes: number;
  remaining_grace_minutes: number;
  severity: DockSeverity;
  is_carrier_out_of_window: boolean;
  carrier_delay_minutes: number;
  liability_classification: DockLiability;
}

export interface DockYardKpis {
  waiting_count: number;
  at_dock_count: number;
  expected_today: number;
  late_arrivals: number;
  over_grace_count: number;
}

export interface DockYardBoard {
  grace_period_minutes: number;
  thresholds: { warning: number; critical: number };
  server_time: string;
  kpis: DockYardKpis;
  waiting: DockYardCard[];
  at_dock: DockYardCard[];
  expected: DockYardCard[];
  late: DockYardCard[];
}

export interface DockCallToDockPayload {
  dock_id?: string | null;
  channels?: DockCallChannel[];
}

export interface DockDisplayCall {
  appointment_id: string;
  tractor_plate: string | null;
  trailer_plate: string | null;
  dock_code: string | null;
  dock_name: string | null;
  called_at: string | null;
  status: DockAppointmentStatus;
}

export interface DockYardDisplay {
  updated_at: string;
  calls: DockDisplayCall[];
}

// --- Dwell compliance ---

export type DockMilestoneTimes = Partial<Record<DockMilestone, string | null>>;

export interface DockDwellRecord {
  appointment_id: string;
  booking_reference: string;
  carrier_company_name: string | null;
  tractor_plate: string | null;
  scheduled_window_start: string | null;
  scheduled_window_end: string | null;
  actual_arrival_at: string | null;
  carrier_delay_minutes: number;
  is_carrier_out_of_window: boolean;
  total_yard_dwell_minutes: number;
  waiting_before_dock_minutes: number;
  active_operation_minutes: number;
  grace_period_minutes: number;
  excess_dwell_minutes: number;
  liability_classification: DockLiability;
  milestones: DockMilestoneTimes;
  chain_valid: boolean;
}

export interface DockDwellFilters {
  date_from?: string;
  date_to?: string;
  carrier?: string;
  liability?: DockLiability;
  page?: number;
  per_page?: number;
}

export interface DockDwellKpis {
  total_records: number;
  on_time_carrier_rate: number;
  average_dwell_minutes: number;
  breaches_over_grace: number;
  demurrage_claims_rejected_late_arrival: number;
  facility_delay_count: number;
}

export interface DockCertificateMilestone {
  milestone: DockMilestone;
  occurred_at: string | null;
  hash: string | null;
}

export interface DockCertificate {
  certificate_number: string;
  issued_at: string;
  legal_basis: string;
  grace_period_minutes: number;
  liability_classification: DockLiability;
  appointment: {
    booking_reference: string;
    reference_type: DockReferenceType;
    reference_number: string | null;
    pallet_count: number;
  };
  carrier: {
    company: string | null;
    tractor_plate: string | null;
    trailer_plate: string | null;
    driver_name: string | null;
  };
  milestones: DockCertificateMilestone[];
  metrics: Partial<DockDwellRecord>;
  chain_valid: boolean;
  integrity_hash: string;
}

// --- Public carrier portal and kiosk ---

export type DockPublicScope = 'portal' | 'kiosk';

export interface DockPublicDictionary {
  locale: string;
  scope: DockPublicScope;
  version: string | null;
  texts: Record<string, string>;
}

export interface DockPortalAppointment {
  booking_reference: string;
  status: DockAppointmentStatus;
  reference_type: DockReferenceType;
  reference_number: string | null;
  pallet_count: number;
  parcel_count: number;
  requires_cold_chain: boolean;
  calculated_duration_minutes: number;
  carrier_company_name: string | null;
  tractor_plate: string | null;
  trailer_plate: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_email: string | null;
  driver_language: DockDriverLanguage | null;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  loading_dock_id: string | null;
}

export interface DockPortalSlot {
  dock_id: string;
  dock_code: string;
  start: string;
  end: string;
}

export interface DockPortalBooking {
  appointment: DockPortalAppointment;
  warehouse: { name: string; address: string | null };
  date: string;
  slots: DockPortalSlot[];
  expires_at: string | null;
  confirmed: boolean;
  languages: DockDriverLanguage[];
}

export interface DockPortalConfirmPayload {
  slot_start: string;
  dock_id?: string | null;
  tractor_plate: string;
  trailer_plate?: string | null;
  driver_name: string;
  driver_phone: string;
  driver_email?: string | null;
  driver_language: DockDriverLanguage;
  carrier_company_name?: string | null;
}

export interface DockAccessPass {
  booking_reference: string;
  qr_access_code: string;
  qr_svg: string | null;
  qr_data_uri: string | null;
  warehouse: { name: string; address: string | null };
  dock: { code: string; name: string } | null;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  tractor_plate: string | null;
  trailer_plate: string | null;
  driver_name: string | null;
  carrier_company_name: string | null;
  status: DockAppointmentStatus;
  instructions: string[];
}

export interface DockKioskCredential {
  qr_code?: string;
  reference?: string;
  plate?: string;
}

export interface DockKioskAppointment {
  booking_reference: string;
  tractor_plate: string | null;
  trailer_plate: string | null;
  carrier_company_name: string | null;
  driver_name: string | null;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  dock: { code: string; name: string } | null;
  status: DockAppointmentStatus;
  can_check_in: boolean;
  already_checked_in: boolean;
  is_early: boolean;
  is_late: boolean;
  delay_minutes: number;
  driver_language: DockDriverLanguage | null;
}

export interface DockKioskPpe {
  hi_vis_vest: boolean;
  safety_shoes: boolean;
  helmet: boolean;
}

export interface DockKioskCheckInPayload extends DockKioskCredential {
  locale: DockDriverLanguage;
  safety_rules_version: string;
  signature_data: string;
  ppe: DockKioskPpe;
  kiosk_id?: string;
}

export interface DockKioskCheckInResult {
  booking_reference: string;
  tractor_plate: string | null;
  waiting_bay: string | null;
  gate_check_in_at: string | null;
  status: DockAppointmentStatus;
}

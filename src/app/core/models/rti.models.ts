/** Returnable transport items (Mod 234): container types, serialized units, custody ledger, demurrage, sanitation and billing. */

// --- Enumerations (values of the API) ---

export const RTI_CATEGORIES = [
  'ibc_tank',
  'cable_reel',
  'glass_rack',
  'klt_box',
  'gitterbox',
  'isothermal_box',
  'pallet_pool',
  'epal_eur1',
  'epal_eur2',
  'epal_eur3',
  'epal_eur6',
  'stillage',
  'speed_box',
  'other',
] as const;
export type RtiCategory = (typeof RTI_CATEGORIES)[number];

export const RTI_TRACKING_MODES = ['serialized', 'pool_quantitative'] as const;
export type RtiTrackingMode = (typeof RTI_TRACKING_MODES)[number];

export const RTI_BILLING_CYCLES = ['monthly', 'on_return'] as const;
export type RtiBillingCycle = (typeof RTI_BILLING_CYCLES)[number];

export const RTI_UNIT_STATUSES = [
  'available_clean',
  'in_use_in_house',
  'at_customer',
  'at_supplier',
  'returned_pending_sanitation',
  'in_sanitation',
  'quarantined_incompatible',
  'inspection_expired',
  'maintenance',
  'lost_billed',
  'scrapped',
] as const;
export type RtiUnitStatus = (typeof RTI_UNIT_STATUSES)[number];

/** States an operator may set by hand on a unit that is in the house. */
export const RTI_MANUAL_STATUSES: readonly RtiUnitStatus[] = [
  'available_clean',
  'in_use_in_house',
  'maintenance',
  'scrapped',
];

export const RTI_COUNTERPARTY_TYPES = ['customer', 'supplier', 'carrier'] as const;
export type RtiCounterpartyType = (typeof RTI_COUNTERPARTY_TYPES)[number];

export const RTI_HOLDER_TYPES = ['warehouse', 'customer', 'supplier', 'carrier'] as const;
export type RtiHolderType = (typeof RTI_HOLDER_TYPES)[number];

export const RTI_MOVEMENT_TYPES = [
  'outbound_to_customer',
  'return_from_customer',
  'outbound_to_supplier',
  'return_from_supplier',
  'internal_transfer',
  'pool_adjustment',
  'declared_lost_buyout',
] as const;
export type RtiMovementType = (typeof RTI_MOVEMENT_TYPES)[number];

export const RTI_CYCLE_TYPES = [
  'standard_wash',
  'high_temp_sanitization',
  'chemical_neutralization',
  'allergen_decontamination',
  'adr_periodic_inspection_2_5y',
  'adr_periodic_inspection_5y',
] as const;
export type RtiCycleType = (typeof RTI_CYCLE_TYPES)[number];

export const RTI_CYCLE_STATUSES = [
  'scheduled',
  'in_progress',
  'passed',
  'failed_quarantined',
] as const;
export type RtiCycleStatus = (typeof RTI_CYCLE_STATUSES)[number];

export const RTI_BILLING_TYPES = ['monthly_demurrage_rental', 'lost_asset_buyout'] as const;
export type RtiBillingType = (typeof RTI_BILLING_TYPES)[number];

export const RTI_BILLING_STATUSES = ['draft', 'approved', 'invoiced', 'cancelled'] as const;
export type RtiBillingStatus = (typeof RTI_BILLING_STATUSES)[number];

export const RTI_PICKUP_STATUSES = [
  'pending',
  'scheduled_on_route',
  'completed',
  'cancelled',
] as const;
export type RtiPickupStatus = (typeof RTI_PICKUP_STATUSES)[number];

export const RTI_AGING_BUCKETS = [
  'within_free',
  'overdue_1_30',
  'overdue_31_60',
  'overdue_61_90',
  'overdue_over_90',
] as const;
export type RtiAgingBucket = (typeof RTI_AGING_BUCKETS)[number];

export const RTI_CURRENCIES = ['EUR', 'CHF'] as const;

// --- Envelope ---

export interface RtiPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface RtiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: RtiPageMeta;
}

// --- Catalog ---

export interface RtiContainerType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  pool_provider: string | null;
  tare_weight_kg: number | null;
  capacity_liters: number | null;
  dimensions_cm: string | null;
  replacement_value: number;
  deposit_amount: number;
  currency: string;
  default_free_days: number;
  default_daily_demurrage_rate: number;
  requires_sanitation_on_return: boolean;
  max_uses_before_sanitation: number;
  requires_periodic_inspection: boolean;
  inspection_interval_months: number | null;
  is_active: boolean;
  category: RtiCategory;
  tracking_mode: RtiTrackingMode;
  billing_cycle: RtiBillingCycle;
  units_count: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export type RtiContainerTypePayload = Partial<
  Omit<RtiContainerType, 'id' | 'units_count' | 'created_at' | 'updated_at'>
>;

export interface RtiContainerTypeFilters {
  search?: string;
  category?: string;
  tracking_mode?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface RtiRule {
  id: string;
  rti_container_type_id: string | null;
  counterparty_id: string | null;
  free_days: number;
  daily_demurrage_rate: number;
  grace_period_days: number;
  buyout_threshold_days: number | null;
  replacement_unit_price: number | null;
  currency: string;
  is_active: boolean;
  counterparty_type: RtiCounterpartyType;
  valid_from: string | null;
  valid_to: string | null;
  container_type_code: string | null;
  container_type_name: string | null;
}

export type RtiRulePayload = Partial<
  Omit<RtiRule, 'id' | 'container_type_code' | 'container_type_name'>
>;

export interface RtiRuleFilters {
  rti_container_type_id?: string;
  counterparty_type?: string;
  counterparty_id?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface RtiResolvedTerms {
  container_type_id: string;
  free_days: number;
  grace_period_days: number;
  exempt_days: number;
  daily_demurrage_rate: number;
  buyout_threshold_days: number | null;
  replacement_unit_price: number;
  currency: string;
  source: string;
}

export interface RtiResolveFilters {
  rti_container_type_id: string;
  counterparty_type: RtiCounterpartyType;
  counterparty_id?: string | null;
  on?: string;
}

// --- Units ---

export interface RtiUnit {
  id: string;
  rti_container_type_id: string;
  serial_number: string;
  qr_code: string | null;
  rfid_epc: string | null;
  current_holder_id: string | null;
  current_warehouse_id: string | null;
  last_contained_product_id: string | null;
  last_contained_hazard_class: string | null;
  allergen_flags: string[] | null;
  total_cycles_count: number;
  cycles_since_last_sanitation: number;
  notes: string | null;
  status: RtiUnitStatus;
  current_holder_type: RtiHolderType;
  next_inspection_due_at: string | null;
  last_sanitized_at: string | null;
  next_sanitation_due_at: string | null;
  last_inspection_at: string | null;
  last_movement_at: string | null;
  created_at: string | null;
  type: RtiContainerType | null;
  inspection_expired: boolean;
}

export interface RtiUnitFilters {
  search?: string;
  status?: string;
  rti_container_type_id?: string;
  holder_type?: string;
  holder_id?: string;
  warehouse_id?: string;
  inspection_expired?: boolean;
  inspection_due_before?: string;
  sanitation_due?: boolean;
  due_within_days?: number;
  page?: number;
  per_page?: number;
}

export interface RtiUnitPayload {
  rti_container_type_id?: string;
  serial_number?: string;
  qr_code?: string | null;
  rfid_epc?: string | null;
  warehouse_id?: string | null;
  current_warehouse_id?: string | null;
  status?: RtiUnitStatus;
  last_inspection_at?: string | null;
  next_inspection_due_at?: string | null;
  next_sanitation_due_at?: string | null;
  notes?: string | null;
}

export interface RtiGeneratePayload {
  rti_container_type_id: string;
  prefix?: string | null;
  start?: number | null;
  count: number;
  padding?: number | null;
  warehouse_id?: string | null;
  last_inspection_at?: string | null;
  next_inspection_due_at?: string | null;
  notes?: string | null;
}

export interface RtiGenerateResult {
  count: number;
  units: RtiUnit[];
}

export interface RtiScanResult {
  unit: RtiUnit;
  can_dispatch: boolean;
  block: string | null;
}

export interface RtiTimelineEvent {
  kind: 'movement' | 'cycle';
  at: string | null;
  id: string;
  type: string;
  number?: string;
  status?: string;
  counterparty_type?: string | null;
  counterparty_id?: string | null;
  contained_product_id?: string | null;
  hazard_class?: string | null;
  allergen_flags?: string[];
  certificate_number?: string | null;
  performed_by?: string | null;
  previous_hazard_or_allergen?: string | null;
  next_inspection_valid_until?: string | null;
  notes: string | null;
}

export interface RtiUnitDemurrage {
  movement_number?: string;
  since?: string;
  days_held?: number;
  free_days?: number;
  grace_days?: number;
  free_until?: string | null;
  days_remaining?: number;
  overdue_days?: number;
  accrued?: number;
  daily_rate?: number;
  currency?: string;
  unbilled_allocations?: number;
}

export interface RtiTimeline {
  unit: RtiUnit;
  events: RtiTimelineEvent[];
  demurrage: RtiUnitDemurrage | null;
}

// --- Movements ---

export interface RtiMovement {
  id: string;
  movement_number: string;
  rti_container_type_id: string;
  rti_serialized_unit_id: string | null;
  quantity: number;
  counterparty_id: string | null;
  counterparty_name: string | null;
  warehouse_id: string | null;
  linked_document_type: string | null;
  linked_document_id: string | null;
  free_days_applied: number;
  grace_days_applied: number;
  daily_demurrage_rate_applied: number;
  buyout_threshold_days_applied: number | null;
  replacement_unit_price_applied: number | null;
  currency: string;
  remaining_open_quantity: number;
  demurrage_billed_days: number;
  is_fully_closed: boolean;
  contained_product_id: string | null;
  hazard_class: string | null;
  allergen_flags: string[] | null;
  hazard_or_allergen_notes: string | null;
  performed_by_user_id: string | null;
  notes: string | null;
  movement_type: RtiMovementType;
  counterparty_type: RtiCounterpartyType | null;
  free_until_date: string | null;
  movement_date: string;
  created_at: string | null;
  container_type_code: string | null;
  container_type_name: string | null;
  serial_number: string | null;
}

export interface RtiMovementFilters {
  movement_type?: string;
  rti_container_type_id?: string;
  rti_serialized_unit_id?: string;
  counterparty_type?: string;
  counterparty_id?: string;
  open_only?: boolean;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface RtiMovementItem {
  unit?: string | null;
  container_type_id?: string | null;
  quantity?: number | null;
  notes?: string | null;
  quarantine?: boolean;
  contained_product_id?: string | null;
  hazard_class?: string | null;
  allergen_flags?: string[];
  food_contact?: boolean;
}

export interface RtiMovementHeader {
  warehouse_id?: string | null;
  movement_date?: string | null;
  linked_document_type?: string | null;
  linked_document_id?: string | null;
  notes?: string | null;
}

export interface RtiDispatchPayload extends RtiMovementHeader {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  contained_product_id?: string | null;
  hazard_class?: string | null;
  allergen_flags?: string[];
  food_contact?: boolean;
  hazard_or_allergen_notes?: string | null;
  items: RtiMovementItem[];
}

export interface RtiReturnPayload extends RtiMovementHeader {
  counterparty_type?: RtiCounterpartyType | null;
  counterparty_id?: string | null;
  items: RtiMovementItem[];
}

export interface RtiLostPayload {
  counterparty_type?: RtiCounterpartyType | null;
  counterparty_id?: string | null;
  movement_date?: string | null;
  notes?: string | null;
  items: RtiMovementItem[];
}

export interface RtiTransferPayload {
  warehouse_id: string;
  movement_date?: string | null;
  notes?: string | null;
  items: RtiMovementItem[];
}

export interface RtiAdjustPayload {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  container_type_id: string;
  delta: number;
  waive_demurrage?: boolean;
  movement_date?: string | null;
  notes: string;
}

// --- Balances and statement ---

export interface RtiBalance {
  id: string;
  counterparty_id: string;
  rti_container_type_id: string;
  quantity_in_custody: number;
  serialized_units_count: number;
  overdue_quantity: number;
  accrued_unbilled_demurrage: number;
  counterparty_type: RtiCounterpartyType;
  last_movement_at: string | null;
  last_statement_sent_at: string | null;
  counterparty_name: string | null;
  container_type_code: string | null;
  container_type_name: string | null;
  currency: string | null;
}

export interface RtiBalanceFilters {
  counterparty_type?: string;
  counterparty_id?: string;
  rti_container_type_id?: string;
  overdue_only?: boolean;
  include_empty?: boolean;
  page?: number;
  per_page?: number;
}

export interface RtiStatementLine {
  movement_id: string;
  movement_number: string;
  container_type_id: string;
  container_type_code: string;
  container_type_name: string;
  serial_number: string | null;
  quantity: number;
  since: string;
  free_days: number;
  free_until: string | null;
  days_held: number;
  days_remaining: number;
  overdue_days: number;
  is_overdue: boolean;
  daily_rate: number;
  accrued: number;
  currency: string;
}

export interface RtiStatementSummaryRow {
  container_type_id: string;
  container_type_code: string;
  container_type_name: string;
  quantity: number;
  serialized_units: number;
  overdue_quantity: number;
  accrued: number;
  currency: string;
}

export interface RtiStatement {
  counterparty: { type: RtiCounterpartyType; id: string; name: string; email: string | null };
  as_of: string;
  lines: RtiStatementLine[];
  summary: RtiStatementSummaryRow[];
  aging: Record<RtiAgingBucket, number>;
  totals: { quantity: number; overdue_quantity: number; accrued: Record<string, number> };
}

export interface RtiStatementSendResult {
  sent: boolean;
  email: string | null;
  portal_url: string;
}

// --- Sanitation ---

export interface RtiCycle {
  id: string;
  rti_serialized_unit_id: string;
  previous_product_id: string | null;
  previous_hazard_or_allergen: string | null;
  certificate_number: string | null;
  performed_by: string | null;
  notes: string | null;
  cycle_type: RtiCycleType;
  status: RtiCycleStatus;
  next_inspection_valid_until: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string | null;
  unit: RtiUnit | null;
}

export interface RtiSanitationFilters {
  status?: string;
  rti_container_type_id?: string;
  rti_serialized_unit_id?: string;
  due_within_days?: number;
  page?: number;
  per_page?: number;
}

export interface RtiOpenCyclePayload {
  rti_serialized_unit_id: string;
  cycle_type: RtiCycleType;
  start?: boolean;
  previous_hazard_or_allergen?: string | null;
  performed_by?: string | null;
  notes?: string | null;
}

export interface RtiCompleteCyclePayload {
  outcome: 'passed' | 'failed_quarantined';
  certificate_number?: string | null;
  performed_by?: string | null;
  completed_at?: string | null;
  next_inspection_valid_until?: string | null;
  notes?: string | null;
}

// --- Billing ---

export interface RtiBillingLine {
  id: string;
  billing_id: string;
  movement_id: string | null;
  allocation_id: string | null;
  rti_serialized_unit_id: string | null;
  rti_container_type_id: string;
  description: string;
  days_held: number;
  free_days_deducted: number;
  billable_days: number;
  daily_rate: number;
  quantity: number;
  line_total: number;
}

export interface RtiBilling {
  id: string;
  billing_number: string;
  counterparty_id: string;
  counterparty_name: string | null;
  tax_rate: number;
  total_amount: number;
  currency: string;
  generated_invoice_id: string | null;
  generated_invoice_number: string | null;
  approved_by_user_id: string | null;
  notes: string | null;
  billing_type: RtiBillingType;
  counterparty_type: RtiCounterpartyType;
  status: RtiBillingStatus;
  period_start: string;
  period_end: string;
  approved_at: string | null;
  created_at: string | null;
  lines_count: number | null;
  lines: RtiBillingLine[] | null;
}

export interface RtiBillingFilters {
  status?: string;
  billing_type?: string;
  counterparty_type?: string;
  counterparty_id?: string;
  page?: number;
  per_page?: number;
}

export interface RtiBillingRunPayload {
  period_start: string;
  period_end: string;
  counterparty_type?: RtiCounterpartyType | null;
  counterparty_id?: string | null;
}

export interface RtiPreviewLine {
  kind: 'open' | 'returned';
  movement_id: string;
  allocation_id: string | null;
  rti_serialized_unit_id: string | null;
  rti_container_type_id: string;
  description: string;
  days_held: number;
  free_days_deducted: number;
  billable_days: number;
  daily_rate: number;
  quantity: number;
  line_total: number;
  currency: string;
}

export interface RtiPreviewGroup {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  counterparty_name: string;
  currency: string;
  total: number;
  lines: RtiPreviewLine[];
}

export interface RtiBillingPreview {
  period_start: string;
  period_end: string;
  groups: RtiPreviewGroup[];
  total_by_currency: Record<string, number>;
}

// --- Pickup requests ---

export interface RtiPickupItem {
  container_type_id: string;
  container_type_code?: string;
  container_type_name?: string;
  quantity?: number | null;
  serials?: string[];
}

export interface RtiPickup {
  id: string;
  request_number: string;
  counterparty_id: string;
  counterparty_name?: string | null;
  preferred_time_window: string | null;
  items: RtiPickupItem[];
  notes: string | null;
  public_token: string;
  route_reference: string | null;
  requested_via: string;
  counterparty_type: RtiCounterpartyType;
  status: RtiPickupStatus;
  requested_pickup_date: string;
  scheduled_for: string | null;
  completed_at: string | null;
  created_at: string | null;
}

export interface RtiPickupFilters {
  status?: string;
  open_only?: boolean;
  counterparty_type?: string;
  counterparty_id?: string;
  page?: number;
  per_page?: number;
}

export interface RtiPickupPayload {
  counterparty_type?: RtiCounterpartyType;
  counterparty_id?: string;
  requested_pickup_date: string;
  preferred_time_window?: string | null;
  notes?: string | null;
  items: RtiPickupItem[];
}

export interface RtiSchedulePayload {
  scheduled_for: string;
  route_reference?: string | null;
}

// --- Dashboard ---

export interface RtiDashboard {
  units: {
    total: number;
    available_clean: number;
    in_use_in_house: number;
    at_customers: number;
    pending_sanitation: number;
    adr_expired: number;
    quarantined: number;
    maintenance: number;
    lost_billed: number;
    inspection_due_30_days: number;
    by_status: Record<string, number>;
  };
  custody: {
    quantity_out: number;
    pool_quantity_out: number;
    overdue_quantity: number;
    overdue_units: number;
    counterparties: number;
  };
  demurrage: {
    accrued_unbilled: Record<string, number>;
    draft_billings: number;
    approved_billings: number;
  };
  pickups: { pending: number; scheduled: number };
  top_holders: {
    counterparty_type: RtiCounterpartyType;
    counterparty_id: string;
    counterparty_name: string;
    quantity: number;
    overdue_quantity: number;
  }[];
}

// --- Public portal ---

export type RtiPortalDictionary = Record<string, string>;

// --- Deposits (cauzione, Pfand) ---

export const RTI_DEPOSIT_ENTRY_TYPES = ['charge', 'refund', 'forfeit'] as const;
export type RtiDepositEntryType = (typeof RTI_DEPOSIT_ENTRY_TYPES)[number];

export interface RtiDepositEntry {
  id: string;
  entry_number: string;
  entry_type: RtiDepositEntryType;
  entry_date: string;
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  counterparty_name: string | null;
  rti_container_type_id: string;
  container_type?: { id: string; code: string; name: string };
  movement_id: string | null;
  settles_entry_id: string | null;
  quantity: number;
  unit_amount: number;
  amount: number;
  currency: string;
  vat_regime: string | null;
  vat_nature: string | null;
  vat_rate: number;
  vat_amount: number;
  billing_id: string | null;
}

export interface RtiDepositBalance {
  counterparty_type: RtiCounterpartyType;
  counterparty_id: string;
  counterparty_name: string;
  rti_container_type_id: string;
  container_type_code: string;
  container_type_name: string;
  currency: string;
  charged_quantity: number;
  charged_amount: number;
  refunded_quantity: number;
  refunded_amount: number;
  forfeited_quantity: number;
  forfeited_amount: number;
  open_quantity: number;
  open_amount: number;
}

export interface RtiDepositFilters {
  counterparty_type?: string;
  counterparty_id?: string;
  entry_type?: string;
  rti_container_type_id?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

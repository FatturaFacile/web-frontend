/** Models of the smartphone, PC and electronics repair module (Mod 396): intake, bench board, parts and RMA, quotes, B2B dealers, loaners, unclaimed devices, buyback, public tracking. */

export const ER_TICKET_STATUSES = [
  'intake',
  'waiting_parts',
  'in_progress',
  'in_microsoldering',
  'waiting_quote_approval',
  'ready_for_pickup',
  'delivered',
  'abandoned',
] as const;
export type ErTicketStatus = (typeof ER_TICKET_STATUSES)[number];

/** The columns of the technician board: every status a ticket can still be worked on in. */
export const ER_BOARD_COLUMNS = [
  'intake',
  'waiting_parts',
  'in_progress',
  'in_microsoldering',
  'waiting_quote_approval',
  'ready_for_pickup',
] as const satisfies readonly ErTicketStatus[];

export const ER_QUALITY_TIERS = [
  'OEM_ServicePack',
  'PulledOriginal',
  'Refurbished',
  'SoftOLED',
  'InCell_Aftermarket',
] as const;
export type ErQualityTier = (typeof ER_QUALITY_TIERS)[number];

export const ER_FMI_STATUSES = ['ON', 'OFF', 'UNKNOWN', 'NOT_APPLICABLE'] as const;
export type ErFmiStatus = (typeof ER_FMI_STATUSES)[number];

export const ER_DAMAGE_TYPES = [
  'SCREEN',
  'BATTERY',
  'CHARGING_PORT',
  'LIQUID',
  'BOARD',
  'CAMERA',
  'SOFTWARE',
  'OTHER',
] as const;
export type ErDamageType = (typeof ER_DAMAGE_TYPES)[number];

export const ER_DEVICE_TYPES = [
  'SMARTPHONE',
  'TABLET',
  'LAPTOP',
  'DESKTOP',
  'CONSOLE',
  'OTHER',
] as const;
export type ErDeviceType = (typeof ER_DEVICE_TYPES)[number];

export const ER_CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'BROKEN'] as const;
export type ErCondition = (typeof ER_CONDITIONS)[number];

export const ER_CHANNELS = ['sms', 'whatsapp', 'email'] as const;
export type ErChannel = (typeof ER_CHANNELS)[number];

export const ER_RMA_STATUSES = ['OPEN', 'SHIPPED', 'CREDITED', 'REJECTED'] as const;
export type ErRmaStatus = (typeof ER_RMA_STATUSES)[number];

export const ER_DEALER_SERVICES = [
  'CPU_REBALLING',
  'TRISTAR_HYDRA_IC',
  'NAND_DATA_RECOVERY',
  'BGA_MICROSOLDERING',
  'OTHER',
] as const;
export type ErDealerService = (typeof ER_DEALER_SERVICES)[number];

export const ER_DEALER_STATUSES = ['SUBMITTED', 'IN_PROGRESS', 'COMPLETED', 'BILLED'] as const;
export type ErDealerStatus = (typeof ER_DEALER_STATUSES)[number];

export const ER_PRICE_TIERS = ['STANDARD', 'SILVER', 'GOLD'] as const;
export type ErPriceTier = (typeof ER_PRICE_TIERS)[number];

export const ER_PURPOSES = ['REFURBISH', 'PARTS_HARVEST'] as const;
export type ErPurpose = (typeof ER_PURPOSES)[number];

export const ER_QUOTE_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ErQuoteStatus = (typeof ER_QUOTE_STATUSES)[number];

export const ER_CHECK_RESULTS = ['ok', 'fail', 'na'] as const;
export type ErCheckResult = (typeof ER_CHECK_RESULTS)[number];

/** The 20 functional test points of the intake and the post repair checklists, in the order of the bench. */
export const ER_CHECK_POINTS = [
  'biometric',
  'front_camera',
  'rear_camera_main',
  'rear_camera_secondary',
  'earpiece',
  'loudspeaker',
  'microphones',
  'charging_port',
  'wireless_charging',
  'wifi',
  'bluetooth',
  'cellular_sim',
  'proximity_sensor',
  'lidar_gyroscope',
  'true_tone',
  'battery_health',
  'buttons',
  'haptic',
  'touchscreen',
  'liquid_contact_indicator',
] as const;
export type ErCheckPoint = (typeof ER_CHECK_POINTS)[number];
export type ErChecklistResults = Partial<Record<ErCheckPoint, ErCheckResult>>;

export const ER_WIPE_EVENTS = ['WIPED', 'VIEWED'] as const;
export type ErWipeEvent = (typeof ER_WIPE_EVENTS)[number];
export const ER_WIPE_TRIGGERS = ['DELIVERY', 'INVOICE', 'MANUAL', 'TECHNICIAN'] as const;
export type ErWipeTrigger = (typeof ER_WIPE_TRIGGERS)[number];

/** Codes the API reports in a refusal (`code` of the problem): each one has a dictionary entry `erepair.error.<code>`. */
export const ER_ERROR_CODES = [
  'invalid_imei',
  'liquid_waiver_required',
  'signature_required',
  'invalid_pattern',
  'intake_checklist_incomplete',
  'esd_tray_in_use',
  'no_free_tray',
  'loaner_unavailable',
  'ticket_not_found',
  'ticket_not_on_bench',
  'quote_already_pending',
  'quote_not_found',
  'quote_already_answered',
  'quote_expired',
  'ticket_not_in_repair',
  'checklist_incomplete',
  'insufficient_stock',
  'ticket_not_ready',
  'status_change_refused',
  'ticket_closed',
  'ticket_has_loaner',
  'credentials_wiped',
  'variant_not_found',
  'stock_below_zero',
  'part_not_found',
  'part_deducted',
  'rma_exists',
  'rma_not_found',
  'rma_closed',
  'loaner_on_loan',
  'dealer_has_open_orders',
  'dealer_inactive',
  'order_not_found',
  'order_billed',
] as const;
export type ErErrorCode = (typeof ER_ERROR_CODES)[number];

export interface ErEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: ErPageMeta;
}

export interface ErPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** RFC 7807 problem of a refusal: the `code` picks the translation. */
export interface ErProblem {
  title?: string;
  detail?: string;
  code?: string;
  context?: Record<string, string | number | null>;
  errors?: Record<string, string[]>;
}

export interface ErChecklist {
  id: string;
  phase: 'intake' | 'post_repair';
  results: ErChecklistResults;
  battery_health_percent: number | null;
  cosmetic_notes: string | null;
  bypassed: boolean;
  bypass_reason: string | null;
  completed_at: string | null;
}

export interface ErRmaClaim {
  id: string;
  ticket_part_id: string;
  rma_number: string;
  supplier_name: string;
  status: ErRmaStatus;
  reason: string | null;
  tracking_code: string | null;
  credit_note_reference: string | null;
  credit_amount: string | null;
  shipped_at: string | null;
  resolved_at: string | null;
  ticket_number?: string;
}

export interface ErTicketPart {
  id: string;
  ticket_id: string;
  variant_id: string | null;
  barcode: string | null;
  description: string;
  quality_tier: ErQualityTier | null;
  serial_or_batch: string | null;
  quantity: number;
  unit_price: string;
  line_total: string;
  is_defective: boolean;
  defect_note: string | null;
  stock_deducted: boolean;
  rma?: ErRmaClaim | null;
}

export interface ErQuoteUpdate {
  id: string;
  ticket_id: string;
  finding: string | null;
  quote_delta: string;
  status: ErQuoteStatus;
  sent_channel: ErChannel | null;
  sent_at: string | null;
  expires_at: string | null;
  responded_at: string | null;
}

export interface ErTicket {
  id: string;
  ticket_number: string;
  tracking_token: string;
  contact_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  customer_locale: string;
  notify_channel: ErChannel;
  device_type: ErDeviceType;
  device_brand: string | null;
  device_model: string | null;
  imei_or_serial: string;
  imei_valid: boolean;
  fmi_status: ErFmiStatus;
  damage_type: ErDamageType;
  problem_description: string | null;
  liquid_damage_no_warranty: boolean;
  untestable_on_intake_blank_screen: boolean;
  credentials_held: boolean;
  auto_wipe_on_pickup: boolean;
  passcode_wiped_at: string | null;
  esd_tray_number: string | null;
  loaner_device_id: string | null;
  loaner_label?: string | null;
  promised_minutes: number | null;
  estimated_completion_at: string | null;
  seconds_remaining: number | null;
  status: ErTicketStatus;
  quoted_amount: string;
  extra_quote_amount: string;
  total_due: string;
  currency: string;
  b2b_dealer_account_id: string | null;
  invoice_id: string | null;
  intake_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  checklists?: ErChecklist[];
  parts?: ErTicketPart[];
  quote_updates?: ErQuoteUpdate[];
}

export interface ErVariant {
  id: string;
  product_id: string | null;
  sku: string;
  barcode: string | null;
  part_name: string;
  brand: string | null;
  device_model: string;
  quality_tier: ErQualityTier;
  drawer_bin: string | null;
  stock_quantity: number;
  reorder_level: number;
  low_stock: boolean;
  retail_price: string;
  b2b_price: string;
  unit_cost: string;
  supplier_warranty_months: number;
  supplier_name: string | null;
  is_active: boolean;
}

export interface ErLoaner {
  id: string;
  label: string;
  device_type: ErDeviceType;
  imei_or_serial: string;
  condition: ErCondition;
  deposit_amount: string;
  is_active: boolean;
  current_ticket_id: string | null;
  assigned_at: string | null;
  notes: string | null;
  available: boolean;
}

export interface ErDealer {
  id: string;
  contact_id: string | null;
  name: string;
  vat_number: string | null;
  email: string | null;
  phone: string | null;
  price_tier: ErPriceTier;
  discount_percent: string;
  currency: string;
  is_active: boolean;
  notes: string | null;
  orders_count?: number;
}

export interface ErDealerOrder {
  id: string;
  dealer_account_id: string;
  ticket_id: string | null;
  order_number: string;
  service_type: ErDealerService;
  device_label: string;
  serial_or_imei: string | null;
  fault_description: string | null;
  list_price: string;
  price: string;
  currency: string;
  status: ErDealerStatus;
  billing_month: string | null;
  billed_at: string | null;
  dealer_name?: string;
}

export interface ErBillingDealer {
  dealer_id: string;
  dealer_name: string;
  vat_number: string | null;
  currency: string;
  month: string;
  order_count: number;
  total: string;
  lines: { order_id: string; order_number: string; service_type: ErDealerService; device_label: string; price: string }[];
}

export interface ErBuyback {
  id: string;
  deed_number: string;
  seller_name: string;
  device_brand: string | null;
  device_model: string | null;
  imei_or_serial: string;
  imei_valid: boolean;
  condition: ErCondition;
  fmi_status: ErFmiStatus;
  purchase_price: string;
  expected_resale_price: string | null;
  currency: string;
  purpose: ErPurpose;
  vat_regime: string;
  purchased_at: string | null;
}

export interface ErReminder {
  days_threshold: number;
  channel: ErChannel;
  status: 'SENT' | 'FAILED';
  sent_at: string | null;
}

export interface ErUnclaimed {
  id: string;
  ticket_number: string;
  customer_name: string;
  customer_phone: string | null;
  device: string;
  ready_at: string | null;
  days_waiting: number;
  balance_due: string;
  currency: string;
  next_step: number | null;
  reminders: ErReminder[];
}

export interface ErWipeLog {
  id: string;
  ticket_id: string;
  event: ErWipeEvent;
  trigger: ErWipeTrigger;
  had_passcode: boolean;
  had_pattern: boolean;
  proof_hash: string;
  actor_id: string | null;
  occurred_at: string | null;
}

export interface ErStats {
  tickets_by_status: Record<ErTicketStatus, number>;
  express_overdue: number;
  pending_quotes: number;
  low_stock_parts: number;
  open_rma: number;
  loaners_available: number;
  loaners_out: number;
  unclaimed_devices: number;
  credentials_held: number;
}

export interface ErReference {
  ticket_statuses: ErTicketStatus[];
  quality_tiers: ErQualityTier[];
  checklist_points: ErCheckPoint[];
  reminder_days: number[];
  express_minutes: { min: number; max: number };
  store_hours: string;
  transitions: Record<ErTicketStatus, ErTicketStatus[]>;
}

export interface ErTier {
  variant_id: string;
  sku: string;
  barcode: string | null;
  part_name: string;
  quality_tier: ErQualityTier;
  drawer_bin: string | null;
  stock_quantity: number;
  retail_price: string;
  b2b_price: string;
  supplier_warranty_months: number;
}

export interface ErLookup {
  value: string;
  is_imei: boolean;
  valid: boolean;
  tac: string | null;
  brand: string | null;
  model: string | null;
  device_type: ErDeviceType | null;
  tiers: ErTier[];
}

export interface ErLabels {
  esd_tray: {
    width_mm: number;
    height_mm: number;
    tray: string | null;
    ticket_number: string;
    barcode: string;
    lines: string[];
    flags: string[];
  };
  receipt: {
    width_mm: number;
    height_mm: number;
    ticket_number: string;
    customer_name: string;
    device: string;
    imei_or_serial: string;
    quoted_amount: string;
    currency: string;
    estimated_completion_at: string | null;
    qr_url: string;
    waiver_liquid: boolean;
    waiver_untested: boolean;
    auto_wipe: boolean;
  };
}

export interface ErIntakePayload {
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  customer_locale?: string;
  notify_channel?: ErChannel;
  device_type?: ErDeviceType;
  device_brand?: string | null;
  device_model?: string | null;
  imei_or_serial: string;
  fmi_status?: ErFmiStatus;
  damage_type?: ErDamageType;
  problem_description?: string | null;
  liquid_damage_no_warranty?: boolean;
  untestable_on_intake_blank_screen?: boolean;
  passcode?: string | null;
  pattern?: number[] | null;
  auto_wipe_on_pickup?: boolean;
  esd_tray_number?: string | null;
  loaner_device_id?: string | null;
  signature_image: string;
  promised_minutes?: number | null;
  quoted_amount?: number;
  currency?: string;
  b2b_dealer_account_id?: string | null;
  checklist?: ErChecklistResults;
  battery_health_percent?: number | null;
  cosmetic_notes?: string | null;
}

export interface ErIntakeResult {
  ticket: ErTicket;
  labels: ErLabels;
}

export interface ErCompletePayload {
  results: ErChecklistResults;
  battery_health_percent?: number | null;
  cosmetic_notes?: string | null;
  override_reason?: string | null;
}

export interface ErCompleteResult {
  ticket: ErTicket;
  notified: boolean;
  failed_points: ErCheckPoint[];
}

export interface ErDeliverResult {
  ticket: ErTicket;
  wipe: ErWipeLog | null;
}

export interface ErCredentials {
  passcode: string | null;
  pattern: number[] | null;
}

export interface ErFitPartPayload {
  barcode?: string;
  variant_id?: string;
  quantity?: number;
  serial_or_batch?: string | null;
}

export interface ErVariantPayload {
  sku: string;
  barcode?: string | null;
  part_name: string;
  brand?: string | null;
  device_model: string;
  quality_tier: ErQualityTier;
  drawer_bin?: string | null;
  stock_quantity?: number;
  reorder_level?: number;
  retail_price: number;
  b2b_price: number;
  unit_cost?: number;
  supplier_warranty_months?: number;
  supplier_name?: string | null;
  is_active?: boolean;
}

export interface ErLoanerPayload {
  label: string;
  device_type?: ErDeviceType;
  imei_or_serial: string;
  condition?: ErCondition;
  deposit_amount?: number;
  is_active?: boolean;
  notes?: string | null;
}

export interface ErDealerPayload {
  name: string;
  vat_number?: string | null;
  email?: string | null;
  phone?: string | null;
  price_tier?: ErPriceTier;
  discount_percent?: number;
  currency?: string;
  is_active?: boolean;
  notes?: string | null;
}

export interface ErDealerOrderPayload {
  service_type: ErDealerService;
  device_label: string;
  serial_or_imei?: string | null;
  fault_description?: string | null;
}

export interface ErBuybackPayload {
  seller_name: string;
  seller_tax_code?: string | null;
  seller_document?: string | null;
  seller_address?: string | null;
  device_type?: ErDeviceType;
  device_brand?: string | null;
  device_model?: string | null;
  imei_or_serial: string;
  condition?: ErCondition;
  fmi_status?: ErFmiStatus;
  purchase_price: number;
  expected_resale_price?: number | null;
  purpose?: ErPurpose;
}

export interface ErRmaPayload {
  status: ErRmaStatus;
  tracking_code?: string | null;
  credit_note_reference?: string | null;
  credit_amount?: number | null;
}

export interface ErQuotePayload {
  photo: File;
  finding?: string | null;
  quote_delta: number;
  channel?: ErChannel | null;
}

export interface ErTicketFilters {
  status?: ErTicketStatus | '';
  search?: string;
  express?: boolean;
  dealer_id?: string;
  per_page?: number;
}

export interface ErVariantFilters {
  device_model?: string;
  quality_tier?: ErQualityTier | '';
  low_stock?: boolean;
  search?: string;
  per_page?: number;
}

export interface ErSendResult {
  sent: number;
  failed: number;
}

export interface ErPublicQuote {
  ticket_number: string;
  device: string;
  finding: string | null;
  quote_delta: string;
  currency: string;
  status: ErQuoteStatus;
  expired: boolean;
  expires_at: string | null;
  responded_at: string | null;
  token: string | null;
}

export interface ErPublicTicket {
  ticket_number: string;
  status: ErTicketStatus;
  device: string;
  intake_at: string | null;
  estimated_completion_at: string | null;
  seconds_remaining: number | null;
  ready_at: string | null;
  balance_due: string | null;
  currency: string;
  store_hours: string;
  credentials_wiped: boolean;
  pending_quote: ErPublicQuote | null;
}

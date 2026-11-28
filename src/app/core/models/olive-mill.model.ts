/** Models of the olive oil mill and grain mill module (Mod 297): deliveries, milling, molenda settlements, tanks and the SIAN oil register. */

export const OM_PROCESSING_MODES = ['CONTO_TERZI', 'CONTO_PROPRIO'] as const;
export type OmProcessingMode = (typeof OM_PROCESSING_MODES)[number];

export const OM_COMMODITIES = ['OLIVE', 'CEREALI'] as const;
export type OmCommodity = (typeof OM_COMMODITIES)[number];

export const OM_CERTIFICATIONS = [
  'EVO',
  'VERGINE',
  'LAMPANTE',
  'DOP',
  'IGP',
  'BIOLOGICO',
  'CONVENZIONALE',
] as const;
export type OmCertification = (typeof OM_CERTIFICATIONS)[number];

export const OM_OIL_CATEGORIES = ['EVO', 'VERGINE', 'LAMPANTE', 'DOP', 'IGP', 'BIO'] as const;
export type OmOilCategory = (typeof OM_OIL_CATEGORIES)[number];

export const OM_ORIGIN_DESIGNATIONS = ['ITALIA', 'UE', 'EXTRA_UE', 'DOP_SPECIFICA'] as const;
export type OmOriginDesignation = (typeof OM_ORIGIN_DESIGNATIONS)[number];

export const OM_DELIVERY_STATUSES = [
  'BOOKED',
  'WEIGHED',
  'IN_HOPPER',
  'MILLED',
  'SETTLED',
  'CANCELLED',
] as const;
export type OmDeliveryStatus = (typeof OM_DELIVERY_STATUSES)[number];

export const OM_CYCLE_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'SETTLED'] as const;
export type OmCycleStatus = (typeof OM_CYCLE_STATUSES)[number];

export const OM_SIAN_CAUSALS = ['C01', 'C02', 'C03', 'S01', 'S02', 'S03', 'T01', 'R01'] as const;
export type OmSianCausal = (typeof OM_SIAN_CAUSALS)[number];

export const OM_SIAN_STATUSES = [
  'DRAFT',
  'VALIDATED',
  'EXPORTED',
  'TRANSMITTED_SIAN',
  'ACK_OK',
  'ACK_ERROR',
] as const;
export type OmSianStatus = (typeof OM_SIAN_STATUSES)[number];

export const OM_TARIFF_MODES = [
  'PER_QUINTAL_OLIVES',
  'PER_KG_OIL',
  'FLAT_FEE',
  'PURE_PERCENTAGE_MOLENDA',
] as const;
export type OmTariffMode = (typeof OM_TARIFF_MODES)[number];

export const OM_SETTLEMENT_MODES = [
  'CASH_OR_BANK',
  'FULL_IN_KIND_MOLENDA',
  'HYBRID_MOLENDA',
] as const;
export type OmSettlementMode = (typeof OM_SETTLEMENT_MODES)[number];

export const OM_BYPRODUCT_TYPES = [
  'SANSA_VERGINE',
  'NOCCIOLINO',
  'ACQUE_VEGETAZIONE',
  'CRUSCA',
] as const;
export type OmByproductType = (typeof OM_BYPRODUCT_TYPES)[number];

export const OM_BYPRODUCT_DESTINATIONS = [
  'SANSIFICIO',
  'BIOMASS',
  'LAND_SPREADING',
  'FEED',
  'OTHER',
] as const;
export type OmByproductDestination = (typeof OM_BYPRODUCT_DESTINATIONS)[number];

export const OM_BOTTLE_FORMATS = ['0.25L', '0.50L', '0.75L', '3L', '5L'] as const;
export type OmBottleFormat = (typeof OM_BOTTLE_FORMATS)[number];

export const OM_TANK_MATERIALS = ['INOX_AISI_304', 'INOX_AISI_316', 'CONCRETE', 'OTHER'] as const;
export type OmTankMaterial = (typeof OM_TANK_MATERIALS)[number];

/** Codes of the refusals of the API (`oliveMill.error.<code>`). */
export const OM_ERROR_CODES = [
  'unknown',
  'weight_invalid',
  'net_weight_not_positive',
  'density_invalid',
  'input_weight_not_positive',
  'output_negative',
  'invalid_cuaa',
  'negative_value',
  'percentage_tariff_requires_in_kind',
  'percentage_out_of_range',
  'oil_price_required',
  'retained_exceeds_available',
  'molenda_share_required',
  'dop_igp_mixing',
  'bio_segregation',
  'origin_designation_mixing',
  'tank_capacity_exceeded',
  'insufficient_tank_stock',
  'counterparty_required',
  'tank_not_found',
  'tank_inactive',
  'slot_conflict',
  'phone_missing',
  'sms_failed',
  'farmer_required',
  'farmer_not_found',
  'delivery_locked',
  'delivery_not_found',
  'delivery_not_weighable',
  'delivery_not_weighed',
  'cycle_exists',
  'cycle_not_found',
  'cycle_not_open',
  'output_required',
  'target_tank_required',
  'own_account_no_farmer_share',
  'destination_mismatch',
  'cycle_not_completed',
  'cycle_already_settled',
  'own_account_no_settlement',
  'service_amount_zero',
  'capacity_below_stock',
  'tank_in_use',
  'same_tank',
  'tank_empty',
  'quantity_must_be_positive',
  'nothing_to_transmit',
  'counterparty_not_found',
  'transport_document_required',
  'spreading_parcel_required',
  'spreading_limit_exceeded',
  'malformed_batch',
  'sian_endpoint_missing',
  'sian_unreachable',
  'sian_refused',
  'sian_protocol_missing',
] as const;
export type OmErrorCode = (typeof OM_ERROR_CODES)[number];

export interface OmEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: OmPageMeta;
}

export interface OmPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** RFC 7807 problem of a refusal: the `code` picks the translation. */
export interface OmProblem {
  title?: string;
  detail?: string;
  code?: string;
  context?: Record<string, string | number | null>;
  errors?: Record<string, string[]>;
}

export interface OmCycleSummary {
  id: string;
  status: OmCycleStatus;
  yield_percent: string;
  output_kg: string;
}

export interface OmDelivery {
  id: string;
  campaign_year: number;
  lot_code: string;
  delivered_at: string;
  processing_mode: OmProcessingMode;
  commodity: OmCommodity;
  grain_type: string | null;
  farmer_contact_id: string | null;
  cultivar: string | null;
  origin_municipality: string | null;
  cadastral_reference: string | null;
  sian_origin_code: string | null;
  certification: OmCertification;
  gross_weight_kg: string | null;
  tare_kg: string;
  crate_count: number;
  crate_unit_tare_kg: string;
  net_weight_kg: string | null;
  weighbridge_ticket: string | null;
  scale_payload: Record<string, unknown> | null;
  scale_read_at: string | null;
  scheduled_at: string | null;
  estimated_duration_minutes: number | null;
  hopper_line: string | null;
  status: OmDeliveryStatus;
  sms_reminder_sent_at: string | null;
  sms_recipient_phone: string | null;
  sms_status: string | null;
  notes: string | null;
  farmer_name?: string | null;
  cycle?: OmCycleSummary | null;
  settlement_id?: string | null;
}

export interface OmWeighingPayload {
  gross_weight_kg: number;
  tare_kg: number;
  crate_count: number;
  crate_unit_tare_kg: number;
  weighbridge_ticket?: string | null;
  scale_payload?: Record<string, unknown> | null;
  scale_read_at?: string | null;
}

export interface OmDeliveryPayload {
  delivered_at: string;
  processing_mode: OmProcessingMode;
  commodity: OmCommodity;
  grain_type?: string | null;
  farmer_contact_id?: string | null;
  cultivar?: string | null;
  origin_municipality?: string | null;
  cadastral_reference?: string | null;
  sian_origin_code?: string | null;
  certification: OmCertification;
  scheduled_at?: string | null;
  estimated_duration_minutes?: number | null;
  hopper_line?: string | null;
  sms_recipient_phone?: string | null;
  notes?: string | null;
  weighing?: OmWeighingPayload | null;
}

export interface OmDeliveryFilters {
  status?: OmDeliveryStatus | null;
  commodity?: OmCommodity | null;
  processing_mode?: OmProcessingMode | null;
  campaign_year?: number | null;
  farmer_contact_id?: string | null;
  search?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  page?: number;
  per_page?: number;
}

export interface OmScheduleLine {
  line: string;
  bookings: OmDelivery[];
}

export interface OmSchedule {
  from: string;
  to: string;
  lines: OmScheduleLine[];
}

export interface OmCycle {
  id: string;
  delivery_id: string;
  line_code: string | null;
  status: OmCycleStatus;
  started_at: string;
  ended_at: string | null;
  malaxation_temperature_c: string | null;
  water_added_l: string;
  input_net_kg: string;
  output_kg: string;
  output_liters: string;
  density_kg_per_l: string;
  yield_percent: string;
  cold_extraction: boolean;
  acidity_pct: string | null;
  peroxides: string | null;
  polyphenols_mg_kg: string | null;
  panel_notes: string | null;
  quality_class: string | null;
  quality_warnings: string[] | null;
  sansa_kg: string;
  nocciolino_kg: string;
  vegetation_water_l: string;
  bran_kg: string;
  pickup_kg: string;
  molenda_kg: string;
  mill_stock_kg: string;
  target_tank_id: string | null;
  completed_at: string | null;
  lot_code?: string;
  commodity?: OmCommodity;
  processing_mode?: OmProcessingMode;
  certification?: OmCertification;
  farmer_name?: string | null;
  settlement_id?: string | null;
}

export interface OmCycleFilters {
  status?: OmCycleStatus | null;
  line_code?: string | null;
  delivery_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface OmStartCyclePayload {
  delivery_id: string;
  line_code?: string | null;
  started_at?: string | null;
  malaxation_temperature_c?: number | null;
  water_added_l?: number | null;
}

export interface OmCompleteCyclePayload {
  ended_at?: string | null;
  output_kg?: number | null;
  output_liters?: number | null;
  malaxation_temperature_c?: number | null;
  water_added_l?: number | null;
  acidity_pct?: number | null;
  peroxides?: number | null;
  polyphenols_mg_kg?: number | null;
  panel_notes?: string | null;
  sansa_kg?: number | null;
  nocciolino_kg?: number | null;
  vegetation_water_l?: number | null;
  bran_kg?: number | null;
  pickup_kg?: number | null;
  molenda_kg?: number | null;
  mill_stock_kg?: number | null;
  target_tank_id?: string | null;
  origin_designation?: OmOriginDesignation | null;
}

export interface OmSettlementPayload {
  tariff_mode: OmTariffMode;
  tariff_value: number;
  service_vat_rate?: number | null;
  settlement_mode: OmSettlementMode;
  molenda_percent?: number | null;
  fixed_retained_kg?: number | null;
  oil_price_per_kg?: number | null;
  purchase_vat_rate?: number | null;
  tank_id?: string | null;
  notes?: string | null;
}

/** The maths of the molenda; cash_balance is the service total minus the purchase total (negative: the mill pays the farmer). */
export interface OmMolendaCalculation {
  service_net: string;
  service_vat_rate: string;
  service_vat: string;
  service_total: string;
  retained_kg: string;
  retained_percent: string;
  oil_price_per_kg: string;
  retained_value_net: string;
  purchase_vat_rate: string;
  purchase_vat: string;
  purchase_total: string;
  cash_balance: string;
  compensation: string;
  cash_direction: 'farmer_pays' | 'mill_pays' | 'none';
  farmer_pickup_kg: string;
}

export interface OmDocumentAmounts {
  net: string;
  vat: string;
  total: string;
}

export interface OmSettlementPreview {
  cycle_id: string;
  lot_code: string;
  olive_net_kg: string;
  output_kg: string;
  available_kg: string;
  calculation: OmMolendaCalculation;
  documents: { service_invoice: OmDocumentAmounts; purchase_document: OmDocumentAmounts };
  requires_tank: boolean;
}

export interface OmSettlement {
  id: string;
  delivery_id: string;
  cycle_id: string;
  tariff_mode: OmTariffMode;
  tariff_value: string;
  service_net: string;
  service_vat_rate: string;
  service_vat: string;
  service_total: string;
  settlement_mode: OmSettlementMode;
  molenda_percent: string | null;
  retained_kg: string;
  oil_price_per_kg: string;
  retained_value_net: string;
  purchase_vat_rate: string;
  purchase_vat: string;
  purchase_total: string;
  cash_balance: string;
  compensation_amount: string;
  tank_id: string | null;
  service_invoice_id: string | null;
  purchase_doc_id: string | null;
  sian_movement_id: string | null;
  status: string;
  settled_at: string | null;
  lot_code?: string;
  farmer_name?: string | null;
}

export interface OmTank {
  id: string;
  code: string;
  description: string | null;
  material: OmTankMaterial | string;
  capacity_kg: string;
  capacity_l: string;
  stock_kg: string;
  stock_l: string;
  category: OmOilCategory | null;
  origin_designation: OmOriginDesignation | null;
  lot_composition: Record<string, number> | null;
  temperature_c: string | null;
  is_active: boolean;
  grid_row: number;
  grid_col: number;
  zone_label: string | null;
  fill_percent: number;
  free_kg: number;
}

export interface OmTankPayload {
  code: string;
  description?: string | null;
  material?: OmTankMaterial | null;
  capacity_kg: number;
  capacity_l?: number | null;
  temperature_c?: number | null;
  is_active?: boolean;
  grid_row?: number;
  grid_col?: number;
  zone_label?: string | null;
}

export interface OmTransferPayload {
  from_tank_id: string;
  to_tank_id: string;
  quantity_kg: number;
  operation_date?: string | null;
  notes?: string | null;
}

export interface OmPackagePayload {
  tank_id: string;
  bottle_format: OmBottleFormat;
  bottle_count: number;
  operation_date?: string | null;
  package_lot?: string | null;
  notes?: string | null;
}

export interface OmAdjustPayload {
  tank_id: string;
  quantity_kg: number;
  operation_date?: string | null;
  reason: string;
}

export interface OmSianMovement {
  id: string;
  progressive: number;
  operation_date: string;
  transmission_deadline: string;
  causal: OmSianCausal;
  from_tank_id: string | null;
  to_tank_id: string | null;
  counterparty_contact_id: string | null;
  counterparty_name: string | null;
  counterparty_cuaa: string | null;
  quantity_kg: string;
  quantity_l: string;
  category: OmOilCategory | null;
  origin_designation: OmOriginDesignation | null;
  lot_code: string | null;
  bottle_format: string | null;
  bottle_count: number | null;
  package_lot: string | null;
  best_before: string | null;
  status: OmSianStatus;
  sian_protocol: string | null;
  transmitted_at: string | null;
  source_type: string | null;
  source_id: string | null;
  error_message: string | null;
  notes: string | null;
  from_tank_code?: string | null;
  to_tank_code?: string | null;
  /** Whole days to the deadline (negative once over), null when the operation is not pending. */
  days_left: number | null;
  alert_level: 'ok' | 'due_soon' | 'overdue' | 'none';
}

export interface OmMovementFilters {
  status?: OmSianStatus | null;
  causal?: OmSianCausal | null;
  tank_id?: string | null;
  pending?: boolean | null;
  overdue?: boolean | null;
  date_from?: string | null;
  date_to?: string | null;
  page?: number;
  per_page?: number;
}

export interface OmComplianceAlertItem {
  id: string;
  progressive: number;
  causal: OmSianCausal;
  operation_date: string;
  transmission_deadline: string;
  days_left: number;
  alert_level: 'due_soon' | 'overdue';
  quantity_kg: string;
  status: OmSianStatus;
}

export interface OmComplianceAlerts {
  overdue: number;
  due_soon: number;
  items: OmComplianceAlertItem[];
}

export interface OmTransmitPayload {
  movement_ids?: string[] | null;
  date_to?: string | null;
}

export interface OmTransmitResult {
  accepted: boolean;
  protocol: string | null;
  transmitted: number;
  skipped: { id: string; progressive: number; code: string }[];
  message: string | null;
}

export interface OmTransferResult {
  movement: OmSianMovement;
  downgraded: boolean;
  from: OmTank;
  to: OmTank;
}

export interface OmTankOperationResult {
  movement: OmSianMovement;
  tank: OmTank;
}

export interface OmByproduct {
  id: string;
  byproduct_type: OmByproductType;
  movement_date: string;
  quantity: string;
  unit: 'kg' | 'm3';
  delivery_id: string | null;
  cycle_id: string | null;
  counterparty_contact_id: string | null;
  counterparty_name: string | null;
  destination_type: string | null;
  transport_document: string | null;
  cadastral_parcel: string | null;
  parcel_area_ha: string | null;
  m3_per_ha: string | null;
  notes: string | null;
}

export interface OmByproductPayload {
  byproduct_type: OmByproductType;
  movement_date: string;
  quantity: number;
  delivery_id?: string | null;
  cycle_id?: string | null;
  counterparty_contact_id?: string | null;
  counterparty_name?: string | null;
  destination_type?: OmByproductDestination | null;
  transport_document?: string | null;
  cadastral_parcel?: string | null;
  parcel_area_ha?: number | null;
  notes?: string | null;
}

export interface OmByproductFilters {
  byproduct_type?: OmByproductType | null;
  cadastral_parcel?: string | null;
  date_from?: string | null;
  date_to?: string | null;
  page?: number;
  per_page?: number;
}

export interface OmStats {
  campaign_year: number;
  olives_milled_kg: number;
  olives_milled_quintals: number;
  oil_produced_kg: number;
  average_yield_percent: number;
  grain_milled_kg: number;
  flour_produced_kg: number;
  average_flour_yield_percent: number;
  cold_extraction_cycles: number;
  deliveries_by_status: Record<string, number>;
  oil_stock_by_category: {
    category: string;
    stock_kg: number;
    capacity_kg: number;
    tanks: number;
  }[];
  quality_breakdown: Record<string, number>;
  molenda_retained_kg: number;
  sian: { overdue: number; due_soon: number; alerts: OmComplianceAlertItem[] };
  yield_trend: { date: string; yield_percent: number; cycles: number }[];
  hoppers: {
    line: string;
    cycle_id: string;
    lot_code: string;
    started_at: string;
    input_net_kg: string;
  }[];
  byproducts_produced: {
    sansa_kg: number;
    nocciolino_kg: number;
    vegetation_water_l: number;
    bran_kg: number;
  };
  byproducts_moved_count: number;
}

export interface OmReference {
  constants: {
    density_kg_per_l: number;
    cold_extraction_max_c: number;
    sian_deadline_days: number;
    sian_alert_days: number;
    sms_lead_minutes: number;
    vegetation_water_max_m3_per_ha: number;
    default_service_vat_rate: number;
    default_oil_purchase_vat_rate: number;
  };
}

export type OmExportFormat = 'xml' | 'csv';

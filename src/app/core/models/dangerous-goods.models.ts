/**
 * Dangerous goods (Mod 236): contract of the `/api/v1/adr`, `/products/{id}/dangerous-profile`, `/products/{id}/sds-revisions`, `/sds-revisions`,
 * `/sds-deliveries` and `/ddt/{id}/adr-*` endpoints (ADR / SDR / RID, 1,000 point rule, UFI / OPChim, tracked SDS dispatch). Decimal values are JSON
 * numbers; dates are ISO strings. Every label comes from the API dictionary (`ADR.*` keys).
 */

// --- Enumerations (string values of the API) ---

export const ADR_LANGUAGES = ['it', 'de', 'fr', 'en'] as const;
export type AdrLanguage = (typeof ADR_LANGUAGES)[number];

export const ADR_HAZARD_CLASSES = [
  '1',
  '2.1',
  '2.2',
  '2.3',
  '3',
  '4.1',
  '4.2',
  '4.3',
  '5.1',
  '5.2',
  '6.1',
  '6.2',
  '7',
  '8',
  '9',
] as const;

export const ADR_PACKING_GROUPS = ['I', 'II', 'III'] as const;
export type AdrPackingGroup = (typeof ADR_PACKING_GROUPS)[number];

export const ADR_TRANSPORT_CATEGORIES = [0, 1, 2, 3, 4] as const;

export const ADR_QUANTITY_BASES = ['kg', 'l'] as const;
export type AdrQuantityBasis = (typeof ADR_QUANTITY_BASES)[number];

export const ADR_TUNNEL_CODES = [
  'B',
  'B/C',
  'B/D',
  'B/E',
  'C',
  'C/D',
  'C/E',
  'D',
  'D/E',
  'E',
  '-',
] as const;

export const ADR_GHS_PICTOGRAMS = [
  'GHS01',
  'GHS02',
  'GHS03',
  'GHS04',
  'GHS05',
  'GHS06',
  'GHS07',
  'GHS08',
  'GHS09',
] as const;
export type AdrGhsPictogram = (typeof ADR_GHS_PICTOGRAMS)[number];

export const ADR_SIGNAL_WORDS = ['danger', 'warning', 'none'] as const;
export type AdrSignalWord = (typeof ADR_SIGNAL_WORDS)[number];

/** Hazard statements offered by the selector; the wording of each one is the dictionary text `ADR.H.<code>`. */
export const ADR_H_CODES = [
  'H200',
  'H201',
  'H202',
  'H203',
  'H204',
  'H220',
  'H221',
  'H222',
  'H223',
  'H224',
  'H225',
  'H226',
  'H228',
  'H229',
  'H240',
  'H241',
  'H242',
  'H250',
  'H251',
  'H252',
  'H260',
  'H261',
  'H270',
  'H271',
  'H272',
  'H280',
  'H281',
  'H290',
  'H300',
  'H301',
  'H302',
  'H304',
  'H310',
  'H311',
  'H312',
  'H314',
  'H315',
  'H317',
  'H318',
  'H319',
  'H330',
  'H331',
  'H332',
  'H334',
  'H335',
  'H336',
  'H340',
  'H341',
  'H350',
  'H351',
  'H360',
  'H361',
  'H362',
  'H370',
  'H371',
  'H372',
  'H373',
  'H400',
  'H410',
  'H411',
  'H412',
  'H413',
  'EUH066',
] as const;

/** Precautionary statements offered by the selector; the wording of each one is the dictionary text `ADR.P.<code>`. */
export const ADR_P_CODES = [
  'P101',
  'P102',
  'P103',
  'P201',
  'P202',
  'P210',
  'P233',
  'P240',
  'P241',
  'P242',
  'P243',
  'P260',
  'P261',
  'P264',
  'P270',
  'P271',
  'P273',
  'P280',
  'P301+P310',
  'P301+P312',
  'P301+P330+P331',
  'P302+P352',
  'P303+P361+P353',
  'P304+P340',
  'P305+P351+P338',
  'P308+P313',
  'P310',
  'P312',
  'P314',
  'P321',
  'P332+P313',
  'P337+P313',
  'P362+P364',
  'P370+P378',
  'P391',
  'P403+P233',
  'P403+P235',
  'P405',
  'P501',
] as const;

export const ADR_SDS_TRIGGERS = [
  'first_supply_ddt',
  'first_supply_invoice',
  'revision_update_12m',
  'manual_resend',
] as const;
export type AdrSdsTrigger = (typeof ADR_SDS_TRIGGERS)[number];

export const ADR_DELIVERY_STATUSES = ['queued', 'sent', 'delivered', 'bounced', 'failed'] as const;
export type AdrDeliveryStatus = (typeof ADR_DELIVERY_STATUSES)[number];

export const ADR_SDS_STATUSES = ['draft', 'active', 'superseded'] as const;
export type AdrSdsStatus = (typeof ADR_SDS_STATUSES)[number];

export const ADR_CHANNELS = ['email', 'pec'] as const;
export type AdrChannel = (typeof ADR_CHANNELS)[number];

export type AdrSeverity = 'error' | 'warning';

// --- Envelope ---

export interface AdrPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface AdrEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: AdrPageMeta;
}

// --- UN catalogue ---

export interface AdrUnEntry {
  id: string;
  catalog_key: string;
  un_number: string;
  proper_shipping_name_it: string;
  proper_shipping_name_de: string;
  proper_shipping_name_fr: string;
  proper_shipping_name_en: string;
  hazard_class: string;
  classification_code: string | null;
  packing_group: AdrPackingGroup | null;
  labels: string[];
  tunnel_restriction_code: string | null;
  transport_category: number;
  quantity_basis: AdrQuantityBasis;
  lq_max_quantity: number | null;
  lq_unit: string | null;
  eq_code: string | null;
  special_provisions: string[];
  environmental_hazard: boolean;
  requires_technical_name: boolean;
  is_global: boolean;
}

export type AdrUnEntryPayload = Omit<AdrUnEntry, 'id' | 'catalog_key' | 'is_global'>;

export interface AdrCatalogFilters {
  q?: string;
  hazard_class?: string;
  packing_group?: string;
  tunnel_code?: string;
  per_page?: number;
  page?: number;
}

// --- Product profile ---

export interface AdrProfile {
  id: string;
  product_id: string;
  is_dangerous_good: boolean;
  adr_un_catalog_id: string | null;
  catalog_entry: AdrUnEntry | null;
  custom_technical_name_it: string | null;
  custom_technical_name_de: string | null;
  custom_technical_name_fr: string | null;
  custom_technical_name_en: string | null;
  net_explosive_mass_kg: number | null;
  density_kg_l: number | null;
  content_per_unit: number | null;
  content_unit: AdrQuantityBasis | null;
  is_limited_quantity: boolean;
  is_excepted_quantity: boolean;
  ghs_pictograms: AdrGhsPictogram[];
  signal_word: AdrSignalWord;
  hazard_statements: string[];
  precautionary_statements: string[];
  ufi_code: string | null;
  swiss_rpc_szid: string | null;
  cas_numbers: string[];
  ec_numbers: string[];
  storage_class_trgs510: string | null;
  suva_vkf_notes: string | null;
}

export type AdrProfilePayload = Omit<AdrProfile, 'id' | 'product_id' | 'catalog_entry'>;

// --- Safety data sheets ---

export interface AdrSdsRevision {
  id: string;
  product_id: string;
  version_number: string;
  revision_date: string;
  effective_date: string | null;
  language: AdrLanguage;
  file_name: string;
  file_hash_sha256: string;
  reach_compliant: boolean;
  opchim_compliant: boolean;
  is_extended_sds: boolean;
  change_summary: string | null;
  status: AdrSdsStatus;
  published_by_user_id: string | null;
  published_at: string | null;
}

export interface AdrSdsUploadPayload {
  language: AdrLanguage;
  version_number: string | null;
  revision_date: string;
  effective_date: string | null;
  reach_compliant: boolean;
  opchim_compliant: boolean;
  is_extended_sds: boolean;
  change_summary: string | null;
}

export interface AdrSdsAudience {
  eligible_customers: number;
  will_receive: number;
  customer_ids: string[];
}

export interface AdrSdsDelivery {
  id: string;
  customer_id: string;
  product_id: string;
  sds_document_revision_id: string;
  revision_version: string | null;
  trigger_type: AdrSdsTrigger;
  source_document_type: string | null;
  source_document_id: string | null;
  recipient_email: string | null;
  recipient_pec: string | null;
  dispatch_channel: AdrChannel;
  language_sent: AdrLanguage;
  sds_sha256_snapshot: string;
  delivery_status: AdrDeliveryStatus;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string | null;
}

export interface AdrLedgerFilters {
  customer_id?: string;
  product_id?: string;
  status?: AdrDeliveryStatus | '';
  trigger?: AdrSdsTrigger | '';
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface AdrManualSendPayload {
  customer_id: string;
  product_id: string;
  revision_id?: string | null;
  language?: AdrLanguage | null;
}

// --- Drivers and vehicles ---

export interface AdrDriverCertificate {
  id: string;
  employee_id: string | null;
  driver_name: string;
  cfp_adr_number: string;
  cfp_adr_classes: string[];
  cfp_adr_expiry_date: string;
  is_expired: boolean;
}

export type AdrDriverPayload = Pick<
  AdrDriverCertificate,
  'driver_name' | 'cfp_adr_number' | 'cfp_adr_classes' | 'cfp_adr_expiry_date'
>;

export interface AdrVehicleProfile {
  id: string;
  fleet_vehicle_id: string | null;
  license_plate: string;
  has_orange_plates: boolean;
  has_adr_equipment_kit: boolean;
  adr_vehicle_certificate_expiry: string | null;
  tunnel_permit_category: string | null;
}

export type AdrVehiclePayload = Omit<AdrVehicleProfile, 'id' | 'fleet_vehicle_id'>;

// --- ADR evaluation (simulation and delivery note) ---

export interface AdrCategoryRow {
  category: number;
  multiplier: number | null;
  net_quantity: number;
  points: number;
  lines: number;
}

export interface AdrPoints {
  total_points: number;
  threshold: number;
  requires_full_adr: boolean;
  is_1000_points_exempt: boolean;
  has_category_zero: boolean;
  category_breakdown: AdrCategoryRow[];
  restrictive_tunnel_code: string | null;
  limited_quantity_gross_kg: number;
  limited_quantity_limit_exceeded: boolean;
}

/** One cell of the ADR 7.5.2 mixed loading table: `allowed`, `prohibited` or `conditional_segregation`. */
export interface AdrMixedLoadingRule {
  id: string;
  class_a: string;
  class_b: string;
  rule: string;
}

export interface AdrMixedViolation {
  line_a: string;
  line_b: string;
  class_a: string;
  class_b: string;
  rule: string;
  reason_code: string;
  source: string;
  reason: string;
}

export interface AdrMixedLoading {
  has_prohibited: boolean;
  has_conditional: boolean;
  violations: AdrMixedViolation[];
}

export interface AdrCheck {
  checked: boolean;
  valid: boolean | null;
  certificate_id?: string | null;
  vehicle_profile_id?: string | null;
}

export interface AdrEvaluationLine {
  key: string;
  product_id: string | null;
  un_number: string;
  hazard_class: string;
  labels: string[];
  packing_group: string | null;
  transport_category: number;
  tunnel_code: string | null;
  net_quantity: number;
  quantity_basis: AdrQuantityBasis;
  is_limited_quantity: boolean;
  is_excepted_quantity: boolean;
  official_description: string;
}

export interface AdrWarning {
  code: string;
  severity: AdrSeverity;
  text: string;
  context: Record<string, unknown>;
}

export interface AdrRequirement {
  code: string;
  text: string;
}

export interface AdrEvaluation {
  language: AdrLanguage;
  points: AdrPoints;
  mixed_loading: AdrMixedLoading;
  driver: AdrCheck;
  vehicle: AdrCheck;
  lines: AdrEvaluationLine[];
  statements: string[];
  requirements: AdrRequirement[];
  warnings: AdrWarning[];
  blocked: boolean;
  has_dangerous_goods: boolean;
}

export interface AdrSimulationItem {
  product_id: string;
  quantity: number;
  unit?: string | null;
  description?: string | null;
}

export interface AdrSimulationPayload {
  items: AdrSimulationItem[];
  driver_certificate_id?: string | null;
  vehicle_profile_id?: string | null;
  date?: string | null;
  language?: AdrLanguage | null;
}

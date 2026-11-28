/** Models of the beekeeping and honey production module (Mod 296). Amounts and weights travel as decimal strings. */

export interface BeEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface BeProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number>;
}

export type BeCountry = 'IT' | 'CH';
export type BeApiaryType = 'stationary' | 'nomadic';
export type BeHiveType = 'dadant_blatt' | 'langstroth' | 'top_bar' | 'nucleus' | 'mating_nucleus';
export type BeHiveOrigin = 'swarm_capture' | 'split' | 'purchase';
export type BeHiveStatus = 'active' | 'orphaned' | 'queenless_cell' | 'united' | 'dead' | 'sold';
export type BeQueenStatus = 'present_laying' | 'virgin' | 'supersedure' | 'missing';
export type BeGeneticLine = 'ligustica' | 'carnica' | 'buckfast' | 'mellifera' | 'hybrid';
export type BeQueenColor = 'white' | 'yellow' | 'red' | 'green' | 'blue';
export type BeBotanicalOrigin =
  | 'acacia'
  | 'chestnut'
  | 'linden'
  | 'alpine_rhododendron'
  | 'wildflower'
  | 'citrus'
  | 'sulla'
  | 'eucalyptus'
  | 'honeydew';
export type BeTreatmentProduct =
  | 'oxalic_acid_sublimated'
  | 'oxalic_acid_trickled'
  | 'thymol'
  | 'formic_acid'
  | 'amitraz'
  | 'flumethrin'
  | 'tau_fluvalinate'
  | 'brood_interruption';
export type BeMovementKind = 'nomadism' | 'sale' | 'purchase';
export type BeMovementSubject = 'hives' | 'swarms' | 'nuclei' | 'queens';
export type BeMovementStatus = 'planned' | 'in_transit' | 'completed' | 'cancelled';
export type BeTaxRegime = 'special_agricultural' | 'exemption' | 'ordinary' | 'standard';
export type BeProductKind =
  'honey' | 'beeswax' | 'propolis' | 'royal_jelly' | 'live_bees' | 'non_food';
export type BeSaleChannel = 'direct' | 'wholesale';
export type BeFeedingType = 'syrup' | 'candy';
export type BeVarroaCountType = 'natural' | 'post_treatment';
export type BeAlertCode = 'swarming_risk' | 'queenless' | 'weak_colony' | 'old_queen';
export type BeQualityStatus = 'ok' | 'warning' | 'critical' | 'unknown';

export const BE_COUNTRIES: readonly BeCountry[] = ['IT', 'CH'];
export const BE_HIVE_TYPES: readonly BeHiveType[] = [
  'dadant_blatt',
  'langstroth',
  'top_bar',
  'nucleus',
  'mating_nucleus',
];
export const BE_HIVE_ORIGINS: readonly BeHiveOrigin[] = ['swarm_capture', 'split', 'purchase'];
export const BE_HIVE_STATUSES: readonly BeHiveStatus[] = [
  'active',
  'orphaned',
  'queenless_cell',
  'united',
  'dead',
  'sold',
];
export const BE_QUEEN_STATUSES: readonly BeQueenStatus[] = [
  'present_laying',
  'virgin',
  'supersedure',
  'missing',
];
export const BE_GENETIC_LINES: readonly BeGeneticLine[] = [
  'ligustica',
  'carnica',
  'buckfast',
  'mellifera',
  'hybrid',
];
export const BE_BOTANICAL_ORIGINS: readonly BeBotanicalOrigin[] = [
  'acacia',
  'chestnut',
  'linden',
  'alpine_rhododendron',
  'wildflower',
  'citrus',
  'sulla',
  'eucalyptus',
  'honeydew',
];
export const BE_TREATMENT_PRODUCTS: readonly BeTreatmentProduct[] = [
  'oxalic_acid_sublimated',
  'oxalic_acid_trickled',
  'thymol',
  'formic_acid',
  'amitraz',
  'flumethrin',
  'tau_fluvalinate',
  'brood_interruption',
];
export const BE_MOVEMENT_KINDS: readonly BeMovementKind[] = ['nomadism', 'sale', 'purchase'];
export const BE_MOVEMENT_SUBJECTS: readonly BeMovementSubject[] = [
  'hives',
  'swarms',
  'nuclei',
  'queens',
];
export const BE_PRODUCT_KINDS: readonly BeProductKind[] = [
  'honey',
  'beeswax',
  'propolis',
  'royal_jelly',
  'live_bees',
  'non_food',
];
export const BE_JAR_FORMATS: readonly number[] = [250, 500, 1000];

export interface BeLookups {
  countries: BeCountry[];
  apiary_types: BeApiaryType[];
  hive_types: BeHiveType[];
  hive_origins: BeHiveOrigin[];
  hive_statuses: BeHiveStatus[];
  queen_statuses: BeQueenStatus[];
  genetic_lines: BeGeneticLine[];
  botanical_origins: BeBotanicalOrigin[];
  treatment_products: { value: BeTreatmentProduct; substance: string; withdrawal_days: number }[];
  movement_kinds: BeMovementKind[];
  movement_subjects: BeMovementSubject[];
  movement_statuses: BeMovementStatus[];
  product_kinds: BeProductKind[];
  sale_channels: BeSaleChannel[];
  tax_regimes: BeTaxRegime[];
  feeding_types: BeFeedingType[];
  varroa_count_types: BeVarroaCountType[];
  queen_colors: Record<string, BeQueenColor>;
  jar_formats_g: number[];
  parameters: {
    foraging_radius_m: number;
    moisture_warning: number;
    moisture_limit: number;
    hmf_warning: number;
    hmf_limit: number;
    best_before_months: number;
    census: Record<string, { start: string; end: string }>;
    ch_reduced_rate: number;
    ch_standard_rate: number;
  };
}

export interface BeDashboard {
  apiaries: number;
  hives: number;
  nuclei: number;
  orphaned_hives: number;
  active_withdrawals: number;
  batches_in_maturation: number;
}

export interface BeApiary {
  id: string;
  code: string;
  name: string;
  country: BeCountry;
  municipality: string | null;
  province_canton: string | null;
  registry_code: string | null;
  apiary_type: BeApiaryType;
  latitude: number | null;
  longitude: number | null;
  altitude_m: number | null;
  foraging_radius_m: number;
  flora_notes: string | null;
  blooming_calendar: string | null;
  weather_notes: string | null;
  is_active: boolean;
  hives_count?: number;
}

export interface BeApiaryPayload {
  code: string;
  name: string;
  country: BeCountry;
  municipality: string | null;
  province_canton: string | null;
  registry_code: string | null;
  apiary_type: BeApiaryType;
  latitude: number | null;
  longitude: number | null;
  altitude_m: number | null;
  foraging_radius_m: number;
  flora_notes: string | null;
  blooming_calendar: string | null;
  is_active: boolean;
}

export interface BeMapApiary {
  id: string;
  code: string;
  name: string;
  country: BeCountry;
  apiary_type: BeApiaryType;
  latitude: number | null;
  longitude: number | null;
  foraging_radius_m: number;
  hive_count: number;
  locked_hives: number;
  overlap_count: number;
}

export interface BeOverlap {
  apiary_id: string;
  other_apiary_id: string;
  distance_m: number;
  overlap_percent: number;
}

export interface BeMapData {
  apiaries: BeMapApiary[];
  overlaps: BeOverlap[];
}

export interface BeWithdrawalLock {
  until: string;
  product: string;
  days_left: number;
}

export interface BeApiaryLock {
  hive_id: string;
  hive_code: string;
  until: string;
  product: string;
  days_left: number;
}

export interface BeHive {
  id: string;
  apiary_id: string;
  code: string;
  qr_token: string;
  hive_type: BeHiveType;
  origin: BeHiveOrigin;
  status: BeHiveStatus;
  is_nucleus: boolean;
  queen_year: number | null;
  queen_marking_color: BeQueenColor | null;
  queen_clipped: boolean;
  queen_genetic_line: BeGeneticLine | null;
  queen_breeder: string | null;
  queen_pedigree_ref: string | null;
  queen_status: BeQueenStatus;
  brood_frames: number;
  store_frames: number;
  supers_count: number;
  strength_score: number;
  temperament: string | null;
  installed_on: string | null;
  notes: string | null;
  apiary?: { id: string; code: string; name: string };
  withdrawal_lock: BeWithdrawalLock | null;
  alerts: BeAlertCode[];
}

export interface BeHivePayload {
  apiary_id: string;
  code: string;
  hive_type: BeHiveType;
  origin: BeHiveOrigin;
  status: BeHiveStatus;
  queen_year: number | null;
  queen_clipped: boolean;
  queen_genetic_line: BeGeneticLine | null;
  queen_breeder: string | null;
  queen_pedigree_ref: string | null;
  queen_status: BeQueenStatus;
  brood_frames: number;
  store_frames: number;
  supers_count: number;
  strength_score: number;
  temperament: string | null;
  installed_on: string | null;
  notes: string | null;
}

export interface BeInspection {
  id: string;
  hive_id: string;
  apiary_id: string;
  inspected_at: string;
  weather: string | null;
  temperature_c: string | null;
  queen_seen: boolean;
  eggs_present: boolean;
  larvae_present: boolean;
  capped_brood_present: boolean;
  brood_frames: number;
  store_frames: number;
  supers_added: number;
  supers_removed: number;
  swarm_cells_found: number;
  swarm_cells_destroyed: number;
  feeding_type: BeFeedingType | null;
  feeding_kg: string | null;
  strength_score: number | null;
  observations: string | null;
  alerts: BeAlertCode[];
}

export interface BeInspectionPayload {
  apiary_id?: string;
  hive_ids?: string[];
  weather: string | null;
  temperature_c: number | null;
  queen_seen: boolean;
  eggs_present: boolean;
  larvae_present: boolean;
  capped_brood_present: boolean;
  brood_frames: number;
  store_frames: number;
  supers_added: number;
  supers_removed: number;
  swarm_cells_found: number;
  swarm_cells_destroyed: number;
  feeding_type: BeFeedingType | null;
  feeding_kg: number | null;
  strength_score: number | null;
  observations: string | null;
}

export interface BeTreatment {
  id: string;
  apiary_id: string;
  whole_apiary: boolean;
  treatment_date: string;
  treatment_end_date: string | null;
  product: BeTreatmentProduct;
  active_substance: string;
  commercial_name: string | null;
  drug_batch: string | null;
  prescription_ref: string | null;
  veterinarian: string | null;
  dosage: string | null;
  application_method: string | null;
  withdrawal_days: number;
  withdrawal_end_date: string;
  withdrawal_active: boolean;
  notes: string | null;
  hive_ids?: string[];
  apiary?: { id: string; code: string; name: string };
}

export interface BeTreatmentPayload {
  apiary_id: string;
  whole_apiary: boolean;
  hive_ids: string[];
  treatment_date: string;
  product: BeTreatmentProduct;
  commercial_name: string | null;
  drug_batch: string | null;
  prescription_ref: string | null;
  veterinarian: string | null;
  dosage: string | null;
  application_method: string | null;
  withdrawal_days: number | null;
  notes: string | null;
}

export interface BeVarroaCount {
  id: string;
  hive_id: string;
  treatment_id: string | null;
  counted_on: string;
  count_type: BeVarroaCountType;
  mites_per_day: string;
}

export interface BeVarroaCountPayload {
  hive_id: string;
  treatment_id: string | null;
  counted_on: string;
  count_type: BeVarroaCountType;
  mites_per_day: number;
}

export interface BeMovement {
  id: string;
  document_number: string;
  kind: BeMovementKind;
  origin_apiary_id: string;
  destination_apiary_id: string | null;
  destination_label: string | null;
  destination_registry_code: string | null;
  counterpart: string | null;
  target_flora: BeBotanicalOrigin | null;
  subject: BeMovementSubject;
  quantity: number;
  vehicle_plate: string | null;
  departure_date: string;
  arrival_date: string | null;
  return_date: string | null;
  status: BeMovementStatus;
  notes: string | null;
}

export interface BeMovementPayload {
  kind: BeMovementKind;
  origin_apiary_id: string;
  destination_apiary_id: string | null;
  destination_label: string | null;
  destination_registry_code: string | null;
  counterpart: string | null;
  target_flora: BeBotanicalOrigin | null;
  subject: BeMovementSubject;
  quantity: number;
  vehicle_plate: string | null;
  departure_date: string;
  return_date: string | null;
  notes: string | null;
}

export interface BeCensusApiary {
  apiary_id: string;
  code: string;
  name: string;
  registry_code: string | null;
  municipality: string | null;
  province_canton: string | null;
  apiary_type: BeApiaryType;
  hives: number;
  nuclei: number;
}

export interface BeCensus {
  id: string;
  census_year: number;
  country: BeCountry;
  status: 'draft' | 'submitted';
  window_start: string;
  window_end: string;
  total_hives: number;
  total_nuclei: number;
  snapshot: BeCensusApiary[];
  generated_at: string;
  submitted_at: string | null;
  submission_reference: string | null;
  in_window: boolean;
}

export interface BeIntake {
  id: string;
  apiary_id: string;
  extraction_batch_id: string | null;
  harvested_on: string;
  botanical_origin: BeBotanicalOrigin;
  supers_count: number;
  gross_weight_kg: string;
  net_weight_kg: string;
  notes: string | null;
}

export interface BeIntakePayload {
  apiary_id: string;
  harvested_on: string;
  botanical_origin: BeBotanicalOrigin;
  supers_count: number;
  gross_weight_kg: number;
  net_weight_kg: number;
  notes: string | null;
}

export interface BeJarringRun {
  id: string;
  extraction_batch_id: string;
  jar_lot_code: string;
  jarred_on: string;
  jar_format_g: number;
  jars_count: number;
  net_kg: string;
  best_before: string;
  origin_country: BeCountry;
  warehouse_id: string | null;
  stock_movements: string[];
}

export interface BeBatch {
  id: string;
  lot_code: string;
  extracted_on: string;
  botanical_origin: BeBotanicalOrigin;
  extracted_kg: string;
  hives_harvested: number;
  yield_per_hive_kg: number | null;
  tank_code: string | null;
  decanted_on: string | null;
  moisture_pct: string | null;
  hmf_mg_kg: string | null;
  moisture_status: BeQualityStatus;
  hmf_status: BeQualityStatus;
  quality_warnings: string[];
  is_marketable: boolean;
  organoleptic_notes: string | null;
  process_notes: string | null;
  jarred_kg?: number;
  intakes?: BeIntake[];
  jarring_runs?: BeJarringRun[];
}

export interface BeBatchPayload {
  intake_ids: string[];
  extracted_on: string;
  botanical_origin: BeBotanicalOrigin | null;
  extracted_kg: number | null;
  hives_harvested: number | null;
  tank_code: string | null;
  process_notes: string | null;
}

export interface BeAnalysisPayload {
  tank_code: string | null;
  decanted_on: string | null;
  moisture_pct: number | null;
  hmf_mg_kg: number | null;
  organoleptic_notes: string | null;
}

export interface BeJarringPayload {
  jarred_on: string;
  jar_format_g: number;
  jars_count: number;
  origin_country: BeCountry | null;
  warehouse_id: string | null;
  jar_product_id: string | null;
  cap_product_id: string | null;
  label_product_id: string | null;
}

export interface BeTraceApiary {
  id: string;
  code: string;
  name: string;
  registry_code?: string | null;
}

export interface BeTraceTreatment {
  id: string;
  product: BeTreatmentProduct;
  treatment_date: string;
  withdrawal_end_date: string;
  drug_batch: string | null;
  withdrawal_respected: boolean;
}

export interface BeTraceIntake {
  id: string;
  harvested_on: string;
  botanical_origin: BeBotanicalOrigin;
  supers_count: number;
  net_weight_kg: string;
  apiary: BeTraceApiary | null;
  last_treatments?: BeTraceTreatment[];
}

export interface BeTraceJarLot {
  id: string;
  jar_lot_code: string;
  jarred_on: string;
  jar_format_g: number;
  jars_count: number;
  best_before: string;
  origin_country: BeCountry;
}

export interface BeTraceBatch {
  id: string;
  lot_code: string;
  extracted_on: string;
  botanical_origin: BeBotanicalOrigin;
  extracted_kg: string;
  tank_code: string | null;
  moisture_pct: string | null;
  hmf_mg_kg: string | null;
  quality_warnings: string[];
  intakes: BeTraceIntake[];
  jar_lots: BeTraceJarLot[];
}

export interface BeTrace {
  direction: 'forward' | 'backward';
  apiary?: BeTraceApiary;
  intake?: BeTraceIntake;
  jar_lot?: BeTraceJarLot;
  batch?: BeTraceBatch;
  batches?: BeTraceBatch[];
}

export interface BeTaxProfile {
  country: BeCountry;
  regime: BeTaxRegime;
  compensation_overrides: Record<string, number>;
  annual_turnover: string;
  compensation_defaults: Record<string, number>;
}

export interface BeTaxProfilePayload {
  country: BeCountry;
  regime: BeTaxRegime;
  annual_turnover: number | null;
  compensation_overrides: Record<string, number> | null;
}

export interface BeTaxQuotePayload {
  country: BeCountry;
  product_kind: BeProductKind;
  sale_channel: BeSaleChannel;
  net_amount: number;
}

export interface BeTaxQuote {
  country: BeCountry;
  regime: BeTaxRegime;
  kind: BeProductKind;
  channel: BeSaleChannel;
  rate: number;
  net: number;
  vat: number;
  gross: number;
  input_vat_deductible: boolean;
  notes: string[];
}

/** Swimming pools, wellness centers and water treatment (Mod 362): contract of the `/api/v1/verticals/pool-wellness` endpoints. */

// --- Enumerations (string values of the API; labels are the dictionary texts `POOL.V.<VALUE>`) ---

export const PW_INSTALLATION_TYPES = [
  'RESIDENTIAL_POOL',
  'CONDOMINIUM_POOL',
  'PUBLIC_HOTEL_POOL',
  'ORNAMENTAL_FOUNTAIN',
  'SPA_WELLNESS',
  'WATER_TREATMENT_PLANT',
] as const;
export type PwInstallationType = (typeof PW_INSTALLATION_TYPES)[number];

export const PW_LINING_TYPES = [
  'REINFORCED_PVC',
  'TILES_MOSAIC',
  'FIBERGLASS',
  'PAINTED_CONCRETE',
  'STAINLESS_STEEL',
] as const;
export type PwLiningType = (typeof PW_LINING_TYPES)[number];

export const PW_CIRCULATION_TYPES = ['SKIMMER', 'INFINITY_OVERFLOW_WITH_BALANCE_TANK'] as const;
export type PwCirculationType = (typeof PW_CIRCULATION_TYPES)[number];

export const PW_FILTER_MEDIA = [
  'QUARTZ_SAND',
  'ACTIVATED_GLASS_AFM',
  'CARTRIDGE',
  'DIATOMACEOUS_EARTH',
] as const;
export type PwFilterMedia = (typeof PW_FILTER_MEDIA)[number];

export const PW_DISINFECTION_SYSTEMS = [
  'LIQUID_CHLORINE',
  'TRICHLOR_TABLETS',
  'SALT_ELECTROLYSIS',
  'ACTIVE_OXYGEN',
  'UV_C_LAMP',
  'OZONE',
  'BROMINE',
] as const;
export type PwDisinfectionSystem = (typeof PW_DISINFECTION_SYSTEMS)[number];

export const PW_STANDARD_PROFILES = [
  'NONE_PRIVATE',
  'UNI_10637_CLASS_A',
  'UNI_10637_CLASS_B',
  'UNI_10637_CLASS_C',
  'SIA_385_9',
] as const;
export type PwStandardProfile = (typeof PW_STANDARD_PROFILES)[number];

export const PW_SPA_FEATURES = [
  'SAUNA',
  'STEAM_ROOM',
  'WHIRLPOOL',
  'WATER_SOFTENER',
  'REVERSE_OSMOSIS',
  'POTABILIZATION',
] as const;
export type PwSpaFeature = (typeof PW_SPA_FEATURES)[number];

export const PW_ASSET_TYPES = [
  'PUMP',
  'DOSING_CONTROLLER',
  'ELECTROLYSIS_CELL',
  'UV_LAMP',
  'HEAT_EXCHANGER',
  'SENSOR',
  'FILTER',
  'HEAT_PUMP',
  'OTHER',
] as const;
export type PwAssetType = (typeof PW_ASSET_TYPES)[number];

export const PW_CONTRACT_TYPES = ['FIXED_ALL_INCLUSIVE', 'BASE_PLUS_USAGE'] as const;
export type PwContractType = (typeof PW_CONTRACT_TYPES)[number];

export const PW_CONTRACT_TIERS = ['BASIC', 'STANDARD', 'PREMIUM'] as const;
export type PwContractTier = (typeof PW_CONTRACT_TIERS)[number];

export const PW_CONTRACT_STATUSES = ['DRAFT', 'ACTIVE', 'EXPIRED', 'CANCELLED'] as const;
export type PwContractStatus = (typeof PW_CONTRACT_STATUSES)[number];

export const PW_VISIT_FREQUENCIES = ['WEEKLY', 'BIWEEKLY'] as const;
export type PwVisitFrequency = (typeof PW_VISIT_FREQUENCIES)[number];

export const PW_VISIT_TYPES = [
  'OPENING',
  'WEEKLY',
  'BIWEEKLY',
  'WINTERIZING',
  'SHOCK',
  'EXTRA',
] as const;
export type PwVisitType = (typeof PW_VISIT_TYPES)[number];

export const PW_VISIT_STATUSES = ['PLANNED', 'COMPLETED', 'CANCELLED'] as const;
export type PwVisitStatus = (typeof PW_VISIT_STATUSES)[number];

export const PW_WATER_BALANCE_STATES = ['CORROSIVE', 'BALANCED', 'SCALE_FORMING'] as const;
export type PwWaterBalanceState = (typeof PW_WATER_BALANCE_STATES)[number];

export const PW_COMPLIANCE_STATUSES = ['COMPLIANT', 'WARNING', 'NON_COMPLIANT_CRITICAL'] as const;
export type PwComplianceStatus = (typeof PW_COMPLIANCE_STATUSES)[number];

export const PW_READING_SOURCES = ['MANUAL', 'PHOTOMETER', 'TELEMETRY'] as const;
export type PwReadingSource = (typeof PW_READING_SOURCES)[number];

export const PW_REGISTER_ENTRY_TYPES = [
  'WATER_TEST',
  'FILTER_BACKWASH',
  'WATER_MAKEUP',
  'BALANCE_TANK_SANITIZATION',
  'CORRECTIVE_ACTION',
  'INSPECTION',
] as const;
export type PwRegisterEntryType = (typeof PW_REGISTER_ENTRY_TYPES)[number];

/** Entry types the operator can add by hand: the water tests come from the chemistry logs. */
export type PwManualEntryType = Exclude<PwRegisterEntryType, 'WATER_TEST'>;

export const PW_DOSING_TARGETS = [
  'PH_DOWN',
  'PH_UP',
  'FREE_CHLORINE_UP',
  'SHOCK_CHLORINATION',
  'TAC_UP',
  'CALCIUM_UP',
  'FLOCCULANT',
  'ALGAECIDE',
] as const;
export type PwDosingTarget = (typeof PW_DOSING_TARGETS)[number];

export const PW_CALCULATION_MODES = ['PER_DELTA', 'ACTIVE_CONTENT', 'FIXED'] as const;
export type PwCalculationMode = (typeof PW_CALCULATION_MODES)[number];

export const PW_PHOTO_KINDS = ['BEFORE', 'AFTER'] as const;
export type PwPhotoKind = (typeof PW_PHOTO_KINDS)[number];

export const PW_BILLING_STATUSES = ['INCLUDED', 'PENDING_INVOICE', 'INVOICED'] as const;
export type PwBillingStatus = (typeof PW_BILLING_STATUSES)[number];

export const PW_CAMPAIGN_TYPES = ['OPENING', 'WINTERIZING', 'WEEKLY_ROUTE'] as const;
export type PwCampaignType = (typeof PW_CAMPAIGN_TYPES)[number];

export const PW_COUNTRIES = ['IT', 'CH'] as const;
export type PwCountry = (typeof PW_COUNTRIES)[number];

export const PW_CURRENCIES = ['EUR', 'CHF'] as const;
export type PwCurrency = (typeof PW_CURRENCIES)[number];

export const PW_DOSING_UNITS = ['G', 'ML'] as const;
export type PwDosingUnit = (typeof PW_DOSING_UNITS)[number];

export const PW_DISPLAY_UNITS = ['g', 'kg', 'ml', 'l'] as const;
export type PwDisplayUnit = (typeof PW_DISPLAY_UNITS)[number];

export const PW_CONSUMABLE_UNITS = ['G', 'ML', 'KG', 'L', 'PCS'] as const;
export type PwConsumableUnit = (typeof PW_CONSUMABLE_UNITS)[number];

export const PW_INVOICE_CHANNELS = ['FATTURAPA', 'QR_BILL'] as const;
export type PwInvoiceChannel = (typeof PW_INVOICE_CHANNELS)[number];

export const PW_INGEST_DEVICES = ['POOLLAB', 'LOVIBOND', 'CONTROLLER'] as const;
export type PwIngestDevice = (typeof PW_INGEST_DEVICES)[number];

export const PW_ENTRY_ORIGINS = ['CHEMISTRY_LOG', 'ENTRY'] as const;
export type PwEntryOrigin = (typeof PW_ENTRY_ORIGINS)[number];

export const PW_SEVERITIES = ['WARNING', 'CRITICAL'] as const;
export type PwSeverity = (typeof PW_SEVERITIES)[number];

export const PW_CHECKLIST_KINDS = [
  'OPENING',
  'WEEKLY',
  'BIWEEKLY',
  'WINTERIZING',
  'SHOCK',
  'EXTRA',
] as const;
export type PwChecklistKind = (typeof PW_CHECKLIST_KINDS)[number];

/** Keys of the readings object, in the order the calculator shows them (`POOL.PARAM.<key>`). */
export const PW_PARAMETER_KEYS = [
  'ph',
  'free_chlorine_mg_l',
  'total_chlorine_mg_l',
  'combined_chlorine_mg_l',
  'cyanuric_acid_mg_l',
  'total_alkalinity_tac_mg_l',
  'calcium_hardness_th_mg_l',
  'redox_potential_mv',
  'salinity_g_l',
  'tds_mg_l',
  'water_temperature_celsius',
  'ambient_temperature_celsius',
] as const;
export type PwParameterKey = (typeof PW_PARAMETER_KEYS)[number];

/** The readings the operator types: the combined chlorine is computed by the API (total minus free) and never sent. */
export type PwInputParameterKey = Exclude<PwParameterKey, 'combined_chlorine_mg_l'>;

export interface PwEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PwPageMeta;
}

export interface PwPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** RFC 7807 refusal: the `code` names the cause (`POOL.ERR.<code>`), `message` is localised by the API. */
export interface PwProblem {
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Dictionary ---

export interface PwParameterDefinition {
  key: PwParameterKey;
  unit: string;
  decimals: number;
}

export interface PwStandardRange {
  min: number | null;
  max: number | null;
  ideal_min: number | null;
  ideal_max: number | null;
  critical_min: number | null;
  critical_max: number | null;
}

export interface PwStandardDefinition {
  region: PwCountry | null;
  ranges: Partial<Record<PwParameterKey, PwStandardRange>>;
}

export interface PwChemicalDefinition {
  code: string;
  target: PwDosingTarget;
  default_unit: PwDosingUnit;
  concentration_percent: number | null;
}

export interface PwCatalogs {
  installation_types: PwInstallationType[];
  lining_types: PwLiningType[];
  circulation_types: PwCirculationType[];
  filter_media: PwFilterMedia[];
  disinfection_systems: PwDisinfectionSystem[];
  standard_profiles: PwStandardProfile[];
  spa_features: PwSpaFeature[];
  asset_types: PwAssetType[];
  contract_types: PwContractType[];
  contract_tiers: PwContractTier[];
  contract_statuses: PwContractStatus[];
  visit_frequencies: PwVisitFrequency[];
  visit_types: PwVisitType[];
  visit_statuses: PwVisitStatus[];
  water_balance_states: PwWaterBalanceState[];
  compliance_statuses: PwComplianceStatus[];
  reading_sources: PwReadingSource[];
  register_entry_types: PwRegisterEntryType[];
  dosing_targets: PwDosingTarget[];
  calculation_modes: PwCalculationMode[];
  photo_kinds: PwPhotoKind[];
  billing_statuses: PwBillingStatus[];
  campaign_types: PwCampaignType[];
  parameters: PwParameterDefinition[];
  standards: Record<string, PwStandardDefinition>;
  chemicals: PwChemicalDefinition[];
  checklists: Record<string, string[]>;
}

export interface PwDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: PwCatalogs;
}

// --- Installations ---

export interface PwDosingControllerMetadata {
  controller_model?: string | null;
  redox_probe?: string | null;
  ph_probe?: string | null;
  amperometric_probe?: string | null;
  telemetry_endpoint?: string | null;
}

export interface PwLastLog {
  logged_at: string;
  compliance_status: PwComplianceStatus;
  lsi_state: PwWaterBalanceState | null;
}

export interface PwInstallation {
  id: string;
  code: string | null;
  name: string;
  installation_type: PwInstallationType;
  customer_id: string | null;
  customer_name: string | null;
  address_line: string | null;
  postal_code: string | null;
  municipality: string | null;
  province_or_canton: string | null;
  country: PwCountry;
  zone: string | null;
  latitude: number | null;
  longitude: number | null;
  default_technician_id: string | null;
  crew_label: string | null;
  volume_cubic_meters: number;
  surface_square_meters: number | null;
  min_depth_m: number | null;
  max_depth_m: number | null;
  target_water_temperature_celsius: number | null;
  lining_type: PwLiningType | null;
  circulation_type: PwCirculationType | null;
  spa_features: PwSpaFeature[];
  filter_diameter_mm: number | null;
  filter_media: PwFilterMedia | null;
  filter_media_replacement_due: string | null;
  pump_flow_rate_m3h: number | null;
  turnover_hours: number | null;
  disinfection_system: PwDisinfectionSystem | null;
  has_heat_pump: boolean;
  has_winter_cover: boolean;
  has_dosing_control_unit: boolean;
  dosing_controller_metadata: PwDosingControllerMetadata | null;
  standard_profile: PwStandardProfile;
  is_active: boolean;
  notes: string | null;
  assets_count: number;
  last_log: PwLastLog | null;
  created_at: string;
}

/** Read-only fields of the installation are left out of the write payload. */
export type PwInstallationReadOnlyField =
  'id' | 'customer_name' | 'turnover_hours' | 'assets_count' | 'last_log' | 'created_at';

export type PwInstallationPayload = Pick<
  PwInstallation,
  'name' | 'installation_type' | 'country' | 'volume_cubic_meters' | 'standard_profile'
> &
  Partial<Omit<PwInstallation, PwInstallationReadOnlyField>>;

export interface PwInstallationFilters {
  search?: string;
  installation_type?: PwInstallationType | '';
  zone?: string;
  standard_profile?: PwStandardProfile | '';
  /** 1 or 0: a query string boolean the API validates with the Laravel boolean rule. */
  is_active?: 0 | 1 | '';
  per_page?: number;
  page?: number;
}

// --- Technical room assets ---

export interface PwAsset {
  id: string;
  installation_id: string;
  asset_type: PwAssetType;
  name: string;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  installed_on: string | null;
  warranty_expires_on: string | null;
  maintenance_interval_months: number | null;
  next_maintenance_due: string | null;
  replacement_interval_months: number | null;
  replacement_due_on: string | null;
  notes: string | null;
  warranty_active: boolean;
  maintenance_overdue: boolean;
}

export type PwAssetPayload = Pick<PwAsset, 'asset_type' | 'name'> &
  Partial<Omit<PwAsset, 'id' | 'installation_id' | 'warranty_active' | 'maintenance_overdue'>>;

// --- Contracts ---

export interface PwContract {
  id: string;
  number: string;
  installation_id: string;
  installation_name: string | null;
  customer_id: string | null;
  contract_type: PwContractType;
  contract_tier: PwContractTier;
  status: PwContractStatus;
  season_year: number;
  starts_on: string;
  ends_on: string;
  price_net: number;
  vat_rate: number;
  currency: PwCurrency;
  includes_opening: boolean;
  includes_winterizing: boolean;
  weekly_visits_count: number;
  visit_frequency: PwVisitFrequency;
  shock_treatments_included: number;
  chemicals_included: boolean;
  bills_extra_consumables: boolean;
  notes: string | null;
  visits_planned: number;
  visits_completed: number;
}

export type PwContractPayload = Omit<
  PwContract,
  'id' | 'number' | 'installation_name' | 'visits_planned' | 'visits_completed' | 'customer_id'
> & { customer_id?: string | null };

export interface PwContractFilters {
  status?: PwContractStatus | '';
  installation_id?: string;
  contract_tier?: PwContractTier | '';
  season_year?: number | '';
}

// --- Dosing rules ---

export interface PwDosingRule {
  id: string;
  code: string;
  chemical_code: string;
  product_id: string | null;
  product_name: string | null;
  concentration_percent: number | null;
  target: PwDosingTarget;
  calculation_mode: PwCalculationMode;
  amount_per_m3: number;
  per_delta: number;
  unit: PwDosingUnit;
  is_active: boolean;
  is_global: boolean;
}

export type PwDosingRulePayload = Omit<PwDosingRule, 'id' | 'is_global'>;

// --- Water chemistry ---

export type PwReadings = Partial<Record<PwParameterKey, number | null>>;

/** What the operator types in the calculator (no computed combined chlorine). */
export type PwReadingsInput = Partial<Record<PwInputParameterKey, number | null>>;

export interface PwLsiFactors {
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface PwLsi {
  value: number | null;
  ph_saturation: number | null;
  state: PwWaterBalanceState | null;
  factors: PwLsiFactors | null;
}

export interface PwParameterCompliance {
  key: PwParameterKey;
  value: number | null;
  unit: string;
  status: PwComplianceStatus;
  min: number | null;
  max: number | null;
  ideal_min: number | null;
  ideal_max: number | null;
}

export interface PwCompliance {
  status: PwComplianceStatus;
  parameters: PwParameterCompliance[];
}

export interface PwCorrectiveAction {
  code: string;
  severity: PwSeverity;
  params: Record<string, string | number | null>;
}

export interface PwDosingParams {
  amount: number;
  unit: string;
  from: number | null;
  to: number | null;
  volume: number;
  delta: number | null;
}

export interface PwDosingPrescription {
  rule_id: string;
  chemical_code: string;
  product_id: string | null;
  product_name: string | null;
  target: PwDosingTarget;
  calculation_mode: PwCalculationMode;
  delta: number | null;
  amount: number;
  unit: PwDosingUnit;
  display_amount: number;
  display_unit: PwDisplayUnit;
  instruction_key: string;
  params: PwDosingParams;
}

export interface PwEvaluation {
  volume_cubic_meters: number;
  standard_profile: PwStandardProfile;
  disinfection_system: PwDisinfectionSystem | null;
  readings: PwReadings;
  tds_estimated: boolean;
  lsi: PwLsi;
  compliance: PwCompliance;
  corrective_actions: PwCorrectiveAction[];
  dosing: PwDosingPrescription[];
}

export interface PwEvaluatePayload {
  installation_id?: string;
  volume_cubic_meters?: number;
  standard_profile?: PwStandardProfile;
  disinfection_system?: PwDisinfectionSystem;
  readings: PwReadingsInput;
}

export interface PwLogPayload extends Omit<PwEvaluatePayload, 'installation_id'> {
  installation_id: string;
  visit_id?: string;
  logged_at?: string;
  source: PwReadingSource;
  device_id?: string;
  notes?: string;
}

export interface PwChemistryLog {
  id: string;
  installation_id: string;
  installation_name: string | null;
  visit_id: string | null;
  logged_at: string;
  source: PwReadingSource;
  device_id: string | null;
  notes: string | null;
  readings: PwReadings;
  lsi: PwLsi;
  compliance_status: PwComplianceStatus;
  evaluation: PwEvaluation | null;
  operator_name: string | null;
}

export interface PwLogFilters {
  installation_id?: string;
  from?: string;
  to?: string;
  compliance_status?: PwComplianceStatus | '';
  per_page?: number;
  page?: number;
}

export interface PwIngestPayload {
  installation_id: string;
  device: PwIngestDevice;
  payload: Record<string, unknown>;
}

// --- Campaigns and routes ---

export interface PwCampaignPayload {
  campaign_type: PwCampaignType;
  from: string;
  to: string;
  zones?: string[];
  postal_codes?: string[];
  technician_ids?: string[];
  crew_label?: string;
  contract_tiers?: PwContractTier[];
  assign_technician_id?: string;
  assign_crew_label?: string;
}

export interface PwCampaignVisit {
  installation_id: string;
  installation_name: string;
  zone: string | null;
  postal_code: string | null;
  municipality: string | null;
  scheduled_date: string;
  visit_type: PwVisitType;
}

export interface PwCampaignSkip {
  installation_id: string;
  installation_name: string;
  reason_code: string;
}

export interface PwCampaignPreview {
  total: number;
  visits: PwCampaignVisit[];
  skipped: PwCampaignSkip[];
}

export interface PwCampaignResult {
  created: number;
  skipped: PwCampaignSkip[];
  zones: { zone: string; visits: number }[];
}

export interface PwWeeklyRoute {
  week_start: string;
  week_end: string;
  totals: { planned: number; completed: number; progress_percent: number };
  zones: { zone: string; planned: number; completed: number; visits: PwVisit[] }[];
}

// --- Visits ---

export interface PwChecklistItem {
  code: string;
  done: boolean;
  note?: string | null;
}

export interface PwPhoto {
  kind: PwPhotoKind;
  path: string;
  captured_at: string | null;
}

export interface PwConsumable {
  id: string;
  description: string;
  chemical_code: string | null;
  product_id: string | null;
  quantity: number;
  unit: PwConsumableUnit;
  unit_price: number | null;
  total_net: number | null;
  from_van_stock: boolean;
  billing_status: PwBillingStatus;
}

export interface PwVisit {
  id: string;
  number: string;
  installation_id: string;
  installation_name: string | null;
  zone: string | null;
  municipality: string | null;
  postal_code: string | null;
  contract_id: string | null;
  visit_type: PwVisitType;
  status: PwVisitStatus;
  scheduled_date: string;
  completed_at: string | null;
  technician_id: string | null;
  technician_name: string | null;
  crew_label: string | null;
  checklist: PwChecklistItem[];
  technician_notes: string | null;
  backwash_performed: boolean;
  water_makeup_m3: number | null;
  photos: PwPhoto[];
  consumables: PwConsumable[];
  chemistry_log: PwChemistryLog | null;
}

export interface PwVisitFilters {
  status?: PwVisitStatus | '';
  visit_type?: PwVisitType | '';
  installation_id?: string;
  from?: string;
  to?: string;
  zone?: string;
  per_page?: number;
  page?: number;
}

export interface PwVisitUpdatePayload {
  scheduled_date?: string;
  technician_id?: string | null;
  crew_label?: string | null;
  status?: 'CANCELLED';
}

export interface PwConsumablePayload {
  product_id?: string;
  chemical_code?: string;
  description: string;
  quantity: number;
  unit: PwConsumableUnit;
  unit_price?: number;
  from_van_stock: boolean;
}

export interface PwPhotoPayload {
  kind: PwPhotoKind;
  /** Base64 data URL (image/jpeg, image/png or image/webp, at most 3 MB). */
  data_url: string;
}

export interface PwVisitCompletePayload {
  completed_at?: string;
  readings?: PwReadingsInput;
  checklist: PwChecklistItem[];
  consumables: PwConsumablePayload[];
  van_warehouse_id?: string;
  photos?: PwPhotoPayload[];
  technician_notes?: string;
  backwash_performed?: boolean;
  water_makeup_m3?: number;
}

export interface PwBillableLine {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number | null;
  total_net: number | null;
  vat_rate: number | null;
  invoice_channel: PwInvoiceChannel;
}

export interface PwVisitCompleteResult {
  visit: PwVisit;
  billable_lines: PwBillableLine[];
  stock_movements: number;
}

export interface PwVisitReport {
  number: string;
  visit_type: PwVisitType;
  scheduled_date: string;
  completed_at: string | null;
  installation: {
    name: string;
    address: string | null;
    volume_cubic_meters: number;
    standard_profile: PwStandardProfile;
  };
  customer_name: string | null;
  technician_name: string | null;
  readings: PwReadings | null;
  lsi: PwLsi | null;
  compliance: PwCompliance | null;
  corrective_actions: PwCorrectiveAction[];
  chemicals_added: { description: string; quantity: number; unit: string }[];
  tasks: { code: string; done: boolean }[];
  photos: { kind: PwPhotoKind; path: string }[];
  notes: string | null;
}

export interface PwPendingBillingLine {
  visit_id: string;
  visit_number: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number | null;
  total_net: number | null;
}

export interface PwPendingBillingGroup {
  customer_id: string | null;
  customer_name: string | null;
  invoice_channel: PwInvoiceChannel;
  lines: PwPendingBillingLine[];
  total_net: number;
}

// --- Dashboard ---

export interface PwDashboard {
  active_contracts: number;
  pending_openings: number;
  pending_winterizations: number;
  non_compliant_count: number;
  installations_total: number;
  non_compliant_installations: {
    installation_id: string;
    installation_name: string;
    compliance_status: PwComplianceStatus;
    logged_at: string;
  }[];
  weekly_route: {
    week_start: string;
    week_end: string;
    planned: number;
    completed: number;
    progress_percent: number;
  };
}

// --- Self-control register ---

export interface PwRegisterFilters {
  installation_id?: string;
  from?: string;
  to?: string;
  standard_profile?: PwStandardProfile | '';
  compliance_status?: PwComplianceStatus | '';
  entry_type?: PwRegisterEntryType | '';
  /** 1 or 0: a query string boolean the API validates with the Laravel boolean rule. */
  out_of_spec_only?: 0 | 1 | '';
  per_page?: number;
  page?: number;
}

export interface PwRegisterEntry {
  id: string;
  entry_type: PwRegisterEntryType;
  recorded_at: string;
  installation_id: string;
  installation_name: string | null;
  standard_profile: PwStandardProfile | null;
  compliance_status: PwComplianceStatus | null;
  readings: PwReadings | null;
  out_of_spec_parameters: string[];
  lsi_state: PwWaterBalanceState | null;
  quantity_m3: number | null;
  notes: string | null;
  corrective_actions: PwCorrectiveAction[];
  operator_name: string | null;
  origin: PwEntryOrigin;
}

export interface PwRegisterSummary {
  entries_total: number;
  out_of_spec_total: number;
  backwash_total: number;
  water_makeup_m3_total: number;
  standard_profile: PwStandardProfile | null;
}

export interface PwRegisterData {
  summary: PwRegisterSummary;
  entries: PwRegisterEntry[];
}

export interface PwRegisterEntryPayload {
  installation_id: string;
  entry_type: PwManualEntryType;
  recorded_at: string;
  quantity_m3?: number;
  notes?: string;
  corrective_action_code?: string;
}

/** Codes of the corrective actions (`POOL.ACTION.<code>`): the register accepts one on a corrective action entry. */
export const PW_CORRECTIVE_ACTION_CODES = [
  'BREAKPOINT_CHLORINATION',
  'PARTIAL_WATER_DILUTION',
  'ADJUST_PH_DOWN',
  'ADJUST_PH_UP',
  'RAISE_FREE_CHLORINE',
  'WAIT_FREE_CHLORINE_DROP',
  'RAISE_TAC',
  'RAISE_CALCIUM',
  'DILUTE_FOR_CALCIUM',
  'CHECK_REDOX_PROBE',
  'CLOSE_TO_BATHERS',
  'CORROSIVE_WATER_ADJUST',
  'SCALE_WATER_ADJUST',
  'CHECK_SALINITY',
  'CHECK_TEMPERATURE',
] as const;
export type PwCorrectiveActionCode = (typeof PW_CORRECTIVE_ACTION_CODES)[number];

/**
 * Nutrition practice vertical (Mod 270): contract of the `/api/v1/nutrition` endpoints (biologist nutritionists, dietitians and medical dietologists,
 * Italy and Switzerland). Decimal values are JSON numbers; dates are ISO strings. Every label of the enumerations comes from the API dictionary
 * (`NUTRITION.V.<ENUM>.<value>`).
 */

// --- Enumerations (string values of the API) ---

export const NU_PRACTITIONER_CATEGORIES = [
  'biologist_nutritionist',
  'dietitian',
  'medical_dietologist',
] as const;
export type NuPractitionerCategory = (typeof NU_PRACTITIONER_CATEGORIES)[number];

export const NU_BIOLOGICAL_SEXES = ['male', 'female'] as const;
export type NuBiologicalSex = (typeof NU_BIOLOGICAL_SEXES)[number];

export const NU_PHYSIOLOGICAL_STATES = [
  'standard',
  'pregnancy_trimester_1',
  'pregnancy_trimester_2',
  'pregnancy_trimester_3',
  'lactation',
  'athlete',
] as const;
export type NuPhysiologicalState = (typeof NU_PHYSIOLOGICAL_STATES)[number];

export const NU_RECORD_STATUSES = ['active', 'paused', 'discharged', 'archived'] as const;
export type NuRecordStatus = (typeof NU_RECORD_STATUSES)[number];

export const NU_VISIT_TYPES = ['initial', 'follow_up'] as const;
export type NuVisitType = (typeof NU_VISIT_TYPES)[number];

export const NU_MEAL_SLOTS = [
  'breakfast',
  'morning_snack',
  'lunch',
  'afternoon_snack',
  'dinner',
  'pre_workout',
  'post_workout',
  'evening_snack',
] as const;
export type NuMealSlot = (typeof NU_MEAL_SLOTS)[number];

export const NU_PLAN_STATUSES = ['draft', 'published', 'archived'] as const;
export type NuPlanStatus = (typeof NU_PLAN_STATUSES)[number];

export const NU_ADHERENCE_STATUSES = ['followed', 'substituted', 'off_plan', 'skipped'] as const;
export type NuAdherenceStatus = (typeof NU_ADHERENCE_STATUSES)[number];

export const NU_REMINDER_CHANNELS = ['whatsapp', 'email', 'both'] as const;
export type NuReminderChannel = (typeof NU_REMINDER_CHANNELS)[number];

export const NU_PACKAGE_STATUSES = ['active', 'completed', 'expired', 'cancelled'] as const;
export type NuPackageStatus = (typeof NU_PACKAGE_STATUSES)[number];

export const NU_FOOD_CATEGORIES = [
  'produce',
  'protein_meat_fish',
  'dairy_eggs',
  'grains_legumes',
  'fats_oils',
  'beverages_other',
] as const;
export type NuFoodCategory = (typeof NU_FOOD_CATEGORIES)[number];

export const NU_JURISDICTIONS = ['IT', 'CH'] as const;
export type NuJurisdiction = (typeof NU_JURISDICTIONS)[number];

export const NU_SERVICE_KINDS = ['healthcare', 'wellness'] as const;
export type NuServiceKind = (typeof NU_SERVICE_KINDS)[number];

export const NU_TRANSMISSION_STATUSES = [
  'not_applicable',
  'pending',
  'opposed',
  'transmitted',
  'rejected',
] as const;
export type NuTransmissionStatus = (typeof NU_TRANSMISSION_STATUSES)[number];

export const NU_BMI_CLASSES = [
  'underweight',
  'normal',
  'overweight',
  'obese_i',
  'obese_ii',
  'obese_iii',
] as const;
export type NuBmiClass = (typeof NU_BMI_CLASSES)[number];

export const NU_RISK_LEVELS = ['low', 'moderate', 'high'] as const;
export type NuRiskLevel = (typeof NU_RISK_LEVELS)[number];

export const NU_HYDRATION_STATUSES = ['low', 'balanced', 'borderline', 'excess'] as const;
export type NuHydrationStatus = (typeof NU_HYDRATION_STATUSES)[number];

export const NU_DOC_KINDS = ['quote', 'invoice'] as const;
export type NuDocKind = (typeof NU_DOC_KINDS)[number];

export const NU_PAL_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const;
export type NuPalLevel = (typeof NU_PAL_LEVELS)[number];

export const NU_SKINFOLD_SITES = [
  'triceps',
  'biceps',
  'subscapular',
  'suprailiac',
  'abdominal',
  'thigh',
  'calf',
  'chest',
  'midaxillary',
] as const;
export type NuSkinfoldSite = (typeof NU_SKINFOLD_SITES)[number];

/** Tariff 590 service codes of the practice (`NUTRITION.TARIFF.<label>` labels). */
export const NU_TARIFF_LABELS = [
  'initial_consultation',
  'follow_up_consultation',
  'bia_measurement',
  'diet_plan',
] as const;

// --- Envelope, paging, problems ---

export interface NuPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface NuEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: NuPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`NUTRITION.ERR.<code>`), `detail` is localised by the API. */
export interface NuProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Dictionary and catalogs ---

export interface NuTariffService {
  code: string;
  units: number;
  description: string;
}

export interface NuCatalogs {
  practitioner_categories: NuPractitionerCategory[];
  biological_sexes: NuBiologicalSex[];
  physiological_states: NuPhysiologicalState[];
  record_statuses: NuRecordStatus[];
  visit_types: NuVisitType[];
  meal_slots: NuMealSlot[];
  plan_statuses: NuPlanStatus[];
  adherence_statuses: NuAdherenceStatus[];
  reminder_channels: NuReminderChannel[];
  package_statuses: NuPackageStatus[];
  food_categories: NuFoodCategory[];
  jurisdictions: NuJurisdiction[];
  service_kinds: NuServiceKind[];
  transmission_statuses: NuTransmissionStatus[];
  bmi_classes: NuBmiClass[];
  risk_levels: NuRiskLevel[];
  hydration_statuses: NuHydrationStatus[];
  billing_document_kinds: NuDocKind[];
  /** PAL level => multiplier of the TDEE. */
  pal_levels: Record<NuPalLevel, number>;
  skinfold_sites: NuSkinfoldSite[];
  cantons: string[];
  tariff_590: NuTariffService[];
  fiscal: {
    social_security: Record<string, { fund: string | null; rate: number }>;
    vat_rate: number;
    stamp_duty: { threshold: number; amount: number };
    healthcare_vat_nature: string;
    default_tax_point_value: number;
  };
}

export interface NuDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: NuCatalogs;
}

// --- Dashboard ---

export interface NuFollowUp {
  package_id: string;
  record_id: string;
  patient_name: string;
  next_recommended_visit_date: string | null;
  overdue: boolean;
  remaining_visits: number;
}

export interface NuExpiringPackage {
  package_id: string;
  record_id: string;
  patient_name: string;
  name: string;
  validity_expires_at: string | null;
  remaining_visits: number;
  total_visits: number;
}

export interface NuDashboard {
  active_patients: number;
  unreviewed_diary_entries: number;
  published_plans: number;
  active_packages: number;
  pending_transmissions: number;
  follow_ups_due: NuFollowUp[];
  expiring_packages: NuExpiringPackage[];
}

// --- Patient records ---

export interface NuMacroSplit {
  proteins_pct: number;
  carbs_pct: number;
  fats_pct: number;
}

export interface NuRecord {
  id: string;
  record_code: string;
  customer_id: string | null;
  patient_user_id: string | null;
  patient_name: string;
  biological_sex: NuBiologicalSex;
  birth_date: string;
  age: number;
  height_cm: number | null;
  activity_level_pal: number | null;
  clinical_notes: string | null;
  allergies_intolerances: string[];
  pathological_conditions: string[];
  physiological_state: NuPhysiologicalState;
  target_weight_kg: number | null;
  target_kcal: number | null;
  macro_split_target: NuMacroSplit | null;
  practitioner_category: NuPractitionerCategory;
  professional_register_number: string | null;
  informed_consent_at: string | null;
  privacy_policy_version: string | null;
  sistema_ts_opt_out: boolean;
  status: NuRecordStatus;
  created_at: string | null;
  customer?: { id: string; name: string } | null;
  active_package?: NuPackage | null;
  latest_measurement?: NuMeasurement | null;
}

export interface NuRecordPayload {
  record_code?: string | null;
  customer_id: string | null;
  patient_user_id?: string | null;
  patient_name: string;
  biological_sex: NuBiologicalSex;
  birth_date: string;
  height_cm: number | null;
  activity_level_pal: number | null;
  clinical_notes: string | null;
  allergies_intolerances: string[];
  pathological_conditions: string[];
  physiological_state: NuPhysiologicalState;
  target_weight_kg: number | null;
  target_kcal: number | null;
  macro_split_target: NuMacroSplit | null;
  practitioner_category: NuPractitionerCategory;
  professional_register_number: string | null;
  informed_consent_at: string | null;
  privacy_policy_version: string | null;
  sistema_ts_opt_out: boolean;
  status?: NuRecordStatus;
}

export interface NuRecordFilters {
  q?: string;
  status?: NuRecordStatus;
  practitioner_category?: NuPractitionerCategory;
  page?: number;
  per_page?: number;
}

// --- Care packages ---

export interface NuPackage {
  id: string;
  nutrition_record_id: string;
  name: string;
  follow_up_visits_included: number;
  total_visits_count: number;
  used_visits_count: number;
  remaining_visits_count: number;
  total_price: number | null;
  currency: string;
  validity_expires_at: string | null;
  follow_up_interval_days: number;
  next_recommended_visit_date: string | null;
  reminder_channel: NuReminderChannel;
  reminder_days_before: number;
  last_reminder_sent_at: string | null;
  status: NuPackageStatus;
  created_at: string | null;
  record?: { id: string; patient_name: string };
}

export interface NuPackagePayload {
  name: string;
  /** Create only: the package holds this number plus the first visit. */
  follow_up_visits_included?: number;
  total_price: number;
  /** Create only. */
  currency?: string;
  validity_expires_at: string | null;
  follow_up_interval_days: number | null;
  next_recommended_visit_date?: string | null;
  reminder_channel: NuReminderChannel;
  reminder_days_before: number;
}

// --- Measurements (anthropometry and BIA) ---

export type NuSkinfolds = Partial<Record<NuSkinfoldSite, number | null>>;

export interface NuDerivedDetails {
  age: number;
  pal: number;
  bmi_class?: NuBmiClass;
  bmi_percentile?: number | null;
  whr_risk?: NuRiskLevel | null;
  whtr_risk?: NuRiskLevel | null;
  tdee_basis?: 'mifflin_st_jeor' | 'katch_mcardle';
  fat_free_mass_source?: 'bia' | 'skinfolds' | null;
}

/** Measured and derived values of a visit (shared by the stored visit and the live preview). */
export interface NuMeasurementValues {
  measured_at: string;
  weight_kg: number | null;
  height_cm: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  neck_cm: number | null;
  arm_circumference_cm: number | null;
  thigh_circumference_cm: number | null;
  skinfolds: NuSkinfolds | null;
  resistance_rz_ohm: number | null;
  reactance_xc_ohm: number | null;
  frequency_khz: number | null;
  fat_mass_kg: number | null;
  fat_mass_pct: number | null;
  fat_free_mass_kg: number | null;
  fat_free_mass_pct: number | null;
  skeletal_muscle_mass_kg: number | null;
  tbw_liters: number | null;
  tbw_pct: number | null;
  ecw_liters: number | null;
  ecw_pct: number | null;
  icw_liters: number | null;
  icw_pct: number | null;
  ecw_tbw_ratio: number | null;
  phase_angle_deg: number | null;
  bcm_kg: number | null;
  bmi: number | null;
  whr: number | null;
  whtr: number | null;
  body_density: number | null;
  skinfold_fat_pct_jp3: number | null;
  skinfold_fat_pct_jp7: number | null;
  skinfold_fat_pct_dw: number | null;
  bmr_mifflin_kcal: number | null;
  bmr_harris_benedict_kcal: number | null;
  bmr_katch_mcardle_kcal: number | null;
  tdee_kcal: number | null;
  phase_angle_percentile: number | null;
  hydration_status: NuHydrationStatus | null;
  derived: NuDerivedDetails | null;
  practitioner_notes: string | null;
}

export interface NuMeasurement extends NuMeasurementValues {
  id: string;
  nutrition_record_id: string;
  care_package_id: string | null;
  visit_type: NuVisitType;
  created_at: string | null;
}

/** Answer of the live calculation (the stored typed values completed by the clinical engine). */
export type NuMeasurementPreview = Partial<NuMeasurementValues> & {
  derived: NuDerivedDetails;
};

export interface NuMeasurementPayload {
  care_package_id?: string | null;
  visit_type?: NuVisitType | null;
  measured_at?: string | null;
  next_visit_date?: string | null;
  weight_kg: number;
  height_cm?: number | null;
  waist_cm?: number | null;
  hip_cm?: number | null;
  neck_cm?: number | null;
  arm_circumference_cm?: number | null;
  thigh_circumference_cm?: number | null;
  skinfolds?: NuSkinfolds;
  resistance_rz_ohm?: number | null;
  reactance_xc_ohm?: number | null;
  frequency_khz?: number | null;
  fat_mass_kg?: number | null;
  fat_mass_pct?: number | null;
  fat_free_mass_kg?: number | null;
  fat_free_mass_pct?: number | null;
  skeletal_muscle_mass_kg?: number | null;
  tbw_liters?: number | null;
  tbw_pct?: number | null;
  ecw_liters?: number | null;
  ecw_pct?: number | null;
  icw_liters?: number | null;
  icw_pct?: number | null;
  ecw_tbw_ratio?: number | null;
  phase_angle_deg?: number | null;
  bcm_kg?: number | null;
  practitioner_notes?: string | null;
}

export interface NuMeasurementFilters {
  visit_type?: NuVisitType;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface NuTrendPoint {
  id: string;
  measured_at: string;
  visit_type: NuVisitType;
  weight_kg: number | null;
  bmi: number | null;
  waist_cm: number | null;
  hip_cm: number | null;
  whr: number | null;
  fat_mass_kg: number | null;
  fat_mass_pct: number | null;
  fat_free_mass_kg: number | null;
  skeletal_muscle_mass_kg: number | null;
  tbw_liters: number | null;
  ecw_liters: number | null;
  icw_liters: number | null;
  ecw_tbw_ratio: number | null;
  phase_angle_deg: number | null;
  phase_angle_percentile: number | null;
  tdee_kcal: number | null;
}

export interface NuTrend {
  points: NuTrendPoint[];
}

export interface NuComparedMetric {
  current: number | null;
  previous: number | null;
  delta: number | null;
  delta_pct: number | null;
}

export interface NuComparison {
  current: { id: string; measured_at: string } | null;
  previous: { id: string; measured_at: string } | null;
  metrics: Record<string, NuComparedMetric>;
}

// --- Foods, meal plans, shopping list ---

export interface NuFood {
  id: string;
  name: string;
  /** Localized name of the food (the stored name when the dictionary has none). */
  label: string;
  category: NuFoodCategory;
  kcal_per_100g: number | null;
  proteins_per_100g: number | null;
  carbs_per_100g: number | null;
  fats_per_100g: number | null;
  fiber_per_100g: number | null;
  unit_grams: number | null;
}

export interface NuFoodFilters {
  category?: NuFoodCategory;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface NuNutrients {
  kcal: number;
  proteins_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g: number;
}

export type NuSubstitutionBasis = 'kcal' | 'macro';

export interface NuAllowedSubstitution {
  food_reference_id?: string | null;
  food_name?: string | null;
  basis?: NuSubstitutionBasis | null;
  grams?: number | null;
  factor?: number | null;
}

export interface NuMealPlanItem {
  id: string;
  meal_plan_id: string;
  food_reference_id: string | null;
  day_of_week: number;
  meal_slot: NuMealSlot;
  food_name: string;
  food_category: NuFoodCategory;
  quantity_grams: number | null;
  kcal: number | null;
  proteins_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  fiber_g: number | null;
  preparation_notes: string | null;
  allowed_substitutions: NuAllowedSubstitution[];
  sort_order: number;
}

export interface NuShoppingItem {
  food_name: string;
  category: NuFoodCategory;
  grams: number;
  units: number | null;
  checked: boolean;
}

export interface NuShoppingList {
  id: string;
  meal_plan_id: string;
  pantry_exclusions: string[];
  items: NuShoppingItem[];
  total_weight_grams: number | null;
  total_units: number | null;
  generated_at: string;
}

export interface NuMealPlan {
  id: string;
  nutrition_record_id: string;
  title: string;
  start_date: string;
  end_date: string | null;
  daily_kcal_target: number | null;
  macros_target: NuMacroSplit | null;
  hydration_target_ml: number | null;
  daily_water_reminder_interval_min: number | null;
  published_to_app_at: string | null;
  app_sync_version: number;
  status: NuPlanStatus;
  out_of_sync: boolean;
  created_at: string | null;
  items?: NuMealPlanItem[];
  shopping_list?: NuShoppingList | null;
}

/** Item as it is sent to the API (a reference food fills name, category and nutrients when they are omitted). */
export interface NuMealPlanItemPayload {
  day_of_week: number;
  meal_slot: NuMealSlot;
  food_reference_id?: string | null;
  food_name?: string | null;
  food_category?: NuFoodCategory | null;
  quantity_grams: number;
  kcal?: number | null;
  proteins_g?: number | null;
  carbs_g?: number | null;
  fats_g?: number | null;
  fiber_g?: number | null;
  preparation_notes?: string | null;
  allowed_substitutions?: NuAllowedSubstitution[];
}

export interface NuMealPlanPayload {
  title?: string;
  start_date?: string;
  end_date?: string | null;
  daily_kcal_target?: number | null;
  macros_target?: NuMacroSplit | null;
  hydration_target_ml?: number | null;
  daily_water_reminder_interval_min?: number | null;
  items?: NuMealPlanItemPayload[];
}

export interface NuDayTotals {
  slots: Record<string, NuNutrients>;
  totals: NuNutrients;
  macro_split: NuMacroSplit;
  kcal_vs_target_pct: number | null;
}

export interface NuTotals {
  /** Empty array when the plan has no item (PHP encodes an empty map as a list). */
  days: Record<string, NuDayTotals> | [];
  weekly_total: NuNutrients;
  daily_average: NuNutrients;
  days_with_items: number;
  macro_split: NuMacroSplit;
  daily_kcal_target: number | null;
  macros_target: NuMacroSplit | null;
  average_kcal_vs_target_pct: number | null;
}

export interface NuSubstitutionPayload {
  candidate_food_reference_id: string;
  basis?: NuSubstitutionBasis;
  food_reference_id?: string | null;
  quantity_grams: number;
  kcal?: number | null;
  proteins_g?: number | null;
  carbs_g?: number | null;
  fats_g?: number | null;
}

export interface NuSubstitutionPreview {
  basis: NuSubstitutionBasis;
  grams: number;
  factor: number;
  nutrients: NuNutrients;
  food: { id: string; name: string; category: NuFoodCategory };
}

export interface NuPlanFilters {
  status?: NuPlanStatus;
  page?: number;
  per_page?: number;
}

// --- Food diary ---

export interface NuActualFood {
  name: string;
  grams?: number | null;
  kcal?: number | null;
}

export interface NuDiaryEntry {
  id: string;
  nutrition_record_id: string;
  meal_plan_id: string | null;
  logged_at: string;
  meal_slot: NuMealSlot;
  adherence_status: NuAdherenceStatus;
  actual_foods: NuActualFood[];
  estimated_kcal: number | null;
  water_intake_ml: number;
  hunger_level_1_5: number | null;
  satiety_level_1_5: number | null;
  mood_energy_tag: string | null;
  photo_count: number;
  patient_comment: string | null;
  practitioner_feedback: string | null;
  reviewed_at: string | null;
}

export interface NuDiaryFilters {
  unreviewed?: boolean;
  meal_slot?: NuMealSlot;
  adherence_status?: NuAdherenceStatus;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface NuDiarySummary {
  entries: number;
  adherence_pct: number | null;
  by_status: Record<NuAdherenceStatus, number>;
  avg_daily_water_ml: number;
  avg_hunger: number | null;
  avg_satiety: number | null;
  unreviewed: number;
}

export interface NuHydration {
  target_ml: number | null;
  intake_ml: number;
  reminder_interval_min: number | null;
}

/** What a patient logs in the app (sent as multipart form data with the photos). */
export interface NuLogMealPayload {
  meal_slot: NuMealSlot;
  adherence_status?: NuAdherenceStatus;
  logged_at?: string | null;
  actual_foods?: NuActualFood[];
  estimated_kcal?: number | null;
  water_intake_ml?: number | null;
  hunger_level_1_5?: number | null;
  satiety_level_1_5?: number | null;
  mood_energy_tag?: string | null;
  patient_comment?: string | null;
}

export interface NuPatientPlan {
  meal_plan: NuMealPlan | null;
  totals: NuTotals | null;
  hydration: NuHydration;
}

// --- Billing ---

export interface NuBillingProfile {
  id: string;
  jurisdiction: NuJurisdiction;
  practitioner_category: NuPractitionerCategory;
  cassa_rate_override: number | null;
  wellness_vat_rate: number | null;
  bollo_charged_to_patient: boolean;
  sistema_ts_enabled: boolean;
  professional_register_number: string | null;
  zsr_number: string | null;
  gln: string | null;
  canton: string | null;
  tax_point_value: number | null;
}

export type NuBillingProfilePayload = Partial<Omit<NuBillingProfile, 'id'>>;

export interface NuBillingLinePayload {
  description: string;
  amount: number;
}

export interface NuBillingServicePayload {
  code: string;
  units?: number | null;
  quantity?: number | null;
}

export interface NuBillingPayload {
  care_package_id?: string | null;
  service_kind?: NuServiceKind;
  payment_traceable?: boolean;
  lines?: NuBillingLinePayload[];
  services?: NuBillingServicePayload[];
}

export interface NuItalianBillLine {
  code: string;
  description: string;
  amount_cents: number;
  tax_rate: number;
}

export interface NuSwissBillLine {
  code: string;
  description: string;
  units: number;
  quantity: number;
  tax_points: number;
  amount_cents: number;
}

interface NuBillBase {
  currency: string;
  net_cents: number;
  vat_cents: number;
  total_cents: number;
  service_kind: NuServiceKind;
}

export interface NuItalianBill extends NuBillBase {
  jurisdiction: 'IT';
  vat_nature: string | null;
  social_security_cents: number;
  stamp_duty_cents: number;
  stamp_duty_charged: boolean;
  exempt_base_cents: number;
  vat_rate: number;
  social_security_rate: number;
  social_security_fund: string | null;
  legal_reference: string | null;
  lines: NuItalianBillLine[];
  sistema_ts: { applicable: boolean; expense_type: string; opposition: boolean };
}

export interface NuSwissBill extends NuBillBase {
  jurisdiction: 'CH';
  tax_point_value: number;
  total_units: number;
  zsr_number: string | null;
  gln: string | null;
  canton: string | null;
  lines: NuSwissBillLine[];
}

export type NuBill = NuItalianBill | NuSwissBill;

export interface NuBillingDocument {
  id: string;
  nutrition_record_id: string;
  care_package_id: string | null;
  kind: NuDocKind;
  jurisdiction: NuJurisdiction;
  service_kind: NuServiceKind | null;
  currency: string;
  net_amount: number | null;
  social_security_amount: number | null;
  vat_amount: number | null;
  stamp_duty_amount: number | null;
  total_amount: number | null;
  breakdown: NuBill | null;
  invoice_id: string | null;
  health_expense_id: string | null;
  transmission_status: NuTransmissionStatus;
  transmission_protocol: string | null;
  payment_traceable: boolean;
  has_xml: boolean;
  created_at: string | null;
}

export interface NuTransmissionPayload {
  accepted: boolean;
  transmission_protocol?: string | null;
}

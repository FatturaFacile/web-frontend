import { HttpErrorResponse } from '@angular/common/http';
import type { EChartsCoreOption } from 'echarts/core';
import {
  NU_MEAL_SLOTS,
  NU_SKINFOLD_SITES,
  NuAdherenceStatus,
  NuAllowedSubstitution,
  NuBill,
  NuBillingDocument,
  NuBillingPayload,
  NuBmiClass,
  NuFood,
  NuFoodCategory,
  NuHydrationStatus,
  NuItalianBill,
  NuJurisdiction,
  NuMacroSplit,
  NuMealPlan,
  NuMealPlanItem,
  NuMealPlanItemPayload,
  NuMealPlanPayload,
  NuMealSlot,
  NuMeasurement,
  NuMeasurementPayload,
  NuNutrients,
  NuPackage,
  NuPackageStatus,
  NuPlanStatus,
  NuProblem,
  NuRecord,
  NuRecordPayload,
  NuRecordStatus,
  NuRiskLevel,
  NuShoppingItem,
  NuSkinfoldSite,
  NuSwissBill,
  NuTransmissionStatus,
  NuTrendPoint,
  NuVisitType,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) of the practice and of the patient app. */
export const NUTRITION_MODULE = 'nutrition';
export const NUTRITION_PATIENT_MODULE = 'nutrition_patient';

/** Wait after the last keystroke before the live calculation asks the API. */
export const PREVIEW_DEBOUNCE_MS = 350;

export const NU_DAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API through the dictionary. */
export interface NuOutcome {
  ok: boolean;
  /** Code of the refusal (`package_exhausted`, ...): the text is `NUTRITION.ERR.<code>`. Null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API (used when the dictionary has no text for the code). */
  message: string | null;
  /** Values of the placeholders of the refusal (`{food}`, `{code}`). */
  context: Record<string, string | number>;
}

export const NU_OK: NuOutcome = { ok: true, code: null, message: null, context: {} };

/** What a screen shows after a write: a success text key or the refusal of the API. */
export interface NuFeedback {
  type: 'success' | 'error';
  /** Dictionary key of the success message. */
  key: string;
  outcome: NuOutcome;
}

export function problemOf(error: unknown): NuProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as NuProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): NuOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  const context: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (value !== null && value !== undefined) {
      context[key] = value;
    }
  }

  return { ok: false, code: problem?.code ?? null, message: text ?? firstFieldError, context };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<NuOutcome> {
  try {
    await work();
    return NU_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: NuOutcome, successKey: string): NuFeedback {
  return { type: outcome.ok ? 'success' : 'error', key: successKey, outcome };
}

/** Key of the dictionary text of a refusal code of the API. */
export function errorKey(code: string | null): string {
  return code ? `NUTRITION.ERR.${code}` : 'NUTRITION.FEEDBACK.unknown';
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: NuOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = errorKey(outcome.code);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate('NUTRITION.FEEDBACK.unknown');
}

// --- Values and dates ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A finite number, or null for a blank field. */
export function numberOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

/** `YYYY-MM-DDTHH:mm` of a date, the value of a `datetime-local` input. */
export function toDateTimeInput(date: Date): string {
  return `${toIsoDate(date)}T${`${date.getHours()}`.padStart(2, '0')}:${`${date.getMinutes()}`.padStart(2, '0')}`;
}

/** Value of a `datetime-local` input for an ISO timestamp of the API ('' when blank). */
export function dateTimeInputOf(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : toDateTimeInput(date);
}

/** Value of a `date` input for an ISO date or timestamp ('' when blank). */
export function dateInputOf(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}

/** Whole days from `today` to a date (negative when the date is past). */
export function daysUntil(date: string | null, today: string = todayIso()): number | null {
  if (!date) {
    return null;
  }
  const from = Date.parse(`${today}T00:00:00Z`);
  const to = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(from) || Number.isNaN(to) ? null : Math.round((to - from) / 86_400_000);
}

/** Saves a text or blob as a file download (browser only). */
export function downloadAs(content: Blob | string, filename: string, type = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Slug of the dictionary text of a reference food (`NUTRITION.FOOD.<slug>`): the English name in lower case with underscores. */
export function foodSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Cents as an amount (the API sends the breakdown in cents). */
export function centsToAmount(cents: number | null | undefined): number {
  return Math.round(toNumber(cents)) / 100;
}

// --- Colours (tags always carry a text label too, colour is never the only signal) ---

export function recordStatusColor(status: NuRecordStatus): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'paused':
      return 'gold';
    case 'discharged':
      return 'blue';
    default:
      return 'default';
  }
}

export function planStatusColor(status: NuPlanStatus): string {
  return status === 'published' ? 'green' : status === 'draft' ? 'gold' : 'default';
}

export function packageStatusColor(status: NuPackageStatus): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'completed':
      return 'blue';
    case 'expired':
      return 'red';
    default:
      return 'default';
  }
}

export function adherenceColor(status: NuAdherenceStatus): string {
  switch (status) {
    case 'followed':
      return 'green';
    case 'substituted':
      return 'cyan';
    case 'off_plan':
      return 'red';
    default:
      return 'default';
  }
}

export function riskColor(level: NuRiskLevel | null | undefined): string {
  return level === 'high'
    ? 'red'
    : level === 'moderate'
      ? 'gold'
      : level === 'low'
        ? 'green'
        : 'default';
}

export function bmiColor(bmiClass: NuBmiClass | null | undefined): string {
  switch (bmiClass) {
    case 'normal':
      return 'green';
    case 'underweight':
    case 'overweight':
      return 'gold';
    case 'obese_i':
    case 'obese_ii':
    case 'obese_iii':
      return 'red';
    default:
      return 'default';
  }
}

export function hydrationColor(status: NuHydrationStatus | null | undefined): string {
  switch (status) {
    case 'balanced':
      return 'green';
    case 'borderline':
      return 'gold';
    case 'excess':
    case 'low':
      return 'red';
    default:
      return 'default';
  }
}

export function transmissionColor(status: NuTransmissionStatus): string {
  switch (status) {
    case 'transmitted':
      return 'green';
    case 'pending':
      return 'gold';
    case 'rejected':
      return 'red';
    case 'opposed':
      return 'purple';
    default:
      return 'default';
  }
}

/** Progress bar status of a share of the target: close to it is fine, far above is a warning. */
export function targetStatus(pct: number | null): 'success' | 'normal' | 'exception' {
  if (pct === null) {
    return 'normal';
  }
  return pct > 115 ? 'exception' : pct >= 90 ? 'success' : 'normal';
}

// --- Patient record ---

/** Whether the informed consent was given, and the Sistema TS state of the patient. */
export function consentGiven(record: Pick<NuRecord, 'informed_consent_at'>): boolean {
  return !!record.informed_consent_at;
}

export function sistemaTsOptedOut(record: Pick<NuRecord, 'sistema_ts_opt_out'>): boolean {
  return record.sistema_ts_opt_out;
}

/** Editable copy of a record (dates are the values of the native date inputs). */
export interface NuRecordFormValue {
  record_code: string;
  customer_id: string | null;
  patient_name: string;
  biological_sex: NuRecord['biological_sex'];
  birth_date: string;
  height_cm: number | null;
  activity_level_pal: number | null;
  clinical_notes: string;
  allergies_intolerances: string[];
  pathological_conditions: string[];
  physiological_state: NuRecord['physiological_state'];
  target_weight_kg: number | null;
  target_kcal: number | null;
  proteins_pct: number | null;
  carbs_pct: number | null;
  fats_pct: number | null;
  practitioner_category: NuRecord['practitioner_category'];
  professional_register_number: string;
  informed_consent_at: string;
  privacy_policy_version: string;
  sistema_ts_opt_out: boolean;
  status: NuRecordStatus;
}

export function blankRecordForm(): NuRecordFormValue {
  return {
    record_code: '',
    customer_id: null,
    patient_name: '',
    biological_sex: 'female',
    birth_date: '',
    height_cm: null,
    activity_level_pal: null,
    clinical_notes: '',
    allergies_intolerances: [],
    pathological_conditions: [],
    physiological_state: 'standard',
    target_weight_kg: null,
    target_kcal: null,
    proteins_pct: null,
    carbs_pct: null,
    fats_pct: null,
    practitioner_category: 'biologist_nutritionist',
    professional_register_number: '',
    informed_consent_at: '',
    privacy_policy_version: '',
    sistema_ts_opt_out: false,
    status: 'active',
  };
}

export function recordFormOf(record: NuRecord): NuRecordFormValue {
  return {
    record_code: record.record_code,
    customer_id: record.customer_id,
    patient_name: record.patient_name,
    biological_sex: record.biological_sex,
    birth_date: dateInputOf(record.birth_date),
    height_cm: record.height_cm,
    activity_level_pal: record.activity_level_pal,
    clinical_notes: record.clinical_notes ?? '',
    allergies_intolerances: [...record.allergies_intolerances],
    pathological_conditions: [...record.pathological_conditions],
    physiological_state: record.physiological_state,
    target_weight_kg: record.target_weight_kg,
    target_kcal: record.target_kcal,
    proteins_pct: record.macro_split_target?.proteins_pct ?? null,
    carbs_pct: record.macro_split_target?.carbs_pct ?? null,
    fats_pct: record.macro_split_target?.fats_pct ?? null,
    practitioner_category: record.practitioner_category,
    professional_register_number: record.professional_register_number ?? '',
    informed_consent_at: dateTimeInputOf(record.informed_consent_at),
    privacy_policy_version: record.privacy_policy_version ?? '',
    sistema_ts_opt_out: record.sistema_ts_opt_out,
    status: record.status,
  };
}

/** Sum of the three macro split targets (percent), null while none is filled. */
export function macroSplitSum(
  value: Pick<NuRecordFormValue, 'proteins_pct' | 'carbs_pct' | 'fats_pct'>,
): number | null {
  const parts = [value.proteins_pct, value.carbs_pct, value.fats_pct];
  return parts.every((part) => part === null)
    ? null
    : round1(parts.reduce<number>((sum, part) => sum + toNumber(part), 0));
}

/** The three targets must add up to 100 percent (the API accepts half a point of rounding). */
export function macroSplitValid(
  value: Pick<NuRecordFormValue, 'proteins_pct' | 'carbs_pct' | 'fats_pct'>,
): boolean {
  const sum = macroSplitSum(value);
  return sum === null || Math.abs(sum - 100) <= 0.5;
}

export function splitOf(
  value: Pick<NuRecordFormValue, 'proteins_pct' | 'carbs_pct' | 'fats_pct'>,
): NuMacroSplit | null {
  return macroSplitSum(value) === null
    ? null
    : {
        proteins_pct: toNumber(value.proteins_pct),
        carbs_pct: toNumber(value.carbs_pct),
        fats_pct: toNumber(value.fats_pct),
      };
}

/** Payload of a new record (the code is generated by the API when blank) or of a change. */
export function recordPayloadOf(value: NuRecordFormValue, isNew: boolean): NuRecordPayload {
  const payload: NuRecordPayload = {
    customer_id: value.customer_id,
    patient_name: value.patient_name.trim(),
    biological_sex: value.biological_sex,
    birth_date: value.birth_date,
    height_cm: value.height_cm,
    activity_level_pal: value.activity_level_pal,
    clinical_notes: blankToNull(value.clinical_notes),
    allergies_intolerances: value.allergies_intolerances,
    pathological_conditions: value.pathological_conditions,
    physiological_state: value.physiological_state,
    target_weight_kg: value.target_weight_kg,
    target_kcal: value.target_kcal,
    macro_split_target: splitOf(value),
    practitioner_category: value.practitioner_category,
    professional_register_number: blankToNull(value.professional_register_number),
    informed_consent_at: value.informed_consent_at
      ? new Date(value.informed_consent_at).toISOString()
      : null,
    privacy_policy_version: blankToNull(value.privacy_policy_version),
    sistema_ts_opt_out: value.sistema_ts_opt_out,
  };

  if (isNew) {
    payload.record_code = blankToNull(value.record_code);
  } else {
    payload.status = value.status;
  }

  return payload;
}

// --- Care packages ---

export interface NuPackageFormValue {
  name: string;
  follow_up_visits_included: number | null;
  total_price: number | null;
  currency: string;
  validity_expires_at: string;
  follow_up_interval_days: number | null;
  reminder_channel: NuPackage['reminder_channel'];
  reminder_days_before: number | null;
}

export function blankPackageForm(currency = 'EUR'): NuPackageFormValue {
  return {
    name: '',
    follow_up_visits_included: 3,
    total_price: null,
    currency,
    validity_expires_at: '',
    follow_up_interval_days: 30,
    reminder_channel: 'email',
    reminder_days_before: 2,
  };
}

export function packageFormOf(item: NuPackage): NuPackageFormValue {
  return {
    name: item.name,
    follow_up_visits_included: item.follow_up_visits_included,
    total_price: item.total_price,
    currency: item.currency,
    validity_expires_at: dateInputOf(item.validity_expires_at),
    follow_up_interval_days: item.follow_up_interval_days,
    reminder_channel: item.reminder_channel,
    reminder_days_before: item.reminder_days_before,
  };
}

/** Share of the visits of a package already used (0 to 100). */
export function packagePercent(
  item: Pick<NuPackage, 'used_visits_count' | 'total_visits_count'>,
): number {
  return item.total_visits_count > 0
    ? Math.min(100, Math.round((item.used_visits_count / item.total_visits_count) * 100))
    : 0;
}

/** The visits recorded against a package (newest first), the history of its consumption. */
export function visitsOfPackage(
  measurements: readonly NuMeasurement[],
  packageId: string,
): NuMeasurement[] {
  return measurements
    .filter((visit) => visit.care_package_id === packageId)
    .sort((a, b) => b.measured_at.localeCompare(a.measured_at));
}

export function packageUsable(item: Pick<NuPackage, 'status'>): boolean {
  return item.status === 'active';
}

// --- Measurements ---

export const NU_BODY_FIELDS = [
  'weight_kg',
  'height_cm',
  'waist_cm',
  'hip_cm',
  'neck_cm',
  'arm_circumference_cm',
  'thigh_circumference_cm',
] as const;

export const NU_BIA_RAW_FIELDS = [
  'resistance_rz_ohm',
  'reactance_xc_ohm',
  'frequency_khz',
  'phase_angle_deg',
] as const;

export const NU_COMPOSITION_FIELDS = [
  'fat_mass_kg',
  'fat_mass_pct',
  'fat_free_mass_kg',
  'fat_free_mass_pct',
  'skeletal_muscle_mass_kg',
  'bcm_kg',
] as const;

export const NU_WATER_FIELDS = [
  'tbw_liters',
  'tbw_pct',
  'ecw_liters',
  'ecw_pct',
  'icw_liters',
  'icw_pct',
  'ecw_tbw_ratio',
] as const;

export type NuMeasurementNumericField =
  | (typeof NU_BODY_FIELDS)[number]
  | (typeof NU_BIA_RAW_FIELDS)[number]
  | (typeof NU_COMPOSITION_FIELDS)[number]
  | (typeof NU_WATER_FIELDS)[number];

export const NU_MEASUREMENT_NUMERIC_FIELDS: readonly NuMeasurementNumericField[] = [
  ...NU_BODY_FIELDS,
  ...NU_BIA_RAW_FIELDS,
  ...NU_COMPOSITION_FIELDS,
  ...NU_WATER_FIELDS,
];

/** Unit shown next to a measured field. */
export const NU_FIELD_UNITS: Readonly<Record<NuMeasurementNumericField, string>> = {
  weight_kg: 'kg',
  height_cm: 'cm',
  waist_cm: 'cm',
  hip_cm: 'cm',
  neck_cm: 'cm',
  arm_circumference_cm: 'cm',
  thigh_circumference_cm: 'cm',
  resistance_rz_ohm: 'Ω',
  reactance_xc_ohm: 'Ω',
  frequency_khz: 'kHz',
  phase_angle_deg: '°',
  fat_mass_kg: 'kg',
  fat_mass_pct: '%',
  fat_free_mass_kg: 'kg',
  fat_free_mass_pct: '%',
  skeletal_muscle_mass_kg: 'kg',
  bcm_kg: 'kg',
  tbw_liters: 'L',
  tbw_pct: '%',
  ecw_liters: 'L',
  ecw_pct: '%',
  icw_liters: 'L',
  icw_pct: '%',
  ecw_tbw_ratio: '',
};

export interface NuMeasurementFormValue {
  care_package_id: string | null;
  visit_type: NuVisitType | null;
  measured_at: string;
  next_visit_date: string;
  numbers: Record<NuMeasurementNumericField, number | null>;
  skinfolds: Record<NuSkinfoldSite, number | null>;
  practitioner_notes: string;
}

export function blankMeasurementForm(
  height: number | null = null,
  now: Date = new Date(),
): NuMeasurementFormValue {
  const numbers = Object.fromEntries(
    NU_MEASUREMENT_NUMERIC_FIELDS.map((field) => [field, null]),
  ) as Record<NuMeasurementNumericField, number | null>;
  numbers.height_cm = height;
  numbers.frequency_khz = 50;

  return {
    care_package_id: null,
    visit_type: null,
    measured_at: toDateTimeInput(now),
    next_visit_date: '',
    numbers,
    skinfolds: Object.fromEntries(NU_SKINFOLD_SITES.map((site) => [site, null])) as Record<
      NuSkinfoldSite,
      number | null
    >,
    practitioner_notes: '',
  };
}

/** The API needs the weight; the rest is optional. */
export function canPreviewMeasurement(value: NuMeasurementFormValue): boolean {
  const weight = value.numbers.weight_kg;
  return weight !== null && weight >= 20 && weight <= 500;
}

/** Payload of a visit or of the live calculation: blank fields are left out. */
export function measurementPayloadOf(value: NuMeasurementFormValue): NuMeasurementPayload {
  const payload: NuMeasurementPayload = { weight_kg: toNumber(value.numbers.weight_kg) };
  const target = payload as unknown as Record<string, unknown>;

  for (const field of NU_MEASUREMENT_NUMERIC_FIELDS) {
    const number = value.numbers[field];
    if (field !== 'weight_kg' && number !== null && number !== undefined) {
      target[field] = number;
    }
  }

  const skinfolds: Partial<Record<NuSkinfoldSite, number>> = {};
  for (const site of NU_SKINFOLD_SITES) {
    const thickness = value.skinfolds[site];
    if (thickness !== null && thickness !== undefined) {
      skinfolds[site] = thickness;
    }
  }
  if (Object.keys(skinfolds).length > 0) {
    payload.skinfolds = skinfolds;
  }

  if (value.care_package_id) {
    payload.care_package_id = value.care_package_id;
  }
  if (value.visit_type) {
    payload.visit_type = value.visit_type;
  }
  if (value.measured_at) {
    payload.measured_at = new Date(value.measured_at).toISOString();
  }
  if (value.next_visit_date) {
    payload.next_visit_date = value.next_visit_date;
  }
  const notes = blankToNull(value.practitioner_notes);
  if (notes) {
    payload.practitioner_notes = notes;
  }

  return payload;
}

/** Metrics of the live calculation and the comparison, with the unit shown next to the value (`NUTRITION.METRIC.<key>` labels). */
export const NU_METRICS: Readonly<Record<string, string>> = {
  weight_kg: 'kg',
  bmi: 'kg/m²',
  waist_cm: 'cm',
  hip_cm: 'cm',
  whr: '',
  whtr: '',
  fat_mass_kg: 'kg',
  fat_mass_pct: '%',
  fat_free_mass_kg: 'kg',
  skeletal_muscle_mass_kg: 'kg',
  skinfold_fat_pct_jp3: '%',
  skinfold_fat_pct_jp7: '%',
  skinfold_fat_pct_dw: '%',
  bmr_mifflin_kcal: 'kcal',
  bmr_harris_benedict_kcal: 'kcal',
  bmr_katch_mcardle_kcal: 'kcal',
  tdee_kcal: 'kcal',
  tbw_liters: 'L',
  ecw_liters: 'L',
  icw_liters: 'L',
  ecw_tbw_ratio: '',
  phase_angle_deg: '°',
  phase_angle_percentile: '',
};

/** Metrics the comparison table lists (the order of the API). */
export const NU_COMPARED_METRICS: readonly string[] = [
  'weight_kg',
  'bmi',
  'waist_cm',
  'hip_cm',
  'whr',
  'fat_mass_pct',
  'fat_free_mass_kg',
  'tbw_liters',
  'ecw_liters',
  'ecw_tbw_ratio',
  'phase_angle_deg',
  'bmr_mifflin_kcal',
  'bmr_katch_mcardle_kcal',
  'tdee_kcal',
];

/** Sections of the live calculation panel: the metrics of each one. */
export const NU_PREVIEW_SECTIONS: readonly { title: string; metrics: readonly string[] }[] = [
  { title: 'NUTRITION.CALC.sectionBody', metrics: ['bmi', 'whr', 'whtr'] },
  {
    title: 'NUTRITION.CALC.sectionSkinfolds',
    metrics: ['skinfold_fat_pct_jp3', 'skinfold_fat_pct_jp7', 'skinfold_fat_pct_dw'],
  },
  {
    title: 'NUTRITION.CALC.sectionEnergy',
    metrics: [
      'bmr_mifflin_kcal',
      'bmr_harris_benedict_kcal',
      'bmr_katch_mcardle_kcal',
      'tdee_kcal',
    ],
  },
  {
    title: 'NUTRITION.CALC.sectionBia',
    metrics: ['ecw_tbw_ratio', 'phase_angle_deg', 'phase_angle_percentile'],
  },
];

/** The value of a metric of a stored visit or of the preview (null when absent). */
export function metricValue(source: object | null | undefined, key: string): number | null {
  const value = (source as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Sign of a change for the text next to the arrow (`+1.2`, `-0.4`, `0`). */
export function signed(value: number | null, digits = 1): string {
  if (value === null) {
    return '—';
  }
  const rounded = Number(value.toFixed(digits));
  return rounded > 0 ? `+${rounded}` : `${rounded}`;
}

/** Arrow of a change: the icon carries the direction so that the colour is not the only signal. */
export function trendArrow(delta: number | null): 'up' | 'down' | 'flat' {
  return delta === null || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down';
}

// --- Charts ---

const CHART_COLORS = ['#1677ff', '#d4380d', '#389e0d', '#722ed1', '#d48806', '#08979c'] as const;

export type NuTrendKey = {
  [K in keyof NuTrendPoint]: NuTrendPoint[K] extends number | null ? K : never;
}[keyof NuTrendPoint];

export interface NuChartLine {
  key: NuTrendKey;
  /** Translated name of the series. */
  name: string;
  /** Right hand axis. */
  secondary?: boolean;
  unit?: string;
}

/** Line chart of the trend points (ECharts option); a point without the value leaves a gap. */
export function trendOption(
  points: readonly NuTrendPoint[],
  lines: readonly NuChartLine[],
  axisNames: { primary: string; secondary?: string } = { primary: '' },
): EChartsCoreOption {
  const secondary = lines.some((line) => line.secondary);
  return {
    color: [...CHART_COLORS],
    animation: false,
    tooltip: { trigger: 'axis' },
    legend: { data: lines.map((line) => line.name), bottom: 0 },
    grid: { left: 48, right: secondary ? 56 : 24, top: 28, bottom: 56 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: points.map((point) => point.measured_at.slice(0, 10)),
    },
    yAxis: [
      { type: 'value', name: axisNames.primary, scale: true },
      ...(secondary ? [{ type: 'value', name: axisNames.secondary ?? '', scale: true }] : []),
    ],
    series: lines.map((line, index) => ({
      name: line.name,
      type: 'line',
      yAxisIndex: line.secondary ? 1 : 0,
      connectNulls: true,
      symbol: ['circle', 'rect', 'triangle', 'diamond', 'pin', 'arrow'][index % 6],
      symbolSize: 7,
      lineStyle: { type: index % 2 === 0 ? 'solid' : 'dashed', width: 2 },
      data: points.map((point) => point[line.key]),
    })),
  };
}

// --- Meal plans: client side aggregation (the API totals confirm it) ---

export function zeroNutrients(): NuNutrients {
  return { kcal: 0, proteins_g: 0, carbs_g: 0, fats_g: 0, fiber_g: 0 };
}

export function addNutrients(sum: NuNutrients, item: Partial<NuNutrients>): NuNutrients {
  return {
    kcal: round1(sum.kcal + (item.kcal ?? 0)),
    proteins_g: round1(sum.proteins_g + (item.proteins_g ?? 0)),
    carbs_g: round1(sum.carbs_g + (item.carbs_g ?? 0)),
    fats_g: round1(sum.fats_g + (item.fats_g ?? 0)),
    fiber_g: round1(sum.fiber_g + (item.fiber_g ?? 0)),
  };
}

/** Nutrients of a quantity of a food described per 100 g. */
export function nutrientsOfFood(food: NuFood, grams: number): NuNutrients {
  const factor = grams / 100;
  return {
    kcal: round1(toNumber(food.kcal_per_100g) * factor),
    proteins_g: round1(toNumber(food.proteins_per_100g) * factor),
    carbs_g: round1(toNumber(food.carbs_per_100g) * factor),
    fats_g: round1(toNumber(food.fats_per_100g) * factor),
    fiber_g: round1(toNumber(food.fiber_per_100g) * factor),
  };
}

/** An item of the planner (the working copy of a stored item). */
export interface NuItemDraft extends NuNutrients {
  key: string;
  day_of_week: number;
  meal_slot: NuMealSlot;
  food_reference_id: string | null;
  food_name: string;
  food_category: NuFoodCategory;
  quantity_grams: number;
  preparation_notes: string | null;
  allowed_substitutions: NuAllowedSubstitution[];
}

let draftCounter = 0;

export function nextDraftKey(): string {
  draftCounter += 1;
  return `nu-item-${draftCounter}`;
}

export function draftOfItem(item: NuMealPlanItem): NuItemDraft {
  return {
    key: item.id,
    day_of_week: item.day_of_week,
    meal_slot: item.meal_slot,
    food_reference_id: item.food_reference_id,
    food_name: item.food_name,
    food_category: item.food_category,
    quantity_grams: toNumber(item.quantity_grams),
    kcal: toNumber(item.kcal),
    proteins_g: toNumber(item.proteins_g),
    carbs_g: toNumber(item.carbs_g),
    fats_g: toNumber(item.fats_g),
    fiber_g: toNumber(item.fiber_g),
    preparation_notes: item.preparation_notes,
    allowed_substitutions: item.allowed_substitutions.map((substitution) => ({ ...substitution })),
  };
}

export function draftOfFood(
  food: NuFood,
  grams: number,
  day: number,
  slot: NuMealSlot,
): NuItemDraft {
  return {
    key: nextDraftKey(),
    day_of_week: day,
    meal_slot: slot,
    food_reference_id: food.id,
    food_name: food.label || food.name,
    food_category: food.category,
    quantity_grams: grams,
    ...nutrientsOfFood(food, grams),
    preparation_notes: null,
    allowed_substitutions: [],
  };
}

/** A free text food with the nutrients typed by the practitioner. */
export function freeTextDraft(
  name: string,
  category: NuFoodCategory,
  grams: number,
  nutrients: Partial<NuNutrients>,
  day: number,
  slot: NuMealSlot,
): NuItemDraft {
  return {
    key: nextDraftKey(),
    day_of_week: day,
    meal_slot: slot,
    food_reference_id: null,
    food_name: name.trim(),
    food_category: category,
    quantity_grams: grams,
    ...addNutrients(zeroNutrients(), nutrients),
    preparation_notes: null,
    allowed_substitutions: [],
  };
}

/** The same item with another quantity: the nutrients follow in proportion. */
export function rescaleItem(item: NuItemDraft, grams: number): NuItemDraft {
  if (item.quantity_grams <= 0 || grams <= 0) {
    return { ...item, quantity_grams: grams };
  }
  const factor = grams / item.quantity_grams;
  return {
    ...item,
    quantity_grams: grams,
    kcal: round1(item.kcal * factor),
    proteins_g: round1(item.proteins_g * factor),
    carbs_g: round1(item.carbs_g * factor),
    fats_g: round1(item.fats_g * factor),
    fiber_g: round1(item.fiber_g * factor),
    allowed_substitutions: item.allowed_substitutions.map((substitution) => ({
      ...substitution,
      grams:
        substitution.grams === null || substitution.grams === undefined
          ? substitution.grams
          : round1(substitution.grams * factor),
    })),
  };
}

export function itemPayloadOf(item: NuItemDraft): NuMealPlanItemPayload {
  return {
    day_of_week: item.day_of_week,
    meal_slot: item.meal_slot,
    food_reference_id: item.food_reference_id,
    food_name: item.food_name,
    food_category: item.food_category,
    quantity_grams: item.quantity_grams,
    kcal: item.kcal,
    proteins_g: item.proteins_g,
    carbs_g: item.carbs_g,
    fats_g: item.fats_g,
    fiber_g: item.fiber_g,
    preparation_notes: blankToNull(item.preparation_notes),
    allowed_substitutions: item.allowed_substitutions.map((substitution) => ({
      food_reference_id: substitution.food_reference_id ?? null,
      food_name: substitution.food_name ?? null,
      basis: substitution.basis ?? 'kcal',
      grams: substitution.grams ?? null,
      factor: substitution.factor ?? null,
    })),
  };
}

export interface NuDayAggregate {
  slots: Partial<Record<NuMealSlot, NuNutrients>>;
  totals: NuNutrients;
}

export interface NuPlanAggregate {
  days: Record<number, NuDayAggregate>;
  weekly: NuNutrients;
  dailyAverage: NuNutrients;
  daysWithItems: number;
}

/** Totals per meal slot and day (1 = Monday), the weekly total and the daily average over the days that have an item. */
export function aggregateItems(items: readonly NuItemDraft[]): NuPlanAggregate {
  const days: Record<number, NuDayAggregate> = {};
  let weekly = zeroNutrients();

  for (const item of items) {
    const day = (days[item.day_of_week] ??= { slots: {}, totals: zeroNutrients() });
    day.slots[item.meal_slot] = addNutrients(day.slots[item.meal_slot] ?? zeroNutrients(), item);
    day.totals = addNutrients(day.totals, item);
    weekly = addNutrients(weekly, item);
  }

  const count = Object.keys(days).length;
  const dailyAverage: NuNutrients =
    count === 0
      ? zeroNutrients()
      : {
          kcal: round1(weekly.kcal / count),
          proteins_g: round1(weekly.proteins_g / count),
          carbs_g: round1(weekly.carbs_g / count),
          fats_g: round1(weekly.fats_g / count),
          fiber_g: round1(weekly.fiber_g / count),
        };

  return { days, weekly, dailyAverage, daysWithItems: count };
}

/** Energy share of protein, carbohydrate and fat of a total (4, 4 and 9 kcal per gram). */
export function macroSplitOf(
  totals: Pick<NuNutrients, 'proteins_g' | 'carbs_g' | 'fats_g'>,
): NuMacroSplit {
  const protein = totals.proteins_g * 4;
  const carbs = totals.carbs_g * 4;
  const fats = totals.fats_g * 9;
  const sum = protein + carbs + fats;

  return sum <= 0
    ? { proteins_pct: 0, carbs_pct: 0, fats_pct: 0 }
    : {
        proteins_pct: round1((protein / sum) * 100),
        carbs_pct: round1((carbs / sum) * 100),
        fats_pct: round1((fats / sum) * 100),
      };
}

/** Share of the energy target reached (percent), null without a target. */
export function kcalVsTarget(kcal: number, target: number | null | undefined): number | null {
  return target && target > 0 ? round1((kcal / target) * 100) : null;
}

/** Items of a day ordered by meal slot and position. */
export function itemsOfCell(
  items: readonly NuItemDraft[],
  day: number,
  slot: NuMealSlot,
): NuItemDraft[] {
  return items.filter((item) => item.day_of_week === day && item.meal_slot === slot);
}

/** Meal slots used by at least one item (the planner always lists the eight rows). */
export function slotsInUse(items: readonly NuItemDraft[]): NuMealSlot[] {
  return NU_MEAL_SLOTS.filter((slot) => items.some((item) => item.meal_slot === slot));
}

/** Copies the items of a day onto other days (new keys, same slots and quantities). */
export function copyDay(
  items: readonly NuItemDraft[],
  from: number,
  targets: readonly number[],
): NuItemDraft[] {
  const source = items.filter((item) => item.day_of_week === from);
  const copies = targets
    .filter((day) => day !== from)
    .flatMap((day) =>
      source.map((item) => ({
        ...item,
        key: nextDraftKey(),
        day_of_week: day,
        allowed_substitutions: item.allowed_substitutions.map((entry) => ({ ...entry })),
      })),
    );
  const replaced = new Set(targets.filter((day) => day !== from));

  return [...items.filter((item) => !replaced.has(item.day_of_week)), ...copies];
}

/** Editable copy of the header of a plan. */
export interface NuPlanFormValue {
  title: string;
  start_date: string;
  end_date: string;
  daily_kcal_target: number | null;
  proteins_pct: number | null;
  carbs_pct: number | null;
  fats_pct: number | null;
  hydration_target_ml: number | null;
  daily_water_reminder_interval_min: number | null;
}

export function blankPlanForm(
  record: Pick<NuRecord, 'target_kcal' | 'macro_split_target'> | null,
  today = todayIso(),
): NuPlanFormValue {
  return {
    title: '',
    start_date: today,
    end_date: '',
    daily_kcal_target: record?.target_kcal ?? null,
    proteins_pct: record?.macro_split_target?.proteins_pct ?? null,
    carbs_pct: record?.macro_split_target?.carbs_pct ?? null,
    fats_pct: record?.macro_split_target?.fats_pct ?? null,
    hydration_target_ml: 2000,
    daily_water_reminder_interval_min: 120,
  };
}

export function planFormOf(plan: NuMealPlan): NuPlanFormValue {
  return {
    title: plan.title,
    start_date: dateInputOf(plan.start_date),
    end_date: dateInputOf(plan.end_date),
    daily_kcal_target: plan.daily_kcal_target,
    proteins_pct: plan.macros_target?.proteins_pct ?? null,
    carbs_pct: plan.macros_target?.carbs_pct ?? null,
    fats_pct: plan.macros_target?.fats_pct ?? null,
    hydration_target_ml: plan.hydration_target_ml,
    daily_water_reminder_interval_min: plan.daily_water_reminder_interval_min,
  };
}

export function planPayloadOf(
  value: NuPlanFormValue,
  items?: readonly NuItemDraft[],
): NuMealPlanPayload {
  const payload: NuMealPlanPayload = {
    title: value.title.trim(),
    start_date: value.start_date,
    end_date: value.end_date || null,
    daily_kcal_target: value.daily_kcal_target,
    macros_target: splitOf(value),
    hydration_target_ml: value.hydration_target_ml,
    daily_water_reminder_interval_min: value.daily_water_reminder_interval_min,
  };

  if (items) {
    payload.items = items.map(itemPayloadOf);
  }

  return payload;
}

/** Whether the plan on the patient app is behind the one of the practitioner. */
export function syncState(
  plan: Pick<NuMealPlan, 'published_to_app_at' | 'out_of_sync' | 'status'>,
): 'never' | 'synced' | 'outdated' {
  return plan.published_to_app_at === null
    ? 'never'
    : plan.out_of_sync || plan.status !== 'published'
      ? 'outdated'
      : 'synced';
}

// --- Shopping list ---

export interface NuShoppingGroup {
  category: NuFoodCategory;
  items: NuShoppingItem[];
}

/** The lines of the shopping list grouped by food category (the order of the categories of the API). */
export function groupShopping(items: readonly NuShoppingItem[]): NuShoppingGroup[] {
  const groups = new Map<NuFoodCategory, NuShoppingItem[]>();
  for (const item of items) {
    groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  }

  return [...groups].map(([category, lines]) => ({ category, items: lines }));
}

// --- Diary ---

/** Share of the hydration target drunk (0 to 100), null without a target. */
export function waterPercent(intake: number, target: number | null): number | null {
  return target && target > 0 ? Math.min(100, Math.round((intake / target) * 100)) : null;
}

/** The ordinal dots of a 1 to 5 level: how many are filled. */
export function levelDots(level: number | null): boolean[] {
  return [1, 2, 3, 4, 5].map((step) => level !== null && step <= level);
}

export interface NuDiaryDay<T extends { logged_at: string }> {
  date: string;
  entries: T[];
}

/** Entries grouped by day (the order of the input: newest first). */
export function groupByDay<T extends { logged_at: string }>(
  entries: readonly T[],
): NuDiaryDay<T>[] {
  const days = new Map<string, T[]>();
  for (const entry of entries) {
    const date = entry.logged_at.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), entry]);
  }

  return [...days].map(([date, list]) => ({ date, entries: list }));
}

// --- Billing ---

export interface NuBillingLineDraft {
  description: string;
  amount: number | null;
}

export interface NuBillingServiceDraft {
  code: string;
  units: number | null;
  quantity: number | null;
}

export interface NuBillingFormValue {
  care_package_id: string | null;
  service_kind: 'healthcare' | 'wellness';
  payment_traceable: boolean;
  lines: NuBillingLineDraft[];
  services: NuBillingServiceDraft[];
}

export function blankBillingForm(carePackageId: string | null = null): NuBillingFormValue {
  return {
    care_package_id: carePackageId,
    service_kind: 'healthcare',
    payment_traceable: true,
    lines: [],
    services: [],
  };
}

/** Whether the bill has something to bill: a package or a line in Italy, a tariff service in Switzerland. */
export function canBill(value: NuBillingFormValue, jurisdiction: NuJurisdiction): boolean {
  if (jurisdiction === 'CH') {
    return value.services.length > 0 && value.services.every((service) => !!service.code);
  }
  const linesValid =
    value.lines.length > 0 &&
    value.lines.every((line) => line.description.trim() !== '' && toNumber(line.amount) > 0);
  return linesValid || (value.lines.length === 0 && !!value.care_package_id);
}

export function billingPayloadOf(
  value: NuBillingFormValue,
  jurisdiction: NuJurisdiction,
): NuBillingPayload {
  if (jurisdiction === 'CH') {
    return {
      care_package_id: value.care_package_id,
      services: value.services.map((service) => ({
        code: service.code,
        ...(service.units ? { units: service.units } : {}),
        quantity: service.quantity ?? 1,
      })),
    };
  }

  return {
    care_package_id: value.care_package_id,
    service_kind: value.service_kind,
    payment_traceable: value.payment_traceable,
    ...(value.lines.length > 0
      ? {
          lines: value.lines.map((line) => ({
            description: line.description.trim(),
            amount: toNumber(line.amount),
          })),
        }
      : {}),
  };
}

export function isItalianBill(bill: NuBill): bill is NuItalianBill {
  return bill.jurisdiction === 'IT';
}

export function isSwissBill(bill: NuBill): bill is NuSwissBill {
  return bill.jurisdiction === 'CH';
}

/** The outcome of the Sistema TS can be recorded while it is pending or after a rejection. */
export function canRecordTransmission(
  document: Pick<NuBillingDocument, 'transmission_status'>,
): boolean {
  return document.transmission_status === 'pending' || document.transmission_status === 'rejected';
}

/** Whether the profile of a Swiss practice has the identifiers the XML invoice needs. */
export function swissProfileComplete(profile: {
  zsr_number: string | null;
  gln: string | null;
}): boolean {
  return !!profile.zsr_number && !!profile.gln;
}

/** Validity of the Swiss identifiers (ZSR: a letter and six digits, GLN: thirteen digits). */
export const ZSR_PATTERN = /^[A-Za-z]\d{6}$/;
export const GLN_PATTERN = /^\d{13}$/;

import { HttpErrorResponse } from '@angular/common/http';
import {
  BeAlertCode,
  BeAnalysisPayload,
  BeApiary,
  BeApiaryPayload,
  BeBatchPayload,
  BeBotanicalOrigin,
  BeCountry,
  BeHive,
  BeHivePayload,
  BeInspectionPayload,
  BeIntakePayload,
  BeJarringPayload,
  BeMovementPayload,
  BeProblem,
  BeQualityStatus,
  BeQueenColor,
  BeTaxProfile,
  BeTaxProfilePayload,
  BeTreatmentPayload,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): read and maintain apiaries, hives, the register and the honey lots. */
export const BEEKEEPING_MODULE = 'beekeeping';

/** Module key of the `tax` ability: the agricultural tax profile. */
export const BEEKEEPING_TAX_MODULE = 'beekeeping_tax';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface BeOutcome {
  ok: boolean;
  /** Translation key of the refusal (`beekeeping.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  /** Extra data of the refusal (the end of a withdrawal, the remaining honey of a batch...). */
  context: Record<string, string | number>;
}

export const BE_OK: BeOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

export function errorKey(code: string | null | undefined): string {
  return `beekeeping.error.${code ? code : 'generic'}`;
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function problemOf(error: unknown): Promise<BeProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as BeProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as BeProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<BeOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

// --- Numbers and dates ---

export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function todayParam(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The years of the year selectors: the current one and the four before it. */
export function selectableYears(now: Date = new Date()): number[] {
  const year = now.getFullYear();
  return [0, 1, 2, 3, 4].map((offset) => year - offset);
}

/** Saves a downloaded file through a temporary link. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// --- Queens, alerts, qualities ---

/** International five-year marking colour of a queen: 1/6 white, 2/7 yellow, 3/8 red, 4/9 green, 5/0 blue. */
export function queenColorForYear(year: number): BeQueenColor {
  const colors: Record<number, BeQueenColor> = {
    0: 'blue',
    1: 'white',
    2: 'yellow',
    3: 'red',
    4: 'green',
    5: 'blue',
    6: 'white',
    7: 'yellow',
    8: 'red',
    9: 'green',
  };
  return colors[Math.abs(year) % 10];
}

export const QUEEN_COLOR_HEX: Record<BeQueenColor, string> = {
  white: '#f5f5f5',
  yellow: '#facc15',
  red: '#dc2626',
  green: '#16a34a',
  blue: '#2563eb',
};

export function alertColor(code: BeAlertCode): string {
  switch (code) {
    case 'swarming_risk':
      return 'orange';
    case 'queenless':
      return 'red';
    case 'weak_colony':
      return 'gold';
    default:
      return 'blue';
  }
}

export function qualityColor(status: BeQualityStatus): string {
  switch (status) {
    case 'ok':
      return 'green';
    case 'warning':
      return 'gold';
    case 'critical':
      return 'red';
    default:
      return 'default';
  }
}

export function hiveStatusColor(status: string): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'orphaned':
    case 'queenless_cell':
      return 'orange';
    case 'dead':
      return 'red';
    default:
      return 'default';
  }
}

export function movementStatusColor(status: string): string {
  switch (status) {
    case 'completed':
      return 'green';
    case 'in_transit':
      return 'blue';
    case 'cancelled':
      return 'default';
    default:
      return 'gold';
  }
}

/** Whether a hive is inside a varroa withdrawal period: no honey supers may be placed on it. */
export function isLocked(hive: Pick<BeHive, 'withdrawal_lock'>): boolean {
  return hive.withdrawal_lock !== null;
}

/** Whether a nucleus type is chosen (nuclei are counted apart in the census). */
export function isNucleusType(type: string): boolean {
  return type === 'nucleus' || type === 'mating_nucleus';
}

/** The size of a batch yield per hive, kg with two decimals. */
export function yieldPerHive(extractedKg: string | number, hives: number): number | null {
  const kg = toNumber(extractedKg);
  return kg === null || hives <= 0 ? null : Math.round((kg / hives) * 100) / 100;
}

/** Honey left in a batch after the jarring runs (kg), never negative. */
export function remainingKg(extractedKg: string, jarredKg: number | undefined): number {
  return Math.max(0, Math.round(((toNumber(extractedKg) ?? 0) - (jarredKg ?? 0)) * 100) / 100);
}

/** Net weight of a jarring run (kg) and whether the batch can take it. */
export function jarringWeightKg(format: number, jars: number): number {
  return Math.round(((format * jars) / 1000) * 100) / 100;
}

export function jarringFits(remaining: number, format: number, jars: number): boolean {
  return jars > 0 && jarringWeightKg(format, jars) <= remaining + 0.0001;
}

// --- Apiary form ---

export interface ApiaryFormValue {
  code: string;
  name: string;
  country: BeCountry;
  municipality: string;
  province_canton: string;
  registry_code: string;
  apiary_type: 'stationary' | 'nomadic';
  latitude: number | null;
  longitude: number | null;
  altitude_m: number | null;
  foraging_radius_m: number;
  flora_notes: string;
  blooming_calendar: string;
  is_active: boolean;
}

export const DEFAULT_FORAGING_RADIUS_M = 3000;

export const EMPTY_APIARY_FORM: ApiaryFormValue = {
  code: '',
  name: '',
  country: 'IT',
  municipality: '',
  province_canton: '',
  registry_code: '',
  apiary_type: 'stationary',
  latitude: null,
  longitude: null,
  altitude_m: null,
  foraging_radius_m: DEFAULT_FORAGING_RADIUS_M,
  flora_notes: '',
  blooming_calendar: '',
  is_active: true,
};

export function apiaryFormOf(apiary: BeApiary): ApiaryFormValue {
  return {
    code: apiary.code,
    name: apiary.name,
    country: apiary.country,
    municipality: apiary.municipality ?? '',
    province_canton: apiary.province_canton ?? '',
    registry_code: apiary.registry_code ?? '',
    apiary_type: apiary.apiary_type,
    latitude: apiary.latitude,
    longitude: apiary.longitude,
    altitude_m: apiary.altitude_m,
    foraging_radius_m: apiary.foraging_radius_m,
    flora_notes: apiary.flora_notes ?? '',
    blooming_calendar: apiary.blooming_calendar ?? '',
    is_active: apiary.is_active,
  };
}

/** Coordinates come as a pair: both or none, inside the WGS84 ranges. */
export function areCoordinatesValid(latitude: number | null, longitude: number | null): boolean {
  if (latitude === null && longitude === null) {
    return true;
  }
  return (
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function isApiaryFormValid(form: ApiaryFormValue): boolean {
  return (
    form.code.trim() !== '' &&
    form.name.trim() !== '' &&
    areCoordinatesValid(form.latitude, form.longitude) &&
    form.foraging_radius_m >= 100 &&
    form.foraging_radius_m <= 10000
  );
}

export function apiaryPayloadOf(form: ApiaryFormValue): BeApiaryPayload {
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    country: form.country,
    municipality: blankToNull(form.municipality),
    province_canton: blankToNull(form.province_canton.toUpperCase()),
    registry_code: blankToNull(form.registry_code),
    apiary_type: form.apiary_type,
    latitude: form.latitude,
    longitude: form.longitude,
    altitude_m: form.altitude_m,
    foraging_radius_m: form.foraging_radius_m,
    flora_notes: blankToNull(form.flora_notes),
    blooming_calendar: blankToNull(form.blooming_calendar),
    is_active: form.is_active,
  };
}

// --- Hive form ---

export interface HiveFormValue {
  apiary_id: string | null;
  code: string;
  hive_type: BeHivePayload['hive_type'];
  origin: BeHivePayload['origin'];
  status: BeHivePayload['status'];
  queen_year: number | null;
  queen_clipped: boolean;
  queen_genetic_line: BeHivePayload['queen_genetic_line'];
  queen_breeder: string;
  queen_pedigree_ref: string;
  queen_status: BeHivePayload['queen_status'];
  brood_frames: number;
  store_frames: number;
  supers_count: number;
  strength_score: number;
  temperament: string;
  installed_on: string;
  notes: string;
}

export const EMPTY_HIVE_FORM: HiveFormValue = {
  apiary_id: null,
  code: '',
  hive_type: 'dadant_blatt',
  origin: 'split',
  status: 'active',
  queen_year: null,
  queen_clipped: false,
  queen_genetic_line: null,
  queen_breeder: '',
  queen_pedigree_ref: '',
  queen_status: 'present_laying',
  brood_frames: 0,
  store_frames: 0,
  supers_count: 0,
  strength_score: 3,
  temperament: '',
  installed_on: '',
  notes: '',
};

export function hiveFormOf(hive: BeHive): HiveFormValue {
  return {
    apiary_id: hive.apiary_id,
    code: hive.code,
    hive_type: hive.hive_type,
    origin: hive.origin,
    status: hive.status,
    queen_year: hive.queen_year,
    queen_clipped: hive.queen_clipped,
    queen_genetic_line: hive.queen_genetic_line,
    queen_breeder: hive.queen_breeder ?? '',
    queen_pedigree_ref: hive.queen_pedigree_ref ?? '',
    queen_status: hive.queen_status,
    brood_frames: hive.brood_frames,
    store_frames: hive.store_frames,
    supers_count: hive.supers_count,
    strength_score: hive.strength_score,
    temperament: hive.temperament ?? '',
    installed_on: hive.installed_on ?? '',
    notes: hive.notes ?? '',
  };
}

export function isHiveFormValid(form: HiveFormValue): boolean {
  return (
    form.apiary_id !== null &&
    form.code.trim() !== '' &&
    form.strength_score >= 1 &&
    form.strength_score <= 5 &&
    (form.queen_year === null || (form.queen_year >= 2000 && form.queen_year <= 2100))
  );
}

export function hivePayloadOf(form: HiveFormValue): BeHivePayload {
  return {
    apiary_id: form.apiary_id ?? '',
    code: form.code.trim(),
    hive_type: form.hive_type,
    origin: form.origin,
    status: form.status,
    queen_year: form.queen_year,
    queen_clipped: form.queen_clipped,
    queen_genetic_line: form.queen_genetic_line,
    queen_breeder: blankToNull(form.queen_breeder),
    queen_pedigree_ref: blankToNull(form.queen_pedigree_ref),
    queen_status: form.queen_status,
    brood_frames: form.brood_frames,
    store_frames: form.store_frames,
    supers_count: form.supers_count,
    strength_score: form.strength_score,
    temperament: blankToNull(form.temperament),
    installed_on: blankToNull(form.installed_on),
    notes: blankToNull(form.notes),
  };
}

// --- Inspection (glove-friendly) ---

export interface InspectionFormValue {
  weather: string;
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
  feeding_type: 'syrup' | 'candy' | null;
  feeding_kg: number | null;
  strength_score: number;
  observations: string;
}

export const EMPTY_INSPECTION_FORM: InspectionFormValue = {
  weather: '',
  temperature_c: null,
  queen_seen: false,
  eggs_present: false,
  larvae_present: false,
  capped_brood_present: false,
  brood_frames: 0,
  store_frames: 0,
  supers_added: 0,
  supers_removed: 0,
  swarm_cells_found: 0,
  swarm_cells_destroyed: 0,
  feeding_type: null,
  feeding_kg: null,
  strength_score: 3,
  observations: '',
};

/** Starts an inspection from the current figures of the hive. */
export function inspectionFormFor(hive: BeHive): InspectionFormValue {
  return {
    ...EMPTY_INSPECTION_FORM,
    brood_frames: hive.brood_frames,
    store_frames: hive.store_frames,
    strength_score: hive.strength_score,
  };
}

/** A stepper change, kept inside [min, max]: the big +/- buttons of the glove mode. */
export function stepValue(value: number, delta: number, min = 0, max = 40): number {
  return Math.min(max, Math.max(min, value + delta));
}

/** Destroyed swarm cells cannot exceed the cells found; feeding needs its quantity. */
export function isInspectionFormValid(form: InspectionFormValue): boolean {
  return (
    form.swarm_cells_destroyed <= form.swarm_cells_found &&
    (form.feeding_type === null || (form.feeding_kg !== null && form.feeding_kg > 0)) &&
    form.strength_score >= 1 &&
    form.strength_score <= 5
  );
}

/** Swarming risk the way the API computes it: swarm cells left alive, or a crowded brood nest without supers. */
export function previewAlerts(
  form: InspectionFormValue,
  supersOnHive: number,
  swarmBroodFrames = 8,
): BeAlertCode[] {
  const alerts: BeAlertCode[] = [];
  const supers = Math.max(0, supersOnHive + form.supers_added - form.supers_removed);
  if (
    form.swarm_cells_found - form.swarm_cells_destroyed >= 1 ||
    (form.brood_frames >= swarmBroodFrames && supers === 0)
  ) {
    alerts.push('swarming_risk');
  }
  if (!form.queen_seen && !form.eggs_present && !form.larvae_present) {
    alerts.push('queenless');
  }
  if (form.strength_score <= 2) {
    alerts.push('weak_colony');
  }
  return alerts;
}

export function inspectionPayloadOf(form: InspectionFormValue): BeInspectionPayload {
  return {
    weather: blankToNull(form.weather),
    temperature_c: form.temperature_c,
    queen_seen: form.queen_seen,
    eggs_present: form.eggs_present,
    larvae_present: form.larvae_present,
    capped_brood_present: form.capped_brood_present,
    brood_frames: form.brood_frames,
    store_frames: form.store_frames,
    supers_added: form.supers_added,
    supers_removed: form.supers_removed,
    swarm_cells_found: form.swarm_cells_found,
    swarm_cells_destroyed: form.swarm_cells_destroyed,
    feeding_type: form.feeding_type,
    feeding_kg: form.feeding_type === null ? null : form.feeding_kg,
    strength_score: form.strength_score,
    observations: blankToNull(form.observations),
  };
}

// --- Veterinary treatment ---

export interface TreatmentFormValue {
  apiary_id: string | null;
  whole_apiary: boolean;
  hive_ids: string[];
  treatment_date: string;
  product: BeTreatmentPayload['product'];
  commercial_name: string;
  drug_batch: string;
  prescription_ref: string;
  veterinarian: string;
  dosage: string;
  application_method: string;
  withdrawal_days: number | null;
  notes: string;
}

export function emptyTreatmentForm(now: Date = new Date()): TreatmentFormValue {
  return {
    apiary_id: null,
    whole_apiary: true,
    hive_ids: [],
    treatment_date: todayParam(now),
    product: 'oxalic_acid_sublimated',
    commercial_name: '',
    drug_batch: '',
    prescription_ref: '',
    veterinarian: '',
    dosage: '',
    application_method: '',
    withdrawal_days: null,
    notes: '',
  };
}

export function isTreatmentFormValid(form: TreatmentFormValue): boolean {
  return (
    form.apiary_id !== null &&
    form.treatment_date !== '' &&
    (form.whole_apiary || form.hive_ids.length > 0) &&
    (form.withdrawal_days === null || form.withdrawal_days >= 0)
  );
}

export function treatmentPayloadOf(form: TreatmentFormValue): BeTreatmentPayload {
  return {
    apiary_id: form.apiary_id ?? '',
    whole_apiary: form.whole_apiary,
    hive_ids: form.whole_apiary ? [] : form.hive_ids,
    treatment_date: form.treatment_date,
    product: form.product,
    commercial_name: blankToNull(form.commercial_name),
    drug_batch: blankToNull(form.drug_batch),
    prescription_ref: blankToNull(form.prescription_ref),
    veterinarian: blankToNull(form.veterinarian),
    dosage: blankToNull(form.dosage),
    application_method: blankToNull(form.application_method),
    withdrawal_days: form.withdrawal_days,
    notes: blankToNull(form.notes),
  };
}

/** The day a withdrawal ends: treatment date plus the days, as `YYYY-MM-DD` (display of the preview before saving). */
export function withdrawalEnd(treatmentDate: string, days: number): string {
  const [year, month, day] = treatmentDate.split('-').map(Number);
  const end = new Date(Date.UTC(year, month - 1, day + days));
  return `${end.getUTCFullYear()}-${pad(end.getUTCMonth() + 1)}-${pad(end.getUTCDate())}`;
}

/** Whether a date falls inside a withdrawal (treatment date <= date < end date). */
export function isInsideWithdrawal(date: string, treatmentDate: string, endDate: string): boolean {
  return date >= treatmentDate && date < endDate;
}

// --- Movements ---

export interface MovementFormValue {
  kind: BeMovementPayload['kind'];
  origin_apiary_id: string | null;
  destination_apiary_id: string | null;
  destination_label: string;
  destination_registry_code: string;
  counterpart: string;
  target_flora: BeBotanicalOrigin | null;
  subject: BeMovementPayload['subject'];
  quantity: number;
  vehicle_plate: string;
  departure_date: string;
  return_date: string;
  notes: string;
}

export function emptyMovementForm(now: Date = new Date()): MovementFormValue {
  return {
    kind: 'nomadism',
    origin_apiary_id: null,
    destination_apiary_id: null,
    destination_label: '',
    destination_registry_code: '',
    counterpart: '',
    target_flora: null,
    subject: 'hives',
    quantity: 1,
    vehicle_plate: '',
    departure_date: todayParam(now),
    return_date: '',
    notes: '',
  };
}

/** Nomadism needs a destination and the target flora; sales and purchases need the counterpart. */
export function isMovementFormValid(form: MovementFormValue): boolean {
  if (form.origin_apiary_id === null || form.quantity < 1 || form.departure_date === '') {
    return false;
  }
  if (form.destination_apiary_id !== null && form.destination_apiary_id === form.origin_apiary_id) {
    return false;
  }
  if (form.return_date !== '' && form.return_date < form.departure_date) {
    return false;
  }
  if (form.kind === 'nomadism') {
    return (
      (form.destination_apiary_id !== null || form.destination_label.trim() !== '') &&
      form.target_flora !== null
    );
  }
  return form.counterpart.trim() !== '';
}

export function movementPayloadOf(form: MovementFormValue): BeMovementPayload {
  const nomadism = form.kind === 'nomadism';
  return {
    kind: form.kind,
    origin_apiary_id: form.origin_apiary_id ?? '',
    destination_apiary_id: form.destination_apiary_id,
    destination_label: blankToNull(form.destination_label),
    destination_registry_code: blankToNull(form.destination_registry_code),
    counterpart: nomadism ? null : blankToNull(form.counterpart),
    target_flora: nomadism ? form.target_flora : null,
    subject: form.subject,
    quantity: form.quantity,
    vehicle_plate: blankToNull(form.vehicle_plate.toUpperCase()),
    departure_date: form.departure_date,
    return_date: blankToNull(form.return_date),
    notes: blankToNull(form.notes),
  };
}

/** The census window of a country for a year, `{start, end}` as `YYYY-MM-DD`. */
export function censusWindow(
  year: number,
  window: { start: string; end: string } | undefined,
): { start: string; end: string } {
  return {
    start: `${year}-${window?.start ?? '11-01'}`,
    end: `${year}-${window?.end ?? '12-31'}`,
  };
}

// --- Honey room ---

export interface IntakeFormValue {
  apiary_id: string | null;
  harvested_on: string;
  botanical_origin: BeBotanicalOrigin | null;
  supers_count: number;
  gross_weight_kg: number | null;
  net_weight_kg: number | null;
  notes: string;
}

export function emptyIntakeForm(now: Date = new Date()): IntakeFormValue {
  return {
    apiary_id: null,
    harvested_on: todayParam(now),
    botanical_origin: null,
    supers_count: 1,
    gross_weight_kg: null,
    net_weight_kg: null,
    notes: '',
  };
}

export function isIntakeFormValid(form: IntakeFormValue): boolean {
  return (
    form.apiary_id !== null &&
    form.botanical_origin !== null &&
    form.harvested_on !== '' &&
    form.supers_count >= 1 &&
    form.gross_weight_kg !== null &&
    form.net_weight_kg !== null &&
    form.net_weight_kg >= 0 &&
    form.net_weight_kg <= form.gross_weight_kg
  );
}

export function intakePayloadOf(form: IntakeFormValue): BeIntakePayload {
  return {
    apiary_id: form.apiary_id ?? '',
    harvested_on: form.harvested_on,
    botanical_origin: form.botanical_origin ?? 'wildflower',
    supers_count: form.supers_count,
    gross_weight_kg: form.gross_weight_kg ?? 0,
    net_weight_kg: form.net_weight_kg ?? 0,
    notes: blankToNull(form.notes),
  };
}

export interface BatchFormValue {
  intake_ids: string[];
  extracted_on: string;
  botanical_origin: BeBotanicalOrigin | null;
  extracted_kg: number | null;
  hives_harvested: number | null;
  tank_code: string;
  process_notes: string;
}

export function emptyBatchForm(now: Date = new Date()): BatchFormValue {
  return {
    intake_ids: [],
    extracted_on: todayParam(now),
    botanical_origin: null,
    extracted_kg: null,
    hives_harvested: null,
    tank_code: '',
    process_notes: '',
  };
}

export function isBatchFormValid(form: BatchFormValue): boolean {
  return (
    form.intake_ids.length > 0 &&
    form.extracted_on !== '' &&
    (form.extracted_kg === null || form.extracted_kg > 0)
  );
}

export function batchPayloadOf(form: BatchFormValue): BeBatchPayload {
  return {
    intake_ids: form.intake_ids,
    extracted_on: form.extracted_on,
    botanical_origin: form.botanical_origin,
    extracted_kg: form.extracted_kg,
    hives_harvested: form.hives_harvested,
    tank_code: blankToNull(form.tank_code),
    process_notes: blankToNull(form.process_notes),
  };
}

export interface AnalysisFormValue {
  tank_code: string;
  decanted_on: string;
  moisture_pct: number | null;
  hmf_mg_kg: number | null;
  organoleptic_notes: string;
}

export function analysisPayloadOf(form: AnalysisFormValue): BeAnalysisPayload {
  return {
    tank_code: blankToNull(form.tank_code),
    decanted_on: blankToNull(form.decanted_on),
    moisture_pct: form.moisture_pct,
    hmf_mg_kg: form.hmf_mg_kg,
    organoleptic_notes: blankToNull(form.organoleptic_notes),
  };
}

/** Status of the moisture (refractometer, %) against the voluntary and the statutory limits. */
export function moistureStatus(value: number | null, warning = 18, limit = 20): BeQualityStatus {
  if (value === null) {
    return 'unknown';
  }
  return value > limit ? 'critical' : value > warning ? 'warning' : 'ok';
}

/** Status of the HMF (mg/kg): a warning from 30 mg/kg, critical above the 40 mg/kg ceiling. */
export function hmfStatus(value: number | null, warning = 30, limit = 40): BeQualityStatus {
  if (value === null) {
    return 'unknown';
  }
  return value > limit ? 'critical' : value >= warning ? 'warning' : 'ok';
}

export interface JarringFormValue {
  jarred_on: string;
  jar_format_g: number;
  jars_count: number;
  origin_country: BeCountry | null;
  warehouse_id: string | null;
  jar_product_id: string | null;
  cap_product_id: string | null;
  label_product_id: string | null;
}

export function emptyJarringForm(now: Date = new Date()): JarringFormValue {
  return {
    jarred_on: todayParam(now),
    jar_format_g: 500,
    jars_count: 1,
    origin_country: null,
    warehouse_id: null,
    jar_product_id: null,
    cap_product_id: null,
    label_product_id: null,
  };
}

export function isJarringFormValid(form: JarringFormValue): boolean {
  return (
    form.jarred_on !== '' &&
    form.jar_format_g > 0 &&
    form.jars_count >= 1 &&
    (form.warehouse_id === null || form.jar_product_id !== null)
  );
}

export function jarringPayloadOf(form: JarringFormValue): BeJarringPayload {
  return { ...form };
}

// --- Agricultural tax ---

export interface TaxFormValue {
  country: BeCountry;
  regime: BeTaxProfilePayload['regime'];
  annual_turnover: number | null;
  overrides: Record<string, number | null>;
}

export function taxFormOf(profile: BeTaxProfile): TaxFormValue {
  return {
    country: profile.country,
    regime: profile.regime,
    annual_turnover: toNumber(profile.annual_turnover),
    overrides: { ...profile.compensation_overrides },
  };
}

/** Regimes of a country: the Italian producer chooses among three, Switzerland has a single one. */
export function regimesOf(country: BeCountry): BeTaxProfilePayload['regime'][] {
  return country === 'CH' ? ['standard'] : ['special_agricultural', 'exemption', 'ordinary'];
}

export function taxProfilePayloadOf(form: TaxFormValue): BeTaxProfilePayload {
  const overrides = Object.fromEntries(
    Object.entries(form.overrides).filter(
      (entry): entry is [string, number] => entry[1] !== null && entry[1] !== undefined,
    ),
  );
  return {
    country: form.country,
    regime: form.regime,
    annual_turnover: form.annual_turnover,
    compensation_overrides: Object.keys(overrides).length > 0 ? overrides : null,
  };
}

// --- Translation keys ---

export function alertKey(code: string): string {
  return `beekeeping.alert.${code}`;
}

export function warningKey(code: string): string {
  return `beekeeping.warning.${code}`;
}

export function taxNoteKey(code: string): string {
  return `beekeeping.taxNote.${code}`;
}

export function originKey(origin: string): string {
  return `beekeeping.origin.${origin}`;
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  PwBillingStatus,
  PwChecklistItem,
  PwComplianceStatus,
  PwConsumableUnit,
  PwContractStatus,
  PwDosingPrescription,
  PwDosingUnit,
  PwInputParameterKey,
  PwInvoiceChannel,
  PwParameterDefinition,
  PwParameterKey,
  PwProblem,
  PwReadings,
  PwReadingsInput,
  PwSeverity,
  PwVisitStatus,
  PwVisitType,
  PwWaterBalanceState,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): the operations and finance roles write. */
export const POOL_WELLNESS_MODULE = 'pool_wellness';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface PwOutcome {
  ok: boolean;
  /** Code of the refusal (`POOL.ERR.<code>`), null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API. */
  message: string | null;
  /** Context of the problem (the placeholders of the `POOL.ERR.<code>` text). */
  context: Record<string, string | number | null>;
}

export const PW_OK: PwOutcome = { ok: true, code: null, message: null, context: {} };

/** What a screen shows after a write: a success message or the refusal of the API. */
export interface PwFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  /** Parameters of the key (the context of the problem). */
  params: Record<string, string | number>;
  /** Message of the API, preferred to the key when present. */
  text: string | null;
}

export const PW_UNKNOWN_ERROR_KEY = 'POOL.UI.error.unknown';

export function problemOf(error: unknown): PwProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' && !(body instanceof Blob)
    ? (body as PwProblem)
    : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): PwOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const message = problem?.message?.trim() ? problem.message : firstFieldError;
  return {
    ok: false,
    code: problem?.code ?? null,
    message: message ?? null,
    context: problem?.context ?? {},
  };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<PwOutcome> {
  try {
    await work();
    return PW_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** Placeholders of a translation: a null or undefined value would reach the text as "null". */
export function cleanParams(
  params: Record<string, string | number | null | undefined>,
): Record<string, string | number> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    clean[key] = value ?? '';
  }
  return clean;
}

export function feedbackOf(outcome: PwOutcome, successKey: string): PwFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, params: {}, text: null }
    : {
        type: 'error',
        key: outcome.code ? `POOL.ERR.${outcome.code}` : PW_UNKNOWN_ERROR_KEY,
        params: cleanParams(outcome.context),
        text: outcome.message,
      };
}

// --- Values and dates ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A number the user typed, null when the field is empty or not a number. */
export function numberOrNull(value: number | string | null | undefined): number | null {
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

/** Drops the null keys of a payload so that the API applies its own defaults. */
export function withoutNulls<T extends object>(source: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(source) as [keyof T, T[keyof T]][]) {
    if (value !== null && value !== undefined && value !== '') {
      result[key] = value;
    }
  }
  return result;
}

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

/** Value of a `datetime-local` input for a moment ("YYYY-MM-DDTHH:mm"). */
export function toLocalDateTime(date: Date = new Date()): string {
  const hours = `${date.getHours()}`.padStart(2, '0');
  const minutes = `${date.getMinutes()}`.padStart(2, '0');
  return `${toIsoDate(date)}T${hours}:${minutes}`;
}

/** ISO 8601 instant of a `datetime-local` value, null when empty or invalid. */
export function localToIso(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Whole days from `from` to `to` (negative when `to` is before `from`). */
export function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T12:00:00`).getTime();
  const end = new Date(`${to}T12:00:00`).getTime();
  return Math.round((end - start) / 86_400_000);
}

/** Whether a period is usable: both dates set and the end not before the start. */
export function isValidPeriod(from: string, to: string): boolean {
  return from !== '' && to !== '' && from <= to;
}

/** Monday of the week of a date (the routes are planned Monday to Sunday). */
export function weekStartOf(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return toIsoDate(date);
}

/** Monday of the week that is `delta` weeks away from the given one. */
export function shiftWeek(weekStart: string, delta: number): string {
  return addDays(weekStart, delta * 7);
}

/** Season year the calendar is in (the contracts are sold per season). */
export function seasonYearOf(now: Date = new Date()): number {
  return now.getFullYear();
}

/** First and last day of a season (the calendar year). */
export function seasonBounds(year: number): { starts_on: string; ends_on: string } {
  return { starts_on: `${year}-01-01`, ends_on: `${year}-12-31` };
}

// --- Status colours and icons (the screens always add the text of the status: colour is never the only cue) ---

export function complianceColor(status: PwComplianceStatus | null): string {
  switch (status) {
    case 'COMPLIANT':
      return 'green';
    case 'WARNING':
      return 'orange';
    case 'NON_COMPLIANT_CRITICAL':
      return 'red';
    default:
      return 'default';
  }
}

export function complianceIcon(status: PwComplianceStatus | null): string {
  switch (status) {
    case 'COMPLIANT':
      return 'fa-solid fa-circle-check';
    case 'WARNING':
      return 'fa-solid fa-triangle-exclamation';
    case 'NON_COMPLIANT_CRITICAL':
      return 'fa-solid fa-circle-xmark';
    default:
      return 'fa-solid fa-circle-question';
  }
}

export function severityColor(severity: PwSeverity): string {
  return severity === 'CRITICAL' ? 'red' : 'orange';
}

export function severityIcon(severity: PwSeverity): string {
  return severity === 'CRITICAL' ? 'fa-solid fa-circle-xmark' : 'fa-solid fa-triangle-exclamation';
}

export function contractStatusColor(status: PwContractStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'DRAFT':
      return 'blue';
    case 'EXPIRED':
      return 'orange';
    default:
      return 'default';
  }
}

export function visitStatusColor(status: PwVisitStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'green';
    case 'PLANNED':
      return 'blue';
    default:
      return 'default';
  }
}

export function billingStatusColor(status: PwBillingStatus): string {
  switch (status) {
    case 'INVOICED':
      return 'green';
    case 'PENDING_INVOICE':
      return 'orange';
    default:
      return 'default';
  }
}

export function balanceStateIcon(state: PwWaterBalanceState | null): string {
  switch (state) {
    case 'BALANCED':
      return 'fa-solid fa-circle-check';
    case 'CORROSIVE':
      return 'fa-solid fa-arrow-down';
    case 'SCALE_FORMING':
      return 'fa-solid fa-arrow-up';
    default:
      return 'fa-solid fa-circle-question';
  }
}

export function balanceStateColor(state: PwWaterBalanceState | null): string {
  return state === 'BALANCED' ? 'green' : state === null ? 'default' : 'orange';
}

// --- Langelier saturation index gauge ---

/** The gauge scale: below the minimum water is strongly corrosive, above the maximum strongly scale forming. */
export const LSI_GAUGE_MIN = -2;
export const LSI_GAUGE_MAX = 2;
/** The balanced band the gauge draws (the state itself always comes from the API). */
export const LSI_BALANCED_MIN = -0.3;
export const LSI_BALANCED_MAX = 0.3;

/** Position of an index on the gauge as a percentage of its width (0 left, 100 right); the index is clamped to the scale. */
export function lsiGaugePosition(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const clamped = Math.min(LSI_GAUGE_MAX, Math.max(LSI_GAUGE_MIN, value));
  return Math.round(((clamped - LSI_GAUGE_MIN) / (LSI_GAUGE_MAX - LSI_GAUGE_MIN)) * 1000) / 10;
}

/** Needle angle of the half circle gauge in degrees: -90 is the far left, 0 the top, 90 the far right. */
export function lsiNeedleAngle(value: number | null): number | null {
  const position = lsiGaugePosition(value);
  return position === null ? null : Math.round((position / 100) * 180 - 90);
}

/** The three bands of the gauge as percentages of its width. */
export function lsiBands(): { corrosive: number; balanced: number; scale: number } {
  const total = LSI_GAUGE_MAX - LSI_GAUGE_MIN;
  const corrosive = ((LSI_BALANCED_MIN - LSI_GAUGE_MIN) / total) * 100;
  const balanced = ((LSI_BALANCED_MAX - LSI_BALANCED_MIN) / total) * 100;
  return { corrosive, balanced, scale: 100 - corrosive - balanced };
}

/** Point of the half circle gauge (viewBox 0..200 x 0..110, centre 100,100) at an angle in degrees. */
export function gaugePoint(angle: number, radius: number): { x: number; y: number } {
  const radians = (angle * Math.PI) / 180;
  return {
    x: Math.round((100 + radius * Math.sin(radians)) * 100) / 100,
    y: Math.round((100 - radius * Math.cos(radians)) * 100) / 100,
  };
}

/** SVG path of an arc of the half circle gauge between two percentages of its width. */
export function gaugeArc(fromPercent: number, toPercent: number, radius = 80): string {
  const start = gaugePoint((fromPercent / 100) * 180 - 90, radius);
  const end = gaugePoint((toPercent / 100) * 180 - 90, radius);
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y}`;
}

// --- Readings and unit formatting ---

export const PW_INPUT_PARAMETER_KEYS: readonly PwInputParameterKey[] = [
  'ph',
  'free_chlorine_mg_l',
  'total_chlorine_mg_l',
  'cyanuric_acid_mg_l',
  'total_alkalinity_tac_mg_l',
  'calcium_hardness_th_mg_l',
  'redox_potential_mv',
  'salinity_g_l',
  'tds_mg_l',
  'water_temperature_celsius',
  'ambient_temperature_celsius',
];

/** Fallback of the unit and the decimals of a parameter when the dictionary does not list it. */
export function parameterDefinition(
  definitions: readonly PwParameterDefinition[],
  key: PwParameterKey,
): PwParameterDefinition {
  return definitions.find((definition) => definition.key === key) ?? { key, unit: '', decimals: 1 };
}

/** The readings the user filled in, ready for the API: empty fields are dropped, the combined chlorine is never sent. */
export function readingsPayload(draft: PwReadingsInput): PwReadingsInput {
  const payload: PwReadingsInput = {};
  for (const key of PW_INPUT_PARAMETER_KEYS) {
    const value = draft[key];
    if (value !== null && value !== undefined && Number.isFinite(value)) {
      payload[key] = value;
    }
  }
  return payload;
}

/** The pH is the only reading the evaluation requires. */
export function canEvaluate(readings: PwReadingsInput, volume: number | null): boolean {
  const ph = readings.ph;
  return ph !== null && ph !== undefined && Number.isFinite(ph) && volume !== null && volume > 0;
}

/** A number with the decimals of its parameter ("7.40"), a dash when there is no value. */
export function formatReading(
  value: number | null | undefined,
  decimals: number,
  locale?: string,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return value.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** An amount with at most `maxDecimals` decimals and no trailing zeros ("1.5"). */
export function formatAmount(value: number, maxDecimals = 2, locale?: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: maxDecimals });
}

/** An amount with its display unit ("1.5 kg"). */
export function formatQuantity(value: number, unit: string, locale?: string): string {
  return `${formatAmount(value, 2, locale)} ${unit}`;
}

/** Name shown for a dosing line: the ERP product when linked, else the catalogue name of the chemical. */
export function productName(
  item: { product_name: string | null; chemical_code: string | null },
  translate: (key: string) => string,
): string {
  if (item.product_name) {
    return item.product_name;
  }
  return item.chemical_code ? translate(`POOL.CHEM.${item.chemical_code}`) : '';
}

/** Placeholders of the instruction text of a prescription (`POOL.DOSE.<TARGET>`): the amount is the human readable one (kg, l). */
export function doseParams(
  prescription: PwDosingPrescription,
  product: string,
  locale?: string,
): Record<string, string | number> {
  const { params } = prescription;
  return cleanParams({
    ...params,
    amount: formatAmount(prescription.display_amount, 2, locale),
    unit: prescription.display_unit,
    product,
    from: params.from === null ? null : formatAmount(params.from, 2, locale),
    to: params.to === null ? null : formatAmount(params.to, 2, locale),
    volume: formatAmount(params.volume, 1, locale),
    delta: params.delta === null ? null : formatAmount(params.delta, 2, locale),
  });
}

/** The unit of a consumable that matches the unit of a chemical of the dictionary. */
export function consumableUnitOf(unit: PwDosingUnit): PwConsumableUnit {
  return unit === 'G' ? 'G' : 'ML';
}

/** Whether a reading of the register entry is one of the parameters outside the limits. */
export function isOutOfSpec(
  entry: { out_of_spec_parameters: readonly string[] },
  key: PwParameterKey,
): boolean {
  return entry.out_of_spec_parameters.includes(key);
}

/** Readings of a log as rows, in the order of the parameters, with the ones that have a value. */
export function readingRows(
  readings: PwReadings | null | undefined,
  definitions: readonly PwParameterDefinition[],
): { key: PwParameterKey; value: number; unit: string; decimals: number }[] {
  const rows: { key: PwParameterKey; value: number; unit: string; decimals: number }[] = [];
  for (const definition of definitions) {
    const value = readings?.[definition.key];
    if (value !== null && value !== undefined) {
      rows.push({
        key: definition.key,
        value,
        unit: definition.unit,
        decimals: definition.decimals,
      });
    }
  }
  return rows;
}

// --- Checklists ---

/** Step codes of the checklist of a visit type (the dictionary lists them per type). */
export function checklistCodes(
  checklists: Record<string, string[]> | undefined,
  visitType: PwVisitType,
): string[] {
  return checklists?.[visitType] ?? [];
}

/** One item per step code, keeping what the visit already stored for the step. */
export function blankChecklist(
  codes: readonly string[],
  stored: readonly PwChecklistItem[] = [],
): PwChecklistItem[] {
  return codes.map((code) => {
    const existing = stored.find((item) => item.code === code);
    return { code, done: existing?.done ?? false, note: existing?.note ?? '' };
  });
}

/** The checklist as the API wants it: the empty notes are left out. */
export function checklistPayload(items: readonly PwChecklistItem[]): PwChecklistItem[] {
  return items.map((item) => {
    const note = blankToNull(item.note ?? '');
    return note === null
      ? { code: item.code, done: item.done }
      : { code: item.code, done: item.done, note };
  });
}

export function checklistProgress(items: readonly PwChecklistItem[]): {
  done: number;
  total: number;
  percent: number;
} {
  const done = items.filter((item) => item.done).length;
  return {
    done,
    total: items.length,
    percent: items.length === 0 ? 0 : Math.round((done / items.length) * 100),
  };
}

// --- Photos ---

export const PW_PHOTO_MAX_BYTES = 3 * 1024 * 1024;
export const PW_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** A photo the API accepts: JPEG, PNG or WebP of at most 3 MB. */
export function isAcceptablePhoto(file: { type: string; size: number }): boolean {
  return (
    (PW_PHOTO_MIME_TYPES as readonly string[]).includes(file.type) &&
    file.size <= PW_PHOTO_MAX_BYTES
  );
}

/** Reads a file as a base64 data URL. */
export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// --- Photometer import ---

/** The vendor payload pasted by the operator: a JSON object, null when the text is not one. */
export function parseVendorPayload(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

// --- Routes of the campaign planner ---

/** Number of planned visits that are not completed yet. */
export function openVisits(totals: { planned: number; completed: number }): number {
  return Math.max(0, totals.planned - totals.completed);
}

/** Default window of a campaign: from today to two weeks ahead. */
export function defaultCampaignWindow(now: Date = new Date()): { from: string; to: string } {
  const from = todayIso(now);
  return { from, to: addDays(from, 14) };
}

/** Splits a comma or line separated list typed by the user ("6900, 6901") into trimmed, distinct values. */
export function splitList(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\n,;]+/)
        .map((part) => part.trim())
        .filter((part) => part !== ''),
    ),
  ];
}

// --- Invoicing channels and printable documents ---

/** The invoicing channels are legal formats and keep their names in every language. */
export function invoiceChannelLabel(channel: PwInvoiceChannel): string {
  return channel === 'FATTURAPA' ? 'FatturaPA' : 'QR-Bill';
}

/** Opens a blob (the printable report) in a new tab; the object URL is released once the tab had time to load it. */
export function openBlobInTab(blob: Blob, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const view = doc.defaultView;
  view?.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A corrective action text as a plain label: the placeholders of the text have no value outside an evaluation. */
export function actionLabel(text: string): string {
  return text.replace(/\{[A-Za-z0-9_]+\}/g, '…');
}

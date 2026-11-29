import { HttpErrorResponse } from '@angular/common/http';
import {
  DairyCareScope,
  DairyCareType,
  DairyDeliveryPayload,
  DairyEnumOption,
  DairyPricingTier,
  DairyProblem,
  DairySession,
  DairyTraceNode,
  DairyTraceNodeType,
  DairyWheelStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): intake, batches, cellar and read access to the rest. */
export const DAIRY_CHEESE_MODULE = 'dairy_cheese';

/** Module key of the `settle` ability: approve the monthly settlements and create the billing documents. */
export const DAIRY_CHEESE_SETTLE_MODULE = 'dairy_cheese_settle';

/** Module key of the `regulatory` ability: generate and mark the DBMilch.ch / SIAN filings. */
export const DAIRY_CHEESE_REGULATORY_MODULE = 'dairy_cheese_regulatory';

/** Default density of raw cow milk (kg per liter) the API applies when none is sent. */
export const DEFAULT_MILK_DENSITY = 1.032;

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface DairyOutcome {
  ok: boolean;
  /** Translation key of the refusal (`DAIRY.ERROR.<CODE>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
}

export const DAIRY_OK: DairyOutcome = { ok: true, errorKey: null, detail: null, errors: {} };

export function errorKey(code: string | null | undefined): string {
  return `DAIRY.ERROR.${(code ? code : 'generic').toUpperCase()}`;
}

/** Key of the label of an enumeration value: `DAIRY.ENUM.<ENUM>.<VALUE>`. */
export function enumKey(group: string, value: string | null | undefined): string {
  return `DAIRY.ENUM.${group.toUpperCase()}.${(value ?? '').toUpperCase()}`;
}

/** Key of a quality flag or an import anomaly code. */
export function flagKey(code: string): string {
  return `DAIRY.FLAG.${code.toUpperCase()}`;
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
export async function problemOf(error: unknown): Promise<DairyProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as DairyProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as DairyProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<DairyOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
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

/** Rounds to the given number of decimals (half away from zero) without binary noise. */
export function round(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Mass of a milk quantity: liters times density. */
export function litersToKg(liters: number | null, density: number | null): number {
  if (liters === null || liters <= 0) {
    return 0;
  }
  return round(liters * (density !== null && density > 0 ? density : DEFAULT_MILK_DENSITY));
}

/** Percentage lost between an initial and a current weight. */
export function weightLossPct(initialKg: number | null, currentKg: number | null): number {
  if (initialKg === null || currentKg === null || initialKg <= 0) {
    return 0;
  }
  return round(((initialKg - currentKg) / initialKg) * 100, 2);
}

/** Share of a part in a total, in percent. */
export function sharePct(part: number | null, total: number | null): number {
  if (part === null || total === null || total <= 0) {
    return 0;
  }
  return round((part / total) * 100, 1);
}

export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a date in local time. */
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function today(): string {
  return isoDate(new Date());
}

/** `YYYY-MM` of a date in local time. */
export function periodOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function currentPeriod(): string {
  return periodOf(new Date());
}

/** The month before the given `YYYY-MM` period (the one the monthly filings and settlements usually cover). */
export function previousPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return periodOf(new Date(year, month - 2, 1));
}

export function isPeriod(value: string | null | undefined): boolean {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** First and last day (`YYYY-MM-DD`) of a `YYYY-MM` period. */
export function periodRange(period: string): { from: string; to: string } {
  const [year, month] = period.split('-').map(Number);
  return { from: isoDate(new Date(year, month - 1, 1)), to: isoDate(new Date(year, month, 0)) };
}

// --- Enumerations and labels ---

/** Enum options of the lookups as plain values; falls back to the given list when the lookups are not loaded yet. */
export function optionValues(
  options: DairyEnumOption[] | undefined,
  fallback: readonly string[],
): string[] {
  return options && options.length > 0 ? options.map((option) => option.value) : [...fallback];
}

/** Tag colour of a status in the lists (NG-ZORRO preset colours). */
export function statusColor(status: string): string {
  switch (status) {
    case 'accepted':
    case 'approved':
    case 'completed':
    case 'paid':
    case 'done':
    case 'submitted':
    case 'active':
    case 'negative':
    case 'first_category':
      return 'green';
    case 'quarantined':
    case 'rejected':
    case 'positive':
    case 'recalled':
    case 'failed':
    case 'discard':
    case 'out_of_service':
      return 'red';
    case 'draft':
    case 'open':
    case 'registered':
    case 'scheduled':
    case 'brine':
    case 'cleaning':
    case 'second_category':
      return 'orange';
    case 'in_production':
    case 'aging':
    case 'invoiced':
    case 'generated':
      return 'blue';
    default:
      return 'default';
  }
}

/** Colour band of a wheel by its age in months (0-6 young, 6-12, 12-24, 24-36, 36+ extra old). */
export function ageBand(ageMonths: number): 'young' | 'mid' | 'mature' | 'old' | 'extra' {
  if (ageMonths < 6) {
    return 'young';
  }
  if (ageMonths < 12) {
    return 'mid';
  }
  if (ageMonths < 24) {
    return 'mature';
  }
  if (ageMonths < 36) {
    return 'old';
  }
  return 'extra';
}

export const AGE_BAND_COLORS: Record<ReturnType<typeof ageBand>, string> = {
  young: '#fff1b8',
  mid: '#ffd666',
  mature: '#faad14',
  old: '#d48806',
  extra: '#873800',
};

/** Fill of a cell of the rack map: red for an overdue care, the age colour otherwise, grey for a sold or empty slot. */
export function cellColor(
  wheel: { age_months: number; status: DairyWheelStatus; overdue: boolean } | null,
): string {
  if (wheel === null || wheel.status === 'sold') {
    return '#f0f0f0';
  }
  if (wheel.status === 'recalled') {
    return '#ff4d4f';
  }
  return AGE_BAND_COLORS[ageBand(wheel.age_months)];
}

/** Whether a care type can be recorded for a whole shelf, rack or batch at once. */
export function isBatchCare(type: DairyCareType): boolean {
  return type !== 'expert_grading' && type !== 'piercing';
}

export function scopeLabelKey(scope: DairyCareScope): string {
  return enumKey('care_scope', scope);
}

// --- Plaque serials and batches ---

/** Number of wheels a casein plaque range covers (0 when it is invalid). */
export function plaqueCount(from: number | null, to: number | null): number {
  if (from === null || to === null || !Number.isInteger(from) || !Number.isInteger(to)) {
    return 0;
  }
  return from >= 0 && to >= from ? to - from + 1 : 0;
}

/** The serial of a plaque: prefix and zero padded number. */
export function plaqueSerial(prefix: string, value: number, width = 6): string {
  return `${prefix}${String(value).padStart(width, '0')}`;
}

/** Yield of a batch in percent of the milk used. */
export function yieldPct(yieldKg: number | null, milkKg: number | null): number {
  if (yieldKg === null || milkKg === null || milkKg <= 0) {
    return 0;
  }
  return round((yieldKg / milkKg) * 100, 2);
}

/** Row of the vat step 1: a tank with the liters drawn from it. */
export interface TankDrawRow {
  tankId: string;
  liters: number | null;
}

/** The draws that carry milk and fit the volume of their tank; the tanks missing from `volumes` are not checked. */
export function validDraws(
  rows: TankDrawRow[],
  volumes: Record<string, number>,
): { tank_id: string; liters: number }[] {
  return rows
    .filter(
      (row) =>
        row.tankId !== '' &&
        row.liters !== null &&
        row.liters > 0 &&
        (volumes[row.tankId] === undefined || row.liters <= volumes[row.tankId]),
    )
    .map((row) => ({ tank_id: row.tankId, liters: row.liters as number }));
}

// --- Quick-entry intake grid ---

export interface IntakeRow {
  breederId: string;
  tankId: string;
  session: DairySession;
  liters: number | null;
  temperatureC: number | null;
}

export function emptyIntakeRow(session: DairySession = 'morning', tankId = ''): IntakeRow {
  return { breederId: '', tankId, session, liters: null, temperatureC: null };
}

export function isIntakeRowComplete(row: IntakeRow): boolean {
  return row.breederId !== '' && row.tankId !== '' && row.liters !== null && row.liters > 0;
}

/** The payloads of the complete rows of the grid for one collection date, route and tanker. */
export function intakePayloads(
  rows: IntakeRow[],
  context: { date: string; routeCode: string; tankerPlate: string },
): DairyDeliveryPayload[] {
  return rows.filter(isIntakeRowComplete).map((row) => ({
    breeder_id: row.breederId,
    tank_id: row.tankId,
    collection_date: context.date,
    session: row.session,
    liters: row.liters as number,
    temperature_c: row.temperatureC,
    route_code: blankToNull(context.routeCode),
    tanker_plate: blankToNull(context.tankerPlate),
  }));
}

// --- Pricing grids ---

export function emptyTier(): DairyPricingTier {
  return { component: 'fat', from_value: 0, to_value: null, adjustment_per_kg: 0 };
}

/** Whether tiers of one component overlap (the API refuses them; the editor warns first). */
export function tiersOverlap(tiers: DairyPricingTier[]): boolean {
  const byComponent = new Map<string, { from: number; to: number }[]>();
  for (const tier of tiers) {
    const from = toNumber(tier.from_value) ?? 0;
    const to = toNumber(tier.to_value) ?? Number.POSITIVE_INFINITY;
    const list = byComponent.get(tier.component) ?? [];
    if (list.some((other) => from < other.to && other.from < to)) {
      return true;
    }
    list.push({ from, to });
    byComponent.set(tier.component, list);
  }
  return false;
}

// --- Weight loss curves ---

/** Theoretical loss (percent) at an age by linear interpolation of the curve points (clamped to the ends). */
export function curveLossAt(
  points: { age_months: number; loss_pct: string | number }[],
  age: number,
): number {
  const sorted = points
    .map((point) => ({ age: point.age_months, loss: toNumber(point.loss_pct) ?? 0 }))
    .sort((a, b) => a.age - b.age);
  if (sorted.length === 0) {
    return 0;
  }
  if (age <= sorted[0].age) {
    return sorted[0].loss;
  }
  const last = sorted[sorted.length - 1];
  if (age >= last.age) {
    return last.loss;
  }
  for (let index = 1; index < sorted.length; index++) {
    const upper = sorted[index];
    const lower = sorted[index - 1];
    if (age <= upper.age) {
      const ratio = (age - lower.age) / (upper.age - lower.age);
      return round(lower.loss + (upper.loss - lower.loss) * ratio, 2);
    }
  }
  return last.loss;
}

// --- Sale weighing ---

/** Variance of a sale: the weighed kilos against the book weight (negative when the wheel weighs less). */
export function saleVariance(weighedKg: number | null, bookKg: string | number | null): number {
  const book = toNumber(bookKg);
  if (weighedKg === null || book === null) {
    return 0;
  }
  return round(weighedKg - book);
}

// --- Traceability ---

export const TRACE_NODE_ORDER: DairyTraceNodeType[] = [
  'farmer',
  'delivery',
  'test',
  'tank',
  'batch',
  'wheel',
  'customer',
];

/** The nodes of a lineage tree flattened with their depth, for the indented list. */
export function flattenTrace(
  node: DairyTraceNode,
  depth = 0,
): { node: DairyTraceNode; depth: number }[] {
  return [{ node, depth }, ...node.children.flatMap((child) => flattenTrace(child, depth + 1))];
}

/** How many nodes of each type a lineage tree holds. */
export function countByType(node: DairyTraceNode): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const entry of flattenTrace(node)) {
    counts[entry.node.type] = (counts[entry.node.type] ?? 0) + 1;
  }
  return counts;
}

export function traceIcon(type: DairyTraceNodeType): string {
  switch (type) {
    case 'farmer':
      return 'fa-solid fa-cow';
    case 'delivery':
      return 'fa-solid fa-truck-droplet';
    case 'test':
      return 'fa-solid fa-flask';
    case 'tank':
      return 'fa-solid fa-database';
    case 'batch':
      return 'fa-solid fa-mortar-pestle';
    case 'wheel':
      return 'fa-solid fa-circle';
    case 'customer':
      return 'fa-solid fa-user-tag';
  }
}

/** Value of a numeric field of the node meta (the API puts kg, dates and codes there). */
export function metaText(node: DairyTraceNode, key: string): string {
  const value = node.meta[key];
  return value === undefined || value === null ? '' : String(value);
}

// --- Anomalies of a quality test ---

export const SCC_LIMIT = 400000;
export const TBC_LIMIT = 100000;

/** The flags the UI raises before the API answers, so a manual entry shows its anomalies live. */
export function localQualityFlags(test: {
  inhibitors: string;
  scc_cells_ml?: number | null;
  tbc_cfu_ml?: number | null;
  freezing_point_c?: number | null;
}): string[] {
  const flags: string[] = [];
  if (test.inhibitors === 'positive') {
    flags.push('inhibitor_positive');
  }
  if ((test.scc_cells_ml ?? 0) > SCC_LIMIT) {
    flags.push('scc_high');
  }
  if ((test.tbc_cfu_ml ?? 0) > TBC_LIMIT) {
    flags.push('tbc_high');
  }
  if (test.freezing_point_c !== null && test.freezing_point_c !== undefined) {
    if (test.freezing_point_c > -0.505) {
      flags.push('freezing_point_anomaly');
    }
  }
  return flags;
}

/** A choice of the target of a care operation: a rack, a shelf or a vat batch. */
export interface TargetOption {
  id: string;
  label: string;
}

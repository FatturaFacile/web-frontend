import { HttpErrorResponse } from '@angular/common/http';
import {
  EQ_LIMBS,
  EQ_PPE_STAGE_KEYS,
  EqBoxStatus,
  EqBoxZone,
  EqComplianceStatus,
  EqCryoMap,
  EqCycle,
  EqExam,
  EqFeedItem,
  EqLameness,
  EqLimb,
  EqLimbMarker,
  EqMarker,
  EqPpeExercise,
  EqPpeFlexionTest,
  EqPpeGait,
  EqPpeMovement,
  EqPpeProjectionFinding,
  EqPpeRest,
  EqPpeStageKey,
  EqProblem,
  EqRevStatus,
  EqSharePayload,
  EqSilhouette,
  EqStraw,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and operations managers write. */
export const EQUINE_MODULE = 'equine';

/** Pattern of a UELN: 3 digits of the country followed by 12 alphanumeric characters. */
export const UELN_PATTERN = /^\d{3}[0-9A-Z]{12}$/;
/** Pattern of an ISO 11784 microchip: 15 digits. */
export const MICROCHIP_PATTERN = /^\d{15}$/;

export function isValidUeln(value: string | null | undefined): boolean {
  return value === null || value === undefined || value === '' || UELN_PATTERN.test(value);
}

export function isValidMicrochip(value: string | null | undefined): boolean {
  return value === null || value === undefined || value === '' || MICROCHIP_PATTERN.test(value);
}

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface EqOutcome {
  ok: boolean;
  /** Code of the refusal (`food_chain_locked`, `shares_must_total_100`, ...), null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API. */
  message: string | null;
}

export const EQ_OK: EqOutcome = { ok: true, code: null, message: null };

/** What a screen shows after a write: a success message or the refusal of the API. */
export interface EqFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  /** Message of the API, preferred to the key when present. */
  text: string | null;
}

export const EQ_UNKNOWN_ERROR_KEY = 'EQUINE.UI.error.unknown';

export function problemOf(error: unknown): EqProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as EqProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): EqOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const message = problem?.message?.trim() ? problem.message : firstFieldError;
  return { ok: false, code: problem?.code ?? null, message: message ?? null };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<EqOutcome> {
  try {
    await work();
    return EQ_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: EqOutcome, successKey: string): EqFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : { type: 'error', key: EQ_UNKNOWN_ERROR_KEY, text: outcome.message };
}

// --- Values and dates ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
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

/** First day of the month of a date. */
export function monthStart(now: Date = new Date()): string {
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

/** Last day of the month of a date. */
export function monthEnd(now: Date = new Date()): string {
  return toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
}

/** Whole days from `from` to `to` (negative when `to` is before `from`). */
export function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T12:00:00`).getTime();
  const end = new Date(`${to}T12:00:00`).getTime();
  return Math.round((end - start) / 86_400_000);
}

/** Hours left until an instant, never negative (the 48 h window of a live foal guarantee). */
export function hoursUntil(deadlineIso: string | null, now: Date = new Date()): number | null {
  if (deadlineIso === null) {
    return null;
  }
  const deadline = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadline)) {
    return null;
  }
  return Math.max(0, Math.round((deadline - now.getTime()) / 3_600_000));
}

// --- Colours ---

export function complianceColor(status: EqComplianceStatus): string {
  switch (status) {
    case 'OK':
      return 'green';
    case 'DUE_SOON':
      return 'orange';
    case 'OVERDUE':
      return 'red';
    default:
      return 'default';
  }
}

export function revStatusColor(status: EqRevStatus): string {
  switch (status) {
    case 'TRANSMITTED':
      return 'green';
    case 'PENDING':
      return 'orange';
    case 'FAILED':
      return 'red';
    default:
      return 'default';
  }
}

export function boxStatusColor(status: EqBoxStatus): string {
  switch (status) {
    case 'OCCUPIED':
      return 'blue';
    case 'AVAILABLE':
      return 'green';
    case 'QUARANTINE':
      return 'red';
    default:
      return 'orange';
  }
}

export function zoneColor(zone: EqBoxZone): string {
  switch (zone) {
    case 'MAIN_BARN':
      return 'geekblue';
    case 'ISOLATION':
      return 'volcano';
    case 'FOALING_BOX':
      return 'magenta';
    default:
      return 'lime';
  }
}

/** Colour of the high-visibility food chain tag: DPA (horse for food) is green, NON_DPA (never for food) red. */
export function foodChainColor(status: string): string {
  return status === 'NON_DPA' ? 'red' : 'green';
}

// --- Co-ownership shares ---

const SHARE_SCALE = 10_000;

/** Sum of the percentages in 1/10000 of a percent, so that 33.3333 + 33.3333 + 33.3334 is exactly 100. */
export function sharesUnits(
  shares: readonly Pick<EqSharePayload, 'ownership_percentage'>[],
): number {
  return shares.reduce(
    (total, share) => total + Math.round(toNumber(share.ownership_percentage) * SHARE_SCALE),
    0,
  );
}

export function sharesTotal(
  shares: readonly Pick<EqSharePayload, 'ownership_percentage'>[],
): number {
  return sharesUnits(shares) / SHARE_SCALE;
}

/** The syndicate can only be saved when the shares total exactly 100.0000. */
export function sharesAreComplete(
  shares: readonly Pick<EqSharePayload, 'ownership_percentage'>[],
): boolean {
  return shares.length > 0 && sharesUnits(shares) === 100 * SHARE_SCALE;
}

// --- FEI silhouette ---

export const SILHOUETTE_TOOLS = ['whorl', 'sock', 'scar'] as const;
export type SilhouetteTool = (typeof SILHOUETTE_TOOLS)[number];

export interface LimbArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The four limbs of the silhouette (side view, head to the right) in the 0..100 space of the viewBox. */
export const EQ_LIMB_AREAS: Record<EqLimb, LimbArea> = {
  LH: { x: 20, y: 52, width: 5, height: 36 },
  RH: { x: 27, y: 52, width: 5, height: 36 },
  LF: { x: 66, y: 52, width: 5, height: 36 },
  RF: { x: 73, y: 52, width: 5, height: 36 },
};

/** Outline of the horse body, neck and head (no limbs). */
export const EQ_HORSE_BODY_PATH =
  'M 18 40 C 18 32 26 30 36 31 C 48 32 58 31 66 30 C 70 24 72 18 76 14 L 84 12 L 90 16 ' +
  'C 94 22 98 28 97 33 C 95 36 90 35 86 33 C 82 36 80 42 80 48 C 80 53 76 55 70 54 ' +
  'L 42 54 C 34 55 26 55 22 52 C 18 49 18 44 18 40 Z';

export const EQ_HORSE_TAIL_PATH = 'M 18 38 C 12 40 10 50 12 62';

export const EQ_AAEP_GRADES = [0, 1, 2, 3, 4, 5] as const;

export function emptyLameness(): EqLameness {
  return { LF: null, RF: null, LH: null, RH: null };
}

export function emptySilhouette(): EqSilhouette {
  return { coat_color: null, whorls: [], socks: [], scars: [], lameness: emptyLameness() };
}

/** Keeps a coordinate in the 0..100 space, with one decimal. */
export function clampCoordinate(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

/** The limb nearest to a point of the silhouette. */
export function limbAt(x: number, y: number): EqLimb {
  let best: EqLimb = 'LF';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const limb of EQ_LIMBS) {
    const area = EQ_LIMB_AREAS[limb];
    const dx = x - (area.x + area.width / 2);
    const dy = y - (area.y + area.height / 2);
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = limb;
    }
  }
  return best;
}

/** The silhouette with a marker of the tool placed at a point (the socks belong to the nearest limb). */
export function placeMarker(
  silhouette: EqSilhouette,
  tool: SilhouetteTool,
  x: number,
  y: number,
  note = '',
): EqSilhouette {
  const marker: EqMarker = { x: clampCoordinate(x), y: clampCoordinate(y), note };
  switch (tool) {
    case 'whorl':
      return { ...silhouette, whorls: [...silhouette.whorls, marker] };
    case 'scar':
      return { ...silhouette, scars: [...silhouette.scars, marker] };
    default:
      return {
        ...silhouette,
        socks: [...silhouette.socks, { ...marker, limb: limbAt(marker.x, marker.y) }],
      };
  }
}

/** The silhouette without one marker of a tool. */
export function removeMarker(
  silhouette: EqSilhouette,
  tool: SilhouetteTool,
  index: number,
): EqSilhouette {
  const without = <T>(list: readonly T[]): T[] => list.filter((_, position) => position !== index);
  switch (tool) {
    case 'whorl':
      return { ...silhouette, whorls: without(silhouette.whorls) };
    case 'scar':
      return { ...silhouette, scars: without(silhouette.scars) };
    default:
      return { ...silhouette, socks: without<EqLimbMarker>(silhouette.socks) };
  }
}

export function markerCount(silhouette: EqSilhouette): number {
  return silhouette.whorls.length + silhouette.socks.length + silhouette.scars.length;
}

/** The silhouette of a dossier, completed with the empty parts the API may omit. */
export function normalizeSilhouette(value: Partial<EqSilhouette> | null | undefined): EqSilhouette {
  const base = emptySilhouette();
  return {
    coat_color: value?.coat_color ?? null,
    whorls: value?.whorls ?? base.whorls,
    socks: value?.socks ?? base.socks,
    scars: value?.scars ?? base.scars,
    lameness: { ...base.lameness, ...(value?.lameness ?? {}) },
  };
}

// --- Pre-purchase exam ---

export interface FlexionCell {
  baseline: number | null;
  post: number | null;
}

export type FlexionMatrix = Record<string, FlexionCell>;

export function flexionKey(test: string, limb: EqLimb): string {
  return `${test}:${limb}`;
}

/** The flexion tests of the matrix that were filled in (baseline or post-flexion grade given). */
export function flexionToTests(matrix: FlexionMatrix): EqPpeFlexionTest[] {
  const tests: EqPpeFlexionTest[] = [];
  for (const [key, cell] of Object.entries(matrix)) {
    if (cell.baseline === null && cell.post === null) {
      continue;
    }
    const separator = key.lastIndexOf(':');
    tests.push({
      test: key.slice(0, separator),
      limb: key.slice(separator + 1) as EqLimb,
      baseline_aaep: cell.baseline,
      post_flexion_aaep: cell.post,
    });
  }
  return tests;
}

export function testsToFlexion(tests: readonly EqPpeFlexionTest[]): FlexionMatrix {
  const matrix: FlexionMatrix = {};
  for (const test of tests) {
    matrix[flexionKey(test.test, test.limb)] = {
      baseline: test.baseline_aaep,
      post: test.post_flexion_aaep,
    };
  }
  return matrix;
}

/** Whether a flexion made the lameness worse (post-flexion grade above the baseline). */
export function flexionWorsened(cell: FlexionCell | undefined): boolean {
  return (
    cell !== undefined && cell.baseline !== null && cell.post !== null && cell.post > cell.baseline
  );
}

export type RadiographyDraft = Record<string, { done: boolean; finding: string }>;

export function radiographyDraft(
  projections: readonly EqPpeProjectionFinding[] | undefined,
): RadiographyDraft {
  const draft: RadiographyDraft = {};
  for (const projection of projections ?? []) {
    draft[projection.code] = { done: projection.done, finding: projection.finding };
  }
  return draft;
}

/** One entry per projection of the catalog, in the catalog order. */
export function radiographyProjections(
  codes: readonly string[],
  draft: RadiographyDraft,
): EqPpeProjectionFinding[] {
  return codes.map((code) => ({
    code,
    done: draft[code]?.done ?? false,
    finding: draft[code]?.finding ?? '',
  }));
}

export function radiographyDone(draft: RadiographyDraft, codes: readonly string[]): number {
  return codes.filter((code) => draft[code]?.done).length;
}

/** Index of the first wizard step (0-4) whose stage is not completed, 5 (the conclusion) when all are. */
export function firstOpenStage(
  completed: readonly EqPpeStageKey[],
  order: readonly EqPpeStageKey[],
): number {
  const index = order.findIndex((key) => !completed.includes(key));
  return index === -1 ? order.length : index;
}

// --- Farrier ---

/** Due dates of the shoeing cycle that follow a service: `count` dates, one every `intervalWeeks` weeks. */
export function farrierCycle(lastDate: string, intervalWeeks: number, count: number): string[] {
  const weeks = Math.max(1, Math.round(intervalWeeks));
  return Array.from({ length: count }, (_, index) => addDays(lastDate, weeks * 7 * (index + 1)));
}

/** Days until a due date (negative when overdue), null without a date. */
export function daysUntil(dueDate: string | null, today: string = todayIso()): number | null {
  return dueDate === null ? null : daysBetween(today, dueDate);
}

// --- Reproduction and cryo ---

/** A pregnancy check with twins that were not reduced calls for an alert. */
export function hasTwinAlert(cycle: Pick<EqCycle, 'pregnancy_checks'>): boolean {
  return cycle.pregnancy_checks.some(
    (check) => check.twins === true && check.twin_reduction !== true,
  );
}

export interface FollicleBar {
  exam: EqExam;
  leftPercent: number;
  rightPercent: number;
}

/** Follicle sizes of the exams as bar widths (percent of the largest follicle), oldest exam first. */
export function follicleBars(exams: readonly EqExam[]): FollicleBar[] {
  const sorted = [...exams].sort((a, b) => a.examined_on.localeCompare(b.examined_on));
  const largest = Math.max(
    1,
    ...sorted.map((exam) =>
      Math.max(exam.left_ovary_follicle_mm ?? 0, exam.right_ovary_follicle_mm ?? 0),
    ),
  );
  return sorted.map((exam) => ({
    exam,
    leftPercent: Math.round(((exam.left_ovary_follicle_mm ?? 0) / largest) * 100),
    rightPercent: Math.round(((exam.right_ovary_follicle_mm ?? 0) / largest) * 100),
  }));
}

export interface StrawLocation {
  straw: EqStraw;
  tank_code: string;
  canister_number: number | string;
  goblet_color_code: string;
}

/** Every straw lot of the cryo map with its position (the shipment form and the exam form pick from this list). */
export function strawLocations(map: EqCryoMap | null): StrawLocation[] {
  const rows: StrawLocation[] = [];
  for (const tank of map?.tanks ?? []) {
    for (const canister of tank.canisters) {
      for (const goblet of canister.goblets) {
        for (const straw of goblet.straws) {
          rows.push({
            straw,
            tank_code: tank.tank_code,
            canister_number: canister.canister_number,
            goblet_color_code: goblet.goblet_color_code,
          });
        }
      }
    }
  }
  return rows;
}

export function strawsFree(straw: EqStraw): number {
  return Math.max(0, straw.straws_available - straw.straws_reserved);
}

/** Total number of available straws in the whole bank. */
export function totalStraws(map: EqCryoMap | null): number {
  return strawLocations(map).reduce((total, row) => total + row.straw.straws_available, 0);
}

// --- Syndicate billing ---

/** Whether a period is usable for the preview: both dates set and the end not before the start. */
export function isValidPeriod(from: string, to: string): boolean {
  return from !== '' && to !== '' && from <= to;
}

// --- Pre-purchase exam: blank stages ---

export function emptyRest(): EqPpeRest {
  return { cardiovascular: '', respiratory: '', ophthalmic: '', musculoskeletal: '', notes: '' };
}

export function emptyGait(): EqPpeGait {
  return { walk: '', trot: '', straight_line: '', circles: '' };
}

export function emptyMovement(): EqPpeMovement {
  return { hard_ground: emptyGait(), soft_ground: emptyGait(), notes: '' };
}

export function emptyExercise(): EqPpeExercise {
  return { mode: null, respiratory_noise: false, recovery_heart_rate_bpm: null, notes: '' };
}

/** A stage the API stored (free JSON) completed with the blank fields it may omit. */
export function mergeStage<T extends object>(blank: T, stored: unknown): T {
  return stored !== null && typeof stored === 'object'
    ? { ...blank, ...(stored as Partial<T>) }
    : blank;
}

/** Stages present in a report: the exam can resume at the first stage that was not saved yet. */
export function savedStageKeys(
  stages: Partial<Record<EqPpeStageKey, Record<string, unknown>>> | undefined,
): EqPpeStageKey[] {
  return EQ_PPE_STAGE_KEYS.filter((key) => stages?.[key] !== undefined && stages[key] !== null);
}

const GOBLET_COLORS = [
  'red',
  'blue',
  'green',
  'orange',
  'gold',
  'purple',
  'magenta',
  'cyan',
  'lime',
  'volcano',
  'geekblue',
] as const;

/** Colour of the goblet tag: the colour named by the code of the goblet when the tag knows it. */
export function gobletColor(code: string): string {
  const name = code.trim().toLowerCase();
  return (GOBLET_COLORS as readonly string[]).includes(name) ? name : 'default';
}

// --- Stable ---

/** One meal of the feeding plan as a line of text ("oats 2, hay 3"). */
export function mealText(items: readonly EqFeedItem[] | undefined): string {
  return (items ?? [])
    .map(
      (item) =>
        `${item.feed}${item.quantity === null || item.quantity === '' ? '' : ` ${item.quantity}`}`,
    )
    .join(', ');
}

/** Boxes of a zone, all of them when no zone is selected. */
export function boxesOfZone<T extends { zone: EqBoxZone }>(
  boxes: readonly T[],
  zone: EqBoxZone | null,
): T[] {
  return zone === null ? [...boxes] : boxes.filter((box) => box.zone === zone);
}

/** Count of boxes per status (the legend of the grid). */
export function boxStatusCounts(
  boxes: readonly { status: EqBoxStatus }[],
): Record<EqBoxStatus, number> {
  const counts: Record<EqBoxStatus, number> = {
    OCCUPIED: 0,
    AVAILABLE: 0,
    QUARANTINE: 0,
    MAINTENANCE: 0,
  };
  for (const box of boxes) {
    counts[box.status] += 1;
  }
  return counts;
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  SsBoard,
  SsBoardFilters,
  SsBoardInstructor,
  SsBoardLesson,
  SsCourse,
  SsEnrollment,
  SsLessonStatus,
  SsPackageItemPayload,
  SsPayoutStatus,
  SsProblem,
  SsRotationRow,
  SsTransferMove,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and operations managers write. */
export const SKI_SCHOOL_MODULE = 'ski_school';

/** What a store write answers: the screens show the translated error. */
export interface SsOutcome {
  ok: boolean;
  /** Translation key of the refusal (`skiSchool.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** Values the API reports with the refusal: the placeholders of the text. */
  params: Record<string, string>;
}

export const SS_OK: SsOutcome = { ok: true, errorKey: null, code: null, params: {} };

export function errorKey(code: string | null | undefined): string {
  return `skiSchool.error.${code ? code : 'unknown'}`;
}

export function problemOf(error: unknown): SsProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as SsProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, its context fills the placeholders. */
export function failureOf(error: unknown): SsOutcome {
  const problem = problemOf(error);
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    params[key] = value === null || value === undefined ? '' : String(value);
  }
  return { ok: false, errorKey: errorKey(problem?.code), code: problem?.code ?? null, params };
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Cents of an invoice total as an amount. */
export function centsToAmount(cents: number): number {
  return round(cents / 100, 2);
}

// --- Dates and slots ---

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function currentMonth(now: Date = new Date()): string {
  return toIsoDate(now).slice(0, 7);
}

/** Monday of the week of a date (the start of a group course week). */
export function mondayOf(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00`);
  const offset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - offset);
  return toIsoDate(date);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Minutes since midnight of an "HH:MM" time. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':');
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes ?? '0', 10);
}

export function formatMinutes(minutes: number): string {
  const hours = `${Math.floor(minutes / 60) % 24}`.padStart(2, '0');
  return `${hours}:${`${minutes % 60}`.padStart(2, '0')}`;
}

/** End time of a lesson that starts at `start` and lasts `slotMinutes` x `slotCount`. */
export function endTime(start: string, slotMinutes: number, slotCount: number): string {
  return formatMinutes(toMinutes(start) + slotMinutes * slotCount);
}

/** Position of a block on the board grid: first slot column (1 based) and how many slots it spans. */
export interface GridSpan {
  column: number;
  span: number;
}

export function gridSpan(
  start: string,
  end: string,
  dayStart: string,
  slotMinutes: number,
): GridSpan {
  const from = toMinutes(start) - toMinutes(dayStart);
  const length = toMinutes(end) - toMinutes(start);
  return {
    column: Math.max(1, Math.floor(from / slotMinutes) + 1),
    span: Math.max(1, Math.ceil(length / slotMinutes)),
  };
}

/** Whether two "HH:MM" ranges overlap (end exclusive), as the API does for the conflicts. */
export function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

/** The first conflicting lesson of an instructor for a slot (the board warns before the API refuses). */
export function conflictingLesson(
  instructor: SsBoardInstructor,
  start: string,
  end: string,
  ignoreLessonId: string | null = null,
): SsBoardLesson | null {
  return (
    instructor.lessons.find(
      (lesson) =>
        lesson.id !== ignoreLessonId && overlaps(lesson.start_time, lesson.end_time, start, end),
    ) ?? null
  );
}

// --- Planning board filters ---

/** The filters the board applies instantly on the loaded day (discipline, language, availability, requested instructor). */
export function filterBoardInstructors(
  board: SsBoard | null,
  filters: SsBoardFilters,
): SsBoardInstructor[] {
  if (board === null) {
    return [];
  }
  const language = filters.language?.toUpperCase();
  const search = filters.search?.trim().toLowerCase();

  return board.instructors.filter((instructor) => {
    if (filters.discipline && !instructor.disciplines.includes(filters.discipline as never)) {
      return false;
    }
    if (language && !instructor.languages.includes(language)) {
      return false;
    }
    if (filters.instructor_id && instructor.id !== filters.instructor_id) {
      return false;
    }
    if (search && !instructor.name.toLowerCase().includes(search)) {
      return false;
    }
    if (filters.only_available && filters.slot_start) {
      return instructor.free_slots.includes(filters.slot_start);
    }
    return true;
  });
}

export function isOverloaded(instructor: SsBoardInstructor): boolean {
  return (
    instructor.max_weekly_hours !== null && instructor.hours_in_week >= instructor.max_weekly_hours
  );
}

// --- Fair rotation ---

/** The eligible instructors in rank order (the API already sorts them; this keeps the screen safe if it does not). */
export function eligibleRows(rows: SsRotationRow[]): SsRotationRow[] {
  return rows
    .filter((row) => row.eligible)
    .sort((a, b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));
}

/** The instructor the rotation proposes: the first eligible one (the requested instructor comes first when eligible). */
export function suggestedRow(rows: SsRotationRow[]): SsRotationRow | null {
  return eligibleRows(rows)[0] ?? null;
}

/** The instructor to preselect in the quick assign dialog: the requested one when eligible, otherwise the least loaded. */
export function preselectedInstructorId(
  rows: SsRotationRow[],
  requestedId: string | null,
): string | null {
  const requested =
    requestedId === null ? null : rows.find((row) => row.instructor_id === requestedId);
  if (requested?.eligible) {
    return requested.instructor_id;
  }
  return suggestedRow(rows)?.instructor_id ?? null;
}

/** Share (0..100) of the heaviest instructor's hours: the width of the load bar in the ranking. */
export function loadPercent(row: SsRotationRow, rows: SsRotationRow[]): number {
  const max = Math.max(0, ...rows.map((candidate) => candidate.hours_in_period));
  return max === 0 ? 0 : round((row.hours_in_period / max) * 100, 0);
}

// --- Level board: batch reassignment ---

/** The moves of a selection: a student whose chosen group is not the current one. */
export function buildMoves(
  selection: Record<string, string | null | undefined>,
  groups: SsCourse[],
): SsTransferMove[] {
  const current = new Map<string, string>();
  for (const group of groups) {
    for (const enrollment of group.enrollments) {
      current.set(enrollment.id, group.id);
    }
  }
  return Object.entries(selection)
    .filter(
      ([id, target]) => !!target && current.get(id) !== undefined && current.get(id) !== target,
    )
    .map(([id, target]) => ({ enrollment_id: id, to_class_id: target as string }));
}

/** Occupancy of each group once the whole batch is applied (a swap between two full groups is fine). */
export function occupancyAfter(
  groups: SsCourse[],
  moves: SsTransferMove[],
): Record<string, number> {
  const occupancy: Record<string, number> = {};
  const owner = new Map<string, string>();
  for (const group of groups) {
    occupancy[group.id] = group.enrollments.length;
    for (const enrollment of group.enrollments) {
      owner.set(enrollment.id, group.id);
    }
  }
  for (const move of moves) {
    const from = owner.get(move.enrollment_id);
    if (from !== undefined) {
      occupancy[from] -= 1;
    }
    occupancy[move.to_class_id] = (occupancy[move.to_class_id] ?? 0) + 1;
  }
  return occupancy;
}

/** Groups that would end above their capacity: the screen disables the transfer and names them. */
export function capacityViolations(groups: SsCourse[], moves: SsTransferMove[]): SsCourse[] {
  const occupancy = occupancyAfter(groups, moves);
  return groups.filter((group) => (occupancy[group.id] ?? 0) > group.capacity);
}

/** Free places of a group after the batch. */
export function freePlacesAfter(
  group: SsCourse,
  moves: SsTransferMove[],
  groups: SsCourse[],
): number {
  return group.capacity - (occupancyAfter(groups, moves)[group.id] ?? 0);
}

export function attendanceRate(enrollment: SsEnrollment): number {
  const days = enrollment.attendance.length;
  return days === 0
    ? 0
    : round((enrollment.attendance.filter((day) => day.present).length / days) * 100, 0);
}

// --- Packages ---

export function itemLineNet(item: SsPackageItemPayload): number {
  return round((item.quantity ?? 1) * (item.days ?? 1) * (item.unit_price_net ?? 0), 2);
}

export function packageNet(items: SsPackageItemPayload[]): number {
  return round(
    items.reduce((sum, item) => sum + itemLineNet(item), 0),
    2,
  );
}

// --- Colours ---

export function lessonStatusColor(status: SsLessonStatus): string {
  switch (status) {
    case 'CONFIRMED':
      return 'blue';
    case 'COMPLETED':
      return 'green';
    case 'REQUESTED':
      return 'orange';
    case 'NO_SHOW':
      return 'red';
    default:
      return 'default';
  }
}

export function payoutStatusColor(status: SsPayoutStatus | null): string {
  switch (status) {
    case 'DRAFT':
      return 'orange';
    case 'ISSUED':
      return 'blue';
    case 'PAID':
      return 'green';
    default:
      return 'default';
  }
}

/** Runs a write: the outcome carries the translated refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<SsOutcome> {
  try {
    await work();
    return SS_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** What a screen shows after a write: a success message or the translated refusal. */
export interface SsFeedback {
  type: 'success' | 'error';
  key: string;
  params: Record<string, string>;
}

export function feedbackOf(outcome: SsOutcome, successKey: string): SsFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, params: {} }
    : { type: 'error', key: outcome.errorKey ?? errorKey(null), params: outcome.params };
}

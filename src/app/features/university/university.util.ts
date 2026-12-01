import { HttpErrorResponse } from '@angular/common/http';
import {
  UNI_CH_CATEGORIES,
  UNI_IT_CATEGORIES,
  UniBooking,
  UniCategory,
  UniCategoryProgress,
  UniEligibility,
  UniExportResult,
  UniFee,
  UniGradeScale,
  UniJurisdiction,
  UniMe,
  UniPlanLock,
  UniPlanDiagnostic,
  UniProblem,
  UniSimulation,
  UniSimulationExam,
  UniSimulationSnapshot,
  UniSupplementSection,
} from '@core';

/** Module keys of the access map (`MODULE_ACCESS`): the registrar office and the teachers, and the student endpoints. */
export const UNIVERSITY_MODULE = 'university_sis';
export const UNIVERSITY_STUDENT_MODULE = 'university_sis_student';

/** Plagiarism similarity (percent) above which the thesis cannot be deposited (`university_sis.plagiarism_max_similarity`). */
export const PLAGIARISM_MAX_SIMILARITY = 25;

export const SIMULATION_DEBOUNCE_MS = 350;
export const PREVIEW_DEBOUNCE_MS = 300;

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API with its translated code. */
export interface UniOutcome {
  ok: boolean;
  /** Stable code of the refusal (translated with `UNI.ERR.<code>`), null on success or when the API sent none. */
  code: string | null;
  /** Scalar parameters of the refusal, for the placeholders of the translation. */
  params: Record<string, string | number>;
  /** Localised message of the API, used when the code has no translation. */
  message: string | null;
  /** The raw context of the refusal (for instance the eligibility checks of a refused booking). */
  context: Record<string, unknown> | null;
}

export const UNI_OK: UniOutcome = {
  ok: true,
  code: null,
  params: {},
  message: null,
  context: null,
};

/** What a screen shows after a write. */
export interface UniFeedback {
  type: 'success' | 'error';
  /** Translation key: `UNI.MSG.<code>` on success, `UNI.ERR.<code>` on a refusal with a code. */
  key: string;
  params: Record<string, string | number>;
  /** Message of the API, shown when the refusal has no code. */
  text: string | null;
}

export const UNI_UNKNOWN_ERROR_KEY = 'UNI.UI.error.unknown';

export function problemOf(error: unknown): UniProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' && !(body instanceof Blob)
    ? (body as UniProblem)
    : null;
}

/** The scalar entries of a context, as the parameters of a translation (null and objects are dropped). */
export function scalarParams(
  context: Record<string, unknown> | null | undefined,
): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(context ?? {})) {
    if (typeof value === 'string' || typeof value === 'number') {
      params[key] = value;
    } else if (typeof value === 'boolean') {
      params[key] = value ? 1 : 0;
    }
  }
  return params;
}

export function failureOf(error: unknown): UniOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const candidates = [problem?.detail, problem?.message, firstFieldError, problem?.title];
  const message = candidates.find((text) => typeof text === 'string' && text.trim() !== '') ?? null;
  return {
    ok: false,
    code: problem?.code ?? null,
    params: scalarParams(problem?.context),
    message,
    context: problem?.context ?? null,
  };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<UniOutcome> {
  try {
    await work();
    return UNI_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: UniOutcome, successKey: string): UniFeedback {
  if (outcome.ok) {
    return { type: 'success', key: successKey, params: {}, text: null };
  }
  return outcome.code === null
    ? { type: 'error', key: UNI_UNKNOWN_ERROR_KEY, params: {}, text: outcome.message }
    : {
        type: 'error',
        key: `UNI.ERR.${outcome.code}`,
        params: outcome.params,
        text: outcome.message,
      };
}

// --- Values ---

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Academic year label "YYYY/YYYY" the date falls in (the year starts in September). */
export function academicYearOf(date: Date): string {
  const start = date.getMonth() >= 8 ? date.getFullYear() : date.getFullYear() - 1;
  return `${start}/${start + 1}`;
}

/** The current academic year and the ones around it, newest first. */
export function academicYearOptions(now: Date = new Date(), before = 3, after = 1): string[] {
  const start = Number(academicYearOf(now).slice(0, 4));
  const options: string[] = [];
  for (let year = start + after; year >= start - before; year--) {
    options.push(`${year}/${year + 1}`);
  }
  return options;
}

export function isAcademicYear(value: string): boolean {
  const match = /^(\d{4})\/(\d{4})$/.exec(value);
  return match !== null && Number(match[2]) === Number(match[1]) + 1;
}

/** Locale of the number and date formats of the language of the user (Swiss formats for the Swiss languages). */
export function intlLocale(language: string): string {
  switch (language) {
    case 'de':
      return 'de-CH';
    case 'fr':
      return 'fr-CH';
    case 'it':
      return 'it-CH';
    default:
      return 'en-CH';
  }
}

export function formatMoney(
  value: number | null | undefined,
  currency: string,
  language = 'en',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency }).format(value);
}

export function formatNumber(
  value: number | null | undefined,
  digits = 2,
  language = 'en',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return new Intl.NumberFormat(intlLocale(language), {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(value);
}

// --- Grades ---

export interface GradeBounds {
  min: number;
  max: number;
  pass: number;
  step: number;
}

/** Italian 18-30 (0-17 fail, 30L honours) or Swiss 1.0-6.0 in steps of 0.25 with 4.0 as pass mark. */
export function gradeBounds(scale: UniGradeScale): GradeBounds {
  return scale === 'IT_30_110'
    ? { min: 0, max: 30, pass: 18, step: 1 }
    : { min: 1, max: 6, pass: 4, step: 0.25 };
}

/** Whether the grade exists on the scale (honours only on the Italian maximum). */
export function isValidGrade(scale: UniGradeScale, grade: number | null, laude = false): boolean {
  if (grade === null || Number.isNaN(grade)) {
    return false;
  }
  const bounds = gradeBounds(scale);
  if (grade < bounds.min || grade > bounds.max) {
    return false;
  }
  const steps = (grade - bounds.min) / bounds.step;
  if (Math.abs(steps - Math.round(steps)) > 1e-9) {
    return false;
  }
  return !laude || (scale === 'IT_30_110' && grade === bounds.max);
}

export function isPassingGrade(scale: UniGradeScale, grade: number): boolean {
  return grade >= gradeBounds(scale).pass;
}

/** Printed grade: 27, 30L, 5.5 or 5.75. */
export function gradeLabel(scale: UniGradeScale, grade: number, laude = false): string {
  if (scale === 'IT_30_110') {
    return `${Math.round(grade)}${laude ? 'L' : ''}`;
  }
  const text = (Math.round(grade * 100) / 100).toString();
  return text.includes('.') ? text : `${text}.0`;
}

export function scaleOfJurisdiction(jurisdiction: UniJurisdiction): UniGradeScale {
  return jurisdiction === 'IT' ? 'IT_30_110' : 'CH_1_6';
}

export function categoriesOf(jurisdiction: UniJurisdiction): readonly UniCategory[] {
  return jurisdiction === 'IT' ? UNI_IT_CATEGORIES : UNI_CH_CATEGORIES;
}

// --- Fees ---

/** An installment that blocks the exam bookings: flagged overdue or still pending past its due date. */
export function isBlockingFee(
  fee: Pick<UniFee, 'payment_status' | 'due_date' | 'component'>,
  now: Date = new Date(),
): boolean {
  if (fee.component === 'ciu_contribution') {
    return false;
  }
  return (
    fee.payment_status === 'overdue' ||
    (fee.payment_status === 'pending' &&
      new Date(`${fee.due_date}T23:59:59`).getTime() < now.getTime())
  );
}

export function paymentChannelOf(
  fee: Pick<UniFee, 'pagopa_iuv_reference' | 'qr_bill_reference'>,
): 'pagopa' | 'qr_bill' | null {
  if (fee.pagopa_iuv_reference !== null) {
    return 'pagopa';
  }
  return fee.qr_bill_reference !== null ? 'qr_bill' : null;
}

/** Colour of the tag of a payment status. */
export function paymentStatusColor(status: string): string {
  switch (status) {
    case 'paid':
      return 'green';
    case 'overdue':
      return 'red';
    case 'cancelled':
      return 'default';
    default:
      return 'gold';
  }
}

/** Total the student still has to pay (CIU rows are billed to a canton, cancelled and paid rows are not due). */
export function openAmount(fees: readonly UniFee[]): number {
  return (
    Math.round(
      fees
        .filter(
          (fee) =>
            fee.component !== 'ciu_contribution' &&
            (fee.payment_status === 'pending' || fee.payment_status === 'overdue'),
        )
        .reduce((sum, fee) => sum + fee.amount, 0) * 100,
    ) / 100
  );
}

// --- Exports ---

/** Decodes the files of an export result into blobs ready for download. */
export function exportBlobs(result: UniExportResult): { blob: Blob; filename: string }[] {
  return result.files.map((file) => ({
    blob: new Blob([file.content], { type: `${file.mime};charset=utf-8` }),
    filename: file.filename,
  }));
}

// --- Exam booking eligibility ---

export interface EligibilityView {
  check: string;
  passed: boolean;
  /** Key of the check title. */
  titleKey: string;
  /** Key of the reason (empty when the check passed). */
  reasonKey: string | null;
  params: Record<string, string | number>;
}

export function eligibilityViews(eligibility: UniEligibility): EligibilityView[] {
  return eligibility.checks.map((check) => ({
    check: check.check,
    passed: check.passed,
    titleKey: `UNI.UI.eligibility.check.${check.check}`,
    reasonKey: check.reason === null ? null : `UNI.ELIGIBILITY.${check.check}.${check.reason}`,
    params: check.params,
  }));
}

export function blockingChecks(eligibility: UniEligibility): EligibilityView[] {
  return eligibilityViews(eligibility).filter((view) => !view.passed);
}

export function canBook(row: { eligibility: UniEligibility; booking: UniBooking | null }): boolean {
  return (
    row.eligibility.eligible && (row.booking === null || row.booking.booking_status === 'cancelled')
  );
}

/** Whether the student can still accept or reject the grade of a booking. */
export function decisionOpen(booking: UniBooking, now: Date = new Date()): boolean {
  return (
    booking.is_passed === true &&
    booking.student_decision === 'pending' &&
    (booking.decision_deadline_at === null ||
      new Date(booking.decision_deadline_at).getTime() >= now.getTime())
  );
}

/** Whole days left to decide (0 when the window is over). */
export function daysToDecide(booking: UniBooking, now: Date = new Date()): number {
  if (booking.decision_deadline_at === null) {
    return 0;
  }
  return Math.max(
    0,
    Math.ceil((new Date(booking.decision_deadline_at).getTime() - now.getTime()) / 86_400_000),
  );
}

// --- Study plans ---

/** The courses locked by an unmet prerequisite in the current selection. */
export function lockedCourseIds(locks: Record<string, UniPlanLock[]>): Set<string> {
  return new Set(Object.keys(locks));
}

export function selectionTotal(
  courses: readonly { id: string; cfu_ects: number }[],
  selected: ReadonlySet<string>,
): number {
  return courses
    .filter((course) => selected.has(course.id))
    .reduce((sum, course) => sum + course.cfu_ects, 0);
}

/** Percent of the minimum of a rule group reached by the selection, capped at 100. */
export function progressPercent(progress: UniCategoryProgress): number {
  const target = progress.min > 0 ? progress.min : (progress.max ?? 0);
  return target <= 0 ? 100 : Math.min(100, Math.round((progress.credits / target) * 100));
}

export function progressStatus(progress: UniCategoryProgress): 'success' | 'exception' | 'active' {
  if (progress.status === 'above_maximum') {
    return 'exception';
  }
  return progress.status === 'ok' ? 'success' : 'active';
}

export function diagnosticKey(diagnostic: UniPlanDiagnostic): string {
  return `UNI.DIAG.${diagnostic.code}`;
}

export function diagnosticParams(diagnostic: UniPlanDiagnostic): Record<string, string | number> {
  return scalarParams(diagnostic.params);
}

export function toggleSelection(selected: readonly string[], courseId: string): string[] {
  return selected.includes(courseId)
    ? selected.filter((id) => id !== courseId)
    : [...selected, courseId];
}

// --- What-if simulator ---

export interface SimulationDraft {
  cfu_ects: number | null;
  expected_grade: number | null;
  cum_laude: boolean;
}

export function newSimulationDraft(scale: UniGradeScale): SimulationDraft {
  return { cfu_ects: 6, expected_grade: scale === 'IT_30_110' ? 27 : 5, cum_laude: false };
}

/** The valid hypothetical exams of the drafts, in the shape of the API; invalid rows are left out. */
export function buildSimulationPayload(
  scale: UniGradeScale,
  drafts: readonly SimulationDraft[],
): UniSimulationExam[] {
  return drafts
    .filter(
      (draft) =>
        draft.cfu_ects !== null &&
        Number.isInteger(draft.cfu_ects) &&
        draft.cfu_ects >= 1 &&
        draft.cfu_ects <= 60 &&
        isValidGrade(scale, draft.expected_grade, draft.cum_laude),
    )
    .map((draft) => ({
      cfu_ects: draft.cfu_ects as number,
      expected_grade: draft.expected_grade as number,
      cum_laude: draft.cum_laude,
    }));
}

export interface SimulationDelta {
  weighted: number | null;
  arithmetic: number | null;
  base: number | null;
}

function diff(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : Math.round((b - a) * 1000) / 1000;
}

export function simulationDelta(simulation: UniSimulation): SimulationDelta {
  const { current, projected } = simulation;
  return {
    weighted: diff(current.weighted_gpa, projected.weighted_gpa),
    arithmetic: diff(current.arithmetic_gpa, projected.arithmetic_gpa),
    base: diff(current.graduation_base, projected.graduation_base),
  };
}

export function snapshotFinal(snapshot: UniSimulationSnapshot): string {
  return snapshot.final_estimate?.display ?? '—';
}

// --- Thesis and graduation ---

export type PlagiarismLevel = 'none' | 'ok' | 'high';

export function plagiarismLevel(
  score: number | null,
  max = PLAGIARISM_MAX_SIMILARITY,
): PlagiarismLevel {
  if (score === null) {
    return 'none';
  }
  return score > max ? 'high' : 'ok';
}

export function plagiarismColor(level: PlagiarismLevel): string {
  return level === 'high' ? 'red' : level === 'ok' ? 'green' : 'default';
}

/** Whether the file looks like a PDF (magic bytes are checked by the API, which also requires PDF/A metadata). */
export function isPdfFile(
  file: Pick<File, 'name' | 'size' | 'type'>,
  maxBytes = 50 * 1024 * 1024,
): boolean {
  return (
    (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) &&
    file.size > 0 &&
    file.size <= maxBytes
  );
}

/** Text of a bilingual map ({it, en}) for a language, falling back to the first entry. */
export function textOf(map: Record<string, string> | undefined, language: string): string {
  if (map === undefined) {
    return '';
  }
  return map[language] ?? Object.values(map)[0] ?? '';
}

/** A value of the Diploma Supplement as printable lines: bilingual maps, lists of records and scalars. */
export function supplementValueLines(value: unknown, primary: string, secondary: string): string[] {
  if (value === null || value === undefined || value === '') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => supplementValueLines(item, primary, secondary));
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record[primary] === 'string') {
      return [String(record[primary]), String(record[secondary] ?? '')].filter(
        (line) => line !== '',
      );
    }
    return [
      Object.entries(record)
        .filter(([, item]) => item !== null && item !== undefined && typeof item !== 'object')
        .map(([key, item]) => `${key}: ${String(item)}`)
        .join(' · '),
    ].filter((line) => line !== '');
  }
  return [String(value)];
}

export function sectionTitle(section: UniSupplementSection, language: string): string {
  return `${section.section}. ${textOf(section.title, language)}`;
}

// --- Persona ---

export type UniPersona = 'registrar' | 'teacher' | 'student';

/** The personas of the signed in user: a registrar is also a teacher; a user with a career is also a student. */
export function personasOf(me: UniMe | null): UniPersona[] {
  if (me === null) {
    return [];
  }
  const personas: UniPersona[] = [];
  if (me.is_registrar) {
    personas.push('registrar');
  }
  if (me.is_teacher) {
    personas.push('teacher');
  }
  if (me.careers.length > 0) {
    personas.push('student');
  }
  return personas;
}

/** Staff pick any student; a student works the own career (the first one when there are several). */
export function ownCareerId(me: UniMe | null): string | null {
  return me?.careers[0]?.id ?? null;
}

export function isStaff(me: UniMe | null): boolean {
  return me !== null && (me.is_registrar || me.is_teacher);
}

// --- Exam console ---

/** The scale of a course follows the rule group of its program: Italian TAF groups use 18-30, the Swiss groups 1.0-6.0. */
export function scaleOfCategory(category: UniCategory): UniGradeScale {
  return category.startsWith('TAF_') ? 'IT_30_110' : 'CH_1_6';
}

export interface GradeDraft {
  grade: number | null;
  cum_laude: boolean;
  /** True when the student was absent (no grade). */
  absent: boolean;
}

/** The entries of the grade sheet: a null grade records an absence; false when a grade does not exist on the scale. */
export function gradeEntriesOf(
  scale: UniGradeScale,
  drafts: Readonly<Record<string, GradeDraft>>,
): { booking_id: string; grade: number | null; cum_laude: boolean }[] | null {
  const entries: { booking_id: string; grade: number | null; cum_laude: boolean }[] = [];
  for (const [bookingId, draft] of Object.entries(drafts)) {
    if (draft.absent) {
      entries.push({ booking_id: bookingId, grade: null, cum_laude: false });
      continue;
    }
    if (draft.grade === null) {
      continue;
    }
    if (!isValidGrade(scale, draft.grade, draft.cum_laude)) {
      return null;
    }
    entries.push({ booking_id: bookingId, grade: draft.grade, cum_laude: draft.cum_laude });
  }
  return entries.length === 0 ? null : entries;
}

/** Value of an `<input type="datetime-local">` for an ISO date. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Whether every booking of a graded session has a decision (accepted or rejected) so the minutes can be signed. */
export function decisionsComplete(
  bookings: readonly Pick<
    UniBooking,
    'is_passed' | 'student_decision' | 'decision_deadline_at' | 'booking_status'
  >[],
  now: Date = new Date(),
): boolean {
  return bookings
    .filter((booking) => booking.booking_status !== 'cancelled' && booking.is_passed === true)
    .every(
      (booking) =>
        booking.student_decision !== 'pending' ||
        (booking.decision_deadline_at !== null &&
          new Date(booking.decision_deadline_at).getTime() < now.getTime()),
    );
}

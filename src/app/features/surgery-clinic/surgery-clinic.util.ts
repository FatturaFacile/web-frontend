import { HttpErrorResponse } from '@angular/common/http';
import {
  ScBlock,
  ScChecklist,
  ScChecklistAnswer,
  ScChecklistItem,
  ScChecklistPhase,
  ScCounts,
  ScFeeSplit,
  ScProblem,
  ScProcedure,
  ScProcedureStatus,
  ScSplitClaim,
} from '@core';

/** Module keys of the access map (`MODULE_ACCESS`): the clinic management and the doctor portal. */
export const SURGERY_MODULE = 'surgery_clinic';
export const SURGERY_DOCTOR_MODULE = 'surgery_clinic_doctor';

/** Hours of the day the synoptic board draws (the blocks outside are clipped). */
export const BOARD_START_HOUR = 6;
export const BOARD_END_HOUR = 22;

/** Wait after the last change before the availability preview asks the API. */
export const AVAILABILITY_DEBOUNCE_MS = 400;

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API through the dictionary. */
export interface ScOutcome {
  ok: boolean;
  /** Code of the refusal (`sign_in_required`, ...): the text is `SURGERY.ERR.<code>`. Null on success. */
  code: string | null;
  message: string | null;
  context: Record<string, string | number>;
}

export const SC_OK: ScOutcome = { ok: true, code: null, message: null, context: {} };

export function problemOf(error: unknown): ScProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;

  return body !== null && typeof body === 'object' ? (body as ScProblem) : null;
}

export function failureOf(error: unknown): ScOutcome {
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
export async function attempt(work: () => Promise<unknown>): Promise<ScOutcome> {
  try {
    await work();
    return SC_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** Key of the dictionary text of a refusal code of the API. */
export function errorKey(code: string | null): string {
  return code ? `SURGERY.ERR.${code}` : 'SURGERY.UI.feedback.unknown';
}

/** The text of a refusal: the dictionary text of its code, otherwise the message of the API, otherwise the generic text. */
export function errorText(
  outcome: ScOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = errorKey(outcome.code);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate('SURGERY.UI.feedback.unknown');
}

/** Saves a payload as a file download (the generated regulatory flows). */
export function downloadAs(
  content: Blob | string,
  filename: string,
  type = 'application/xml',
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// --- Synoptic board geometry ---

export interface ScBlockBox {
  /** Left edge in percent of the drawn day. */
  left: number;
  /** Width in percent of the drawn day. */
  width: number;
}

/** Minutes since midnight of an ISO moment, in the local time of the browser. */
export function minutesOfDay(iso: string): number {
  const moment = new Date(iso);

  return moment.getHours() * 60 + moment.getMinutes();
}

/**
 * Position of a block on the day axis (percent of the drawn hours). A block that ends before the first hour or starts after the last one is not drawn
 * (null); a block that crosses an edge is clipped.
 */
export function blockBox(
  block: Pick<ScBlock, 'start' | 'end'>,
  startHour = BOARD_START_HOUR,
  endHour = BOARD_END_HOUR,
): ScBlockBox | null {
  const from = startHour * 60;
  const to = endHour * 60;
  const span = to - from;
  const start = Math.max(from, minutesOfDay(block.start));
  const durationMinutes = Math.round(
    (new Date(block.end).getTime() - new Date(block.start).getTime()) / 60000,
  );
  const end = Math.min(to, minutesOfDay(block.start) + durationMinutes);

  if (end <= start || span <= 0) {
    return null;
  }

  return {
    left: round2(((start - from) / span) * 100),
    width: round2(((end - start) / span) * 100),
  };
}

/** Hour marks of the axis (06, 07, ... 22). */
export function hourMarks(startHour = BOARD_START_HOUR, endHour = BOARD_END_HOUR): number[] {
  return Array.from({ length: endHour - startHour + 1 }, (_, index) => startHour + index);
}

/** Left offset in percent of a mark of the axis. */
export function hourOffset(
  hour: number,
  startHour = BOARD_START_HOUR,
  endHour = BOARD_END_HOUR,
): number {
  return round2(((hour - startHour) / (endHour - startHour)) * 100);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// --- Date helpers ---

/** `yyyy-MM-ddTHH:mm` for a `datetime-local` input from an ISO moment (local time). */
export function toLocalInput(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const moment = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, '0');

  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}T${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}

/** ISO moment of a `datetime-local` input value. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

export function todayIso(): string {
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, '0');

  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// --- UDI barcode ---

/** Symbology identifiers a scanner may prepend (`]d2` Data Matrix, `]C1` GS1-128, `]Q3` QR). */
const SYMBOLOGY_PREFIX = /^\](?:d2|C1|Q3|e0)/;

/**
 * Normalises what a keyboard-wedge scanner typed: no symbology identifier, no line end, the group separator kept (the API reads the ASCII 29 and `~`).
 */
export function normalizeUdi(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, '')
    .replace(SYMBOLOGY_PREFIX, '')
    .trim();
}

/** A scan the API can parse: the human readable `(01)...` form or the raw form that starts with the application identifier 01 and a 14 digit GTIN. */
export function looksLikeUdi(raw: string): boolean {
  const value = normalizeUdi(raw);

  return /^\(01\)\d{14}/.test(value) || /^01\d{14}/.test(value);
}

/** GTIN of a scan (null when it has none). */
export function gtinOf(raw: string): string | null {
  const value = normalizeUdi(raw);
  const match = /^\(01\)(\d{14})/.exec(value) ?? /^01(\d{14})/.exec(value);

  return match ? match[1] : null;
}

// --- WHO checklist gates ---

/** The status a procedure must have before a phase can be signed (mirror of the API state machine). */
export const PHASE_BEFORE_STATUS: Record<ScChecklistPhase, ScProcedureStatus> = {
  sign_in: 'checked_in',
  time_out: 'signed_in',
  sign_out: 'in_surgery',
};

/** The status a procedure reaches when a phase is signed. */
export const PHASE_AFTER_STATUS: Record<ScChecklistPhase, ScProcedureStatus> = {
  sign_in: 'signed_in',
  time_out: 'timed_out',
  sign_out: 'signed_out',
};

/** Index of the wizard step to open for a procedure: the first phase that is not signed yet (3 when all are). */
export function wizardStepOf(checklists: readonly ScChecklist[]): number {
  const order: ScChecklistPhase[] = ['sign_in', 'time_out', 'sign_out'];
  const index = order.findIndex(
    (phase) => checklists.find((checklist) => checklist.phase === phase)?.status !== 'completed',
  );

  return index === -1 ? order.length : index;
}

/** Keys of the mandatory items that are not ticked (the Sign button stays disabled while the list is not empty). */
export function missingMandatory(
  items: readonly ScChecklistItem[],
  answers: Readonly<Record<string, boolean>>,
): string[] {
  return items
    .filter((item) => item.mandatory && !(answers[item.key] ?? item.checked))
    .map((item) => item.key);
}

/** Answers of the wizard in the shape of the API. */
export function answersOf(
  items: readonly ScChecklistItem[],
  answers: Readonly<Record<string, boolean>>,
  notes: Readonly<Record<string, string>> = {},
): ScChecklistAnswer[] {
  return items.map((item) => ({
    key: item.key,
    checked: answers[item.key] ?? item.checked,
    note: notes[item.key]?.trim() ? notes[item.key].trim() : null,
  }));
}

export type ScGateReason = 'status' | 'mandatory' | 'counts' | 'completed' | null;

/** Why a phase cannot be signed now (null when it can): wrong state, mandatory items open, counts that do not reconcile at the Sign-Out. */
export function phaseGate(
  procedure: Pick<ScProcedure, 'status' | 'counts'>,
  phase: ScChecklistPhase,
  checklist: ScChecklist | undefined,
  missing: readonly string[],
): ScGateReason {
  if (checklist?.status === 'completed') {
    return 'completed';
  }
  if (procedure.status !== PHASE_BEFORE_STATUS[phase]) {
    return 'status';
  }
  if (missing.length > 0) {
    return 'mandatory';
  }
  if (phase === 'sign_out' && !procedure.counts.reconciled) {
    return 'counts';
  }

  return null;
}

/** Counts that block the Sign-Out: the final counts are recorded and differ from the initial ones. */
export function countsDifference(counts: ScCounts): { gauze: number; instruments: number } | null {
  if (counts.gauze_initial === null || counts.gauze_final === null) {
    return null;
  }

  return {
    gauze: (counts.gauze_final ?? 0) - counts.gauze_initial,
    instruments: (counts.instruments_final ?? 0) - (counts.instruments_initial ?? 0),
  };
}

/** The next action the operating room team takes on a procedure (button of the registry). */
export function nextAction(
  status: ScProcedureStatus,
): 'check_in' | 'sign_in' | 'time_out' | 'incision' | 'sign_out' | 'close' | null {
  switch (status) {
    case 'scheduled':
      return 'check_in';
    case 'checked_in':
      return 'sign_in';
    case 'signed_in':
      return 'time_out';
    case 'timed_out':
      return 'incision';
    case 'in_surgery':
      return 'sign_out';
    case 'signed_out':
      return 'close';
    default:
      return null;
  }
}

export function isOpenProcedure(status: ScProcedureStatus): boolean {
  return status !== 'completed' && status !== 'cancelled';
}

// --- Billing breakdown ---

export interface ScBreakdownRow {
  /** Dictionary key suffix of the row label (`SURGERY.UI.billing.<kind>`). */
  kind: 'covered' | 'deductible' | 'copay' | 'excess' | 'patient';
  amount: number;
}

/** The lines of a claim breakdown; the zero lines are left out except the covered amount. */
export function breakdownRows(claim: ScSplitClaim): ScBreakdownRow[] {
  const rows: ScBreakdownRow[] = [{ kind: 'covered', amount: claim.covered_amount }];
  const optional: [ScBreakdownRow['kind'], number][] = [
    ['deductible', claim.deductible_amount],
    ['copay', claim.copay_amount],
    ['excess', claim.excess_amount],
  ];

  for (const [kind, amount] of optional) {
    if (amount > 0) {
      rows.push({ kind, amount });
    }
  }

  return rows;
}

/** Share of the total (percent, one decimal) a part covers. */
export function sharePercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

export function formatMoney(amount: number, currency: string, locale = 'en'): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Payers that need a billing contact before the invoices are created (every claim with an amount that is not the patient). */
export function claimsNeedingContact(
  claims: readonly {
    sequence: number;
    payer_type: string;
    covered_amount: number;
    status: string;
  }[],
): number[] {
  return claims
    .filter(
      (claim) =>
        claim.payer_type !== 'self_pay' && claim.covered_amount > 0 && claim.status === 'draft',
    )
    .map((claim) => claim.sequence);
}

// --- Fees ---

/** Percent of an accrued share that is backed by the cash received. */
export function collectionPercent(
  split: Pick<ScFeeSplit, 'accrued_amount' | 'collected_amount'>,
): number {
  return sharePercent(split.collected_amount, split.accrued_amount);
}

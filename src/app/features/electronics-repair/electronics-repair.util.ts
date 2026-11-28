import { HttpErrorResponse } from '@angular/common/http';
import {
  ER_CHECK_POINTS,
  ErCheckPoint,
  ErCheckResult,
  ErChecklistResults,
  ErProblem,
  ErTicketStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): counter staff and technicians write. */
export const ELECTRONICS_REPAIR_MODULE = 'erepair';

/** What a store write answers: the screens show the translated error. */
export interface ErOutcome {
  ok: boolean;
  /** Translation key of the refusal (`erepair.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** Values the API reports with the refusal: the placeholders of the text. */
  params: Record<string, string>;
}

export const ER_OK: ErOutcome = { ok: true, errorKey: null, code: null, params: {} };

export function errorKey(code: string | null | undefined): string {
  return `erepair.error.${code ? code : 'unknown'}`;
}

export function problemOf(error: unknown): ErProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as ErProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, its context fills the placeholders. */
export function failureOf(error: unknown): ErOutcome {
  const problem = problemOf(error);
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    params[key] = value === null || value === undefined ? '' : String(value);
  }
  return { ok: false, errorKey: errorKey(problem?.code), code: problem?.code ?? null, params };
}

/** Runs a write: the outcome carries the translated refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<ErOutcome> {
  try {
    await work();
    return ER_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** What a screen shows after a write: a success message or the translated refusal. */
export interface ErFeedback {
  type: 'success' | 'error';
  key: string;
  params: Record<string, string>;
}

export function feedbackOf(outcome: ErOutcome, successKey: string): ErFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, params: {} }
    : { type: 'error', key: outcome.errorKey ?? errorKey(null), params: outcome.params };
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

// --- IMEI ---

/** Luhn check of a string of digits (the check digit of an IMEI is the last one). */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) {
    return false;
  }
  let sum = 0;
  const reversed = [...digits].reverse();
  for (const [index, char] of reversed.entries()) {
    let digit = Number(char);
    if (index % 2 === 1) {
      digit *= 2;
      digit = digit > 9 ? digit - 9 : digit;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export interface ErImeiReading {
  /** The value to store: the 15 digits of an IMEI, or the serial number as typed (upper case). */
  value: string;
  isImei: boolean;
  /** An IMEI must pass the Luhn check; a serial number is accepted as typed. */
  valid: boolean;
  /** Type Allocation Code: the 8 leading digits of a valid IMEI. */
  tac: string | null;
}

/** Reads what the barcode scanner or the keyboard typed in the identifier field. */
export function readImei(raw: string): ErImeiReading {
  const value = raw.trim().toUpperCase();
  const digits = value.replace(/[\s\-/]/g, '');
  if (/^\d{15}$/.test(digits)) {
    const valid = luhnValid(digits);
    return { value: digits, isImei: true, valid, tac: valid ? digits.slice(0, 8) : null };
  }
  return { value, isImei: false, valid: value.length > 0, tac: null };
}

// --- Android unlock pattern ---

/** Pairs of dots whose line passes through a third one: the middle dot must already be part of the pattern. */
const MIDPOINTS: Record<string, number> = {
  '0-2': 1,
  '2-0': 1,
  '3-5': 4,
  '5-3': 4,
  '6-8': 7,
  '8-6': 7,
  '0-6': 3,
  '6-0': 3,
  '1-7': 4,
  '7-1': 4,
  '2-8': 5,
  '8-2': 5,
  '0-8': 4,
  '8-0': 4,
  '2-6': 4,
  '6-2': 4,
};

/** The dot a straight line from `from` to `to` jumps over, or null when it jumps over none. */
export function middleDot(from: number, to: number): number | null {
  return MIDPOINTS[`${from}-${to}`] ?? null;
}

/** A pattern joins at least four distinct dots and never jumps over a dot that was not visited yet (the API enforces the same). */
export function isValidPattern(nodes: readonly number[]): boolean {
  if (nodes.length < 4 || nodes.length > 9) {
    return false;
  }
  const seen: number[] = [];
  for (const [index, node] of nodes.entries()) {
    if (!Number.isInteger(node) || node < 0 || node > 8 || seen.includes(node)) {
      return false;
    }
    if (index > 0) {
      const middle = middleDot(seen[index - 1], node);
      if (middle !== null && !seen.includes(middle)) {
        return false;
      }
    }
    seen.push(node);
  }
  return true;
}

// --- Checklist ---

export function missingPoints(results: ErChecklistResults): ErCheckPoint[] {
  return ER_CHECK_POINTS.filter((point) => results[point] === undefined);
}

export function isChecklistComplete(results: ErChecklistResults): boolean {
  return missingPoints(results).length === 0;
}

/** Marks every point of the checklist with one result (the "all OK" shortcut of the bench). */
export function fillChecklist(result: ErCheckResult): ErChecklistResults {
  return Object.fromEntries(ER_CHECK_POINTS.map((point) => [point, result])) as ErChecklistResults;
}

export function failedPoints(results: ErChecklistResults): ErCheckPoint[] {
  return ER_CHECK_POINTS.filter((point) => results[point] === 'fail');
}

// --- Board ---

/** `mm:ss` (or `h:mm:ss`) of a number of seconds; negative values read as overdue with a leading minus. */
export function formatCountdown(seconds: number): string {
  const abs = Math.abs(Math.trunc(seconds));
  const hours = Math.floor(abs / 3600);
  const minutes = `${Math.floor((abs % 3600) / 60)}`.padStart(2, '0');
  const rest = `${abs % 60}`.padStart(2, '0');
  const body = hours > 0 ? `${hours}:${minutes}:${rest}` : `${minutes}:${rest}`;
  return seconds < 0 ? `-${body}` : body;
}

/** Statuses a card can be moved to by hand from the given column (the API holds the same map in `transitions`). */
export function manualTargets(
  transitions: Partial<Record<ErTicketStatus, ErTicketStatus[]>>,
  from: ErTicketStatus,
): ErTicketStatus[] {
  return transitions[from] ?? [];
}

/** Whether an express ticket is past its promised time. */
export function isOverdue(estimatedCompletionAt: string | null, now: Date = new Date()): boolean {
  return estimatedCompletionAt !== null && new Date(estimatedCompletionAt).getTime() < now.getTime();
}

export function toIsoMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}`;
}

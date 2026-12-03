import { HttpErrorResponse } from '@angular/common/http';
import {
  PsAlertSeverity,
  PsComplianceLevel,
  PsProblem,
  PsScanStatus,
  PsShift,
  PsShiftStatus,
  PsVerificationStatus,
  PsViolation,
} from '@core';

/** Module keys of the access map (`MODULE_ACCESS`): reads, then one module per area of writes. */
export const PS_MODULE = 'private_security_vigilance';
export const PS_MODULE_GUARDS = 'private_security_guards';
export const PS_MODULE_LICENSES = 'private_security_licenses';
export const PS_MODULE_SHIFTS = 'private_security_shifts';
export const PS_MODULE_FIELD = 'private_security_field';
export const PS_MODULE_DISPATCH = 'private_security_dispatch';
export const PS_MODULE_BILLING = 'private_security_billing';

export const PS_UNKNOWN_ERROR_KEY = 'PRIVATE_SECURITY.UI.error.unknown';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API, with every blocking credential. */
export interface PsOutcome {
  ok: boolean;
  /** Code of the refusal (`guard_not_compliant`, `shift_overlap`, ...), null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API. */
  message: string | null;
  /** The credentials that block an assignment (compliance block), empty otherwise. */
  violations: PsViolation[];
}

export const PS_OK: PsOutcome = { ok: true, code: null, message: null, violations: [] };

export function problemOf(error: unknown): PsProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as PsProblem) : null;
}

export function failureOf(error: unknown): PsOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = problem?.detail?.trim() || problem?.message?.trim() || firstFieldError;
  return {
    ok: false,
    code: problem?.code ?? null,
    message: text || null,
    violations: problem?.violations ?? [],
  };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<PsOutcome> {
  try {
    await work();
    return PS_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export interface PsFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  /** Message of the API, preferred to the key when present. */
  text: string | null;
  violations: PsViolation[];
}

export function feedbackOf(outcome: PsOutcome, successKey: string): PsFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null, violations: [] }
    : {
        type: 'error',
        key: PS_UNKNOWN_ERROR_KEY,
        text: outcome.message,
        violations: outcome.violations,
      };
}

/** Dictionary key of the reason of a violation (`PRIVATE_SECURITY.VIOLATION.document_expired`). */
export function violationKey(violation: PsViolation): string {
  return `PRIVATE_SECURITY.VIOLATION.${violation.code}`;
}

// --- Colors of the badges ---

export function complianceColor(level: PsComplianceLevel): string {
  return { compliant: 'green', expiring_soon: 'orange', blocked: 'red' }[level];
}

export function verificationColor(status: PsVerificationStatus): string {
  return (
    {
      valid: 'green',
      expiring_soon: 'orange',
      expired: 'red',
      suspended: 'volcano',
      revoked: 'magenta',
    } as const
  )[status];
}

export function scanColor(status: PsScanStatus): string {
  return (
    {
      on_time: 'green',
      early: 'blue',
      late: 'orange',
      out_of_sequence: 'volcano',
      geofence_mismatch: 'gold',
      missed: 'red',
    } as const
  )[status];
}

export function severityColor(severity: PsAlertSeverity): string {
  return { critical: 'red', high: 'orange', medium: 'gold' }[severity];
}

export function shiftColor(status: PsShiftStatus): string {
  return (
    {
      planned: 'default',
      confirmed: 'blue',
      in_progress: 'green',
      completed: 'cyan',
      missed: 'red',
      cancelled: 'default',
    } as const
  )[status];
}

// --- SLA ---

export interface PsSlaPreview {
  dispatchReactionSeconds: number | null;
  travelSeconds: number | null;
  totalResponseMinutes: number | null;
  /** True when met, false when breached, null while the guard has not arrived. */
  slaMet: boolean | null;
}

/** Live preview of the response times, the same formula as the API: arrival minus alarm, against the target of the contract. */
export function slaPreview(
  received: string | null,
  dispatched: string | null,
  arrived: string | null,
  targetMinutes: number | null,
): PsSlaPreview {
  const at = (value: string | null): number | null => {
    const time = value === null || value === '' ? Number.NaN : new Date(value).getTime();
    return Number.isNaN(time) ? null : Math.floor(time / 1000);
  };
  const start = at(received);
  const dispatchedAt = at(dispatched);
  const arrivedAt = at(arrived);

  if (start === null) {
    return { dispatchReactionSeconds: null, travelSeconds: null, totalResponseMinutes: null, slaMet: null };
  }

  const totalSeconds = arrivedAt === null ? null : Math.max(0, arrivedAt - start);
  return {
    dispatchReactionSeconds: dispatchedAt === null ? null : Math.max(0, dispatchedAt - start),
    travelSeconds:
      dispatchedAt === null || arrivedAt === null ? null : Math.max(0, arrivedAt - dispatchedAt),
    totalResponseMinutes: totalSeconds === null ? null : Math.round((totalSeconds / 60) * 100) / 100,
    slaMet:
      totalSeconds === null || targetMinutes === null ? null : totalSeconds <= targetMinutes * 60,
  };
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Monday of the week of a date (the week of the shift planner starts on Monday). */
export function weekStart(date: Date): Date {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Value of an `<input type="datetime-local">` for an ISO instant (local time, minutes). */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${isoDate(date)}T${`${date.getHours()}`.padStart(2, '0')}:${`${date.getMinutes()}`.padStart(2, '0')}`;
}

/** ISO instant of the value of an `<input type="datetime-local">`, null when empty. */
export function fromLocalInput(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function overlapsDay(shift: PsShift, day: Date): boolean {
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const to = from + 24 * 60 * 60 * 1000;
  return (
    new Date(shift.scheduled_start_at).getTime() < to &&
    new Date(shift.scheduled_end_at).getTime() > from
  );
}

/** Shifts of the week grouped by guard, for the timeline of the planner. */
export function shiftsByGuard(shifts: readonly PsShift[]): { guardId: string; name: string; shifts: PsShift[] }[] {
  const groups = new Map<string, { guardId: string; name: string; shifts: PsShift[] }>();
  for (const shift of shifts) {
    const group = groups.get(shift.security_guard_id) ?? {
      guardId: shift.security_guard_id,
      name: shift.guard?.full_name ?? shift.security_guard_id,
      shifts: [],
    };
    group.shifts.push(shift);
    groups.set(shift.security_guard_id, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// --- Values ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `mm:ss` of a duration in seconds (the reaction and travel times of an intervention). */
export function durationLabel(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) {
    return '—';
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${`${seconds % 60}`.padStart(2, '0')}`;
}

/** Whether a shift can still be changed (a completed, missed or cancelled shift is closed). */
export function isShiftOpen(shift: PsShift): boolean {
  return !['completed', 'missed', 'cancelled'].includes(shift.shift_status);
}

/** The next statuses a shift can move to from its current one (the API enforces the same map). */
export function nextShiftStatuses(status: PsShiftStatus): PsShiftStatus[] {
  return (
    {
      planned: ['confirmed', 'in_progress', 'missed', 'cancelled'],
      confirmed: ['in_progress', 'missed', 'cancelled'],
      in_progress: ['completed'],
      completed: [],
      missed: [],
      cancelled: [],
    } as Record<PsShiftStatus, PsShiftStatus[]>
  )[status];
}

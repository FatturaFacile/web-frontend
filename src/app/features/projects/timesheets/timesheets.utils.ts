import type { ActiveTimer, ReconciliationStatus } from './timesheets.models';

const MS_PER_DAY = 86_400_000;
/** Minutes of tolerance between the clocked attendance and the logged project hours before a day is flagged. */
export const ATTENDANCE_TOLERANCE_HOURS = 0.25;

/**
 * Parses what a person types in a timesheet cell into hours: `1.5`, `1,5`, `1:30`, `90m`, `2h`, `1h30`, `1h 30m`.
 * An empty text is zero hours; anything else that is not a duration, negative or above 24 hours is `null`.
 */
export function parseDuration(text: string): number | null {
  const value = text.trim().toLowerCase().replace(',', '.');

  if (value === '') {
    return 0;
  }

  let hours: number | null = null;
  let match: RegExpMatchArray | null;

  if ((match = value.match(/^(\d{1,2}):([0-5]?\d)$/))) {
    hours = Number(match[1]) + Number(match[2]) / 60;
  } else if ((match = value.match(/^(\d+(?:\.\d+)?)\s*m(?:in)?$/))) {
    hours = Number(match[1]) / 60;
  } else if ((match = value.match(/^(\d+(?:\.\d+)?)\s*h(?:\s*(\d+)\s*m?)?$/))) {
    hours = Number(match[1]) + (match[2] !== undefined ? Number(match[2]) / 60 : 0);
  } else if (/^\d+(?:\.\d+)?$/.test(value) || /^\.\d+$/.test(value)) {
    hours = Number(value);
  }

  if (hours === null || !Number.isFinite(hours) || hours < 0 || hours > 24) {
    return null;
  }

  return Math.round(hours * 100) / 100;
}

/** Hours as shown in a cell: nothing for zero, otherwise up to two decimals without trailing zeros. */
export function formatHours(value: number | string | null | undefined): string {
  const hours = Number(value ?? 0);

  if (!Number.isFinite(hours) || hours === 0) {
    return '';
  }

  return String(Math.round(hours * 100) / 100);
}

/** Hours with two decimals, zero included (totals). */
export function formatTotal(value: number | string | null | undefined): string {
  const hours = Number(value ?? 0);

  return (Number.isFinite(hours) ? hours : 0).toFixed(2);
}

function utc(date: string): number {
  const [year, month, day] = date.split('-').map(Number);

  return Date.UTC(year, month - 1, day);
}

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Monday of the ISO week that holds the date. */
export function mondayOf(date: string): string {
  const ms = utc(date);
  const weekday = new Date(ms).getUTCDay() || 7;

  return iso(ms - (weekday - 1) * MS_PER_DAY);
}

/** ISO 8601 week of the date, like `2026-W49`. */
export function weekIsoOf(date: string): string {
  const thursday = utc(mondayOf(date)) + 3 * MS_PER_DAY;
  const year = new Date(thursday).getUTCFullYear();
  const firstThursday = Date.UTC(year, 0, 4);
  const firstMonday = utc(mondayOf(iso(firstThursday)));
  const week = Math.floor((utc(mondayOf(date)) - firstMonday) / (7 * MS_PER_DAY)) + 1;

  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Monday of an ISO week. */
export function mondayOfWeek(weekIso: string): string {
  const [year, week] = weekIso.split('-W').map(Number);
  const firstMonday = utc(mondayOf(iso(Date.UTC(year, 0, 4))));

  return iso(firstMonday + (week - 1) * 7 * MS_PER_DAY);
}

/** The seven dates, Monday to Sunday, of an ISO week. */
export function weekDates(weekIso: string): string[] {
  const monday = utc(mondayOfWeek(weekIso));

  return Array.from({ length: 7 }, (_, index) => iso(monday + index * MS_PER_DAY));
}

/** The ISO week `offset` weeks away (negative for earlier weeks). */
export function shiftWeek(weekIso: string, offset: number): string {
  return weekIsoOf(iso(utc(mondayOfWeek(weekIso)) + offset * 7 * MS_PER_DAY));
}

/** Today in the local calendar, as `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Compares the clocked attendance of a day with the logged project hours, like the server does: the delta is
 * attendance minus logged hours.
 */
export function classifyAttendance(
  attendanceHours: number,
  loggedHours: number,
): ReconciliationStatus {
  if (attendanceHours <= 0) {
    return loggedHours > 0 ? 'MissingAttendance' : 'Matched';
  }

  const delta = attendanceHours - loggedHours;

  if (Math.abs(delta) <= ATTENDANCE_TOLERANCE_HOURS) {
    return 'Matched';
  }

  return delta > 0 ? 'UnderLogged' : 'OverLogged';
}

/** Seconds of the running timer now: what the server counted when it answered plus the time since, unless paused. */
export function elapsedSeconds(timer: ActiveTimer, receivedAtMs: number, nowMs: number): number {
  if (timer.is_paused) {
    return Math.max(0, Math.floor(timer.elapsed_seconds));
  }

  return Math.max(0, Math.floor(timer.elapsed_seconds + (nowMs - receivedAtMs) / 1000));
}

/** `HH:MM:SS`. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const parts = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];

  return parts.map((part) => String(part).padStart(2, '0')).join(':');
}

/** Tag colour (NG-ZORRO) of a reconciliation status. */
export function reconciliationColor(status: ReconciliationStatus): string {
  switch (status) {
    case 'Matched':
      return 'green';
    case 'MissingAttendance':
      return 'red';
    default:
      return 'orange';
  }
}

/** Tag colour of a period, expense or entry status. */
export function statusColor(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Paid':
      return 'green';
    case 'Submitted':
    case 'Pending':
      return 'blue';
    case 'Rejected':
      return 'red';
    case 'Locked':
      return 'purple';
    default:
      return 'default';
  }
}

/** Mileage amount: kilometres times the rate per kilometre, rounded to the cent. */
export function mileageAmount(
  km: number | null | undefined,
  rate: number | null | undefined,
): number {
  return Math.round((km ?? 0) * (rate ?? 0) * 100) / 100;
}

/** The VAT part of a gross amount for a rate in percent. */
export function vatOfGross(amount: number, ratePercent: number): number {
  if (ratePercent <= 0) {
    return 0;
  }

  return Math.round(((amount * ratePercent) / (100 + ratePercent)) * 100) / 100;
}

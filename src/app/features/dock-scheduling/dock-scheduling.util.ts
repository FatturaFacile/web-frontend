import { HttpErrorResponse } from '@angular/common/http';
import {
  DockAppointmentStatus,
  DockDayHours,
  DockLiability,
  DockSeverity,
  DockSlotRules,
  DockWeeklyHours,
  DockWindow,
} from '@core';

/** A refusal of the API: the screens show its localised text and mark the fields it names. */
export interface DockProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

/** Reads the RFC 7807 body of a failed request: the screens show the localised refusal of the API. */
export function problemOf(error: unknown): DockProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    code: body?.code ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
  };
}

/** HTTP status of a failed request, `0` for anything that is not an HTTP error. */
export function statusOf(error: unknown): number {
  return error instanceof HttpErrorResponse ? error.status : 0;
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Parses `YYYY-MM-DD` as a local date (never through UTC, so the day does not shift). */
export function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function addDays(value: string, days: number): string {
  const date = parseIsoDate(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

/** Monday of the week of a date. */
export function weekStartOf(value: string): string {
  const date = parseIsoDate(value);
  const offset = (date.getDay() + 6) % 7;
  return addDays(value, -offset);
}

/** The `count` consecutive days starting at `start`. */
export function daysFrom(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

/** Weekday key of the dock hours: `"1"` Monday to `"7"` Sunday. */
export function weekdayKey(value: string): string {
  const day = parseIsoDate(value).getDay();
  return String(day === 0 ? 7 : day);
}

/** Wall clock minutes of an ISO-8601 string, read as written (the time of the warehouse, not of the browser). */
export function minutesOfDay(iso: string): number {
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}

/** `HH:mm` of an ISO-8601 string, read as written. */
export function timeOf(iso: string | null | undefined): string {
  const match = iso ? /T(\d{2}:\d{2})/.exec(iso) : null;
  return match ? match[1] : '';
}

/** `YYYY-MM-DD` of an ISO-8601 string, read as written. */
export function dateOf(iso: string | null | undefined): string {
  const match = iso ? /^(\d{4}-\d{2}-\d{2})/.exec(iso) : null;
  return match ? match[1] : '';
}

/** `HH:mm` to minutes since midnight. */
export function clockToMinutes(clock: string): number {
  const [hours, minutes] = clock.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function minutesToClock(total: number): string {
  const safe = Math.max(0, Math.min(24 * 60, Math.round(total)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

/** `1h 25m` / `45m` for a duration in minutes. */
export function durationLabel(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) {
    return `${rest}m`;
  }
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

// --- Status colours ---

export type DockTagColor =
  'default' | 'blue' | 'cyan' | 'geekblue' | 'green' | 'orange' | 'purple' | 'red' | 'gold';

const STATUS_COLORS: Record<DockAppointmentStatus, DockTagColor> = {
  pending_carrier: 'gold',
  confirmed: 'blue',
  checked_in: 'cyan',
  in_yard_queue: 'orange',
  called_to_dock: 'purple',
  loading_unloading: 'geekblue',
  completed: 'green',
  no_show: 'red',
  cancelled: 'default',
};

export function statusColor(status: DockAppointmentStatus): DockTagColor {
  return STATUS_COLORS[status] ?? 'default';
}

const LIABILITY_COLORS: Record<DockLiability, DockTagColor> = {
  within_grace_period: 'green',
  carrier_late_arrival_excluded: 'blue',
  facility_delay_demurrage_risk: 'red',
  force_majeure: 'purple',
};

export function liabilityColor(liability: DockLiability): DockTagColor {
  return LIABILITY_COLORS[liability] ?? 'default';
}

/** Statuses of an appointment that can still be moved or cancelled from the scheduler. */
export function isEditableStatus(status: DockAppointmentStatus): boolean {
  return status === 'pending_carrier' || status === 'confirmed';
}

// --- Grace period (D.Lgs. 286/2005: 90 minutes of free loading / unloading time) ---

export const DEFAULT_GRACE_MINUTES = 90;
export const DEFAULT_THRESHOLDS = { warning: 60, critical: 85 } as const;

/** Green below 60 minutes, warning from 60 to 84, critical from 85 minutes on. */
export function graceSeverity(
  elapsedMinutes: number,
  thresholds: { warning: number; critical: number } = DEFAULT_THRESHOLDS,
): DockSeverity {
  if (elapsedMinutes >= thresholds.critical) {
    return 'critical';
  }
  return elapsedMinutes >= thresholds.warning ? 'warning' : 'ok';
}

/** Share (0 to 100) of the grace period already used, for the progress bar. */
export function gracePercent(
  elapsedMinutes: number,
  graceMinutes: number = DEFAULT_GRACE_MINUTES,
): number {
  if (graceMinutes <= 0) {
    return 100;
  }
  return Math.max(0, Math.min(100, Math.round((elapsedMinutes / graceMinutes) * 100)));
}

export type DockProgressStatus = 'success' | 'normal' | 'exception';

/** Status of the NG-ZORRO progress bar for a severity: green, amber (active) and red. */
export function progressStatus(severity: DockSeverity): DockProgressStatus {
  return severity === 'critical' ? 'exception' : severity === 'warning' ? 'normal' : 'success';
}

/** Stroke colour of the progress bar: green, amber, red. */
export function severityColor(severity: DockSeverity): string {
  return severity === 'critical' ? '#cf1322' : severity === 'warning' ? '#d48806' : '#389e0d';
}

// --- Slot estimate (the dock rules; the API answers the authoritative value) ---

export const DEFAULT_SLOT_RULES: DockSlotRules = {
  base_minutes: 15,
  minutes_per_pallet: 2,
  minutes_per_parcel: 0.5,
  min_slot_minutes: 15,
  max_slot_minutes: 480,
  grid_minutes: 15,
};

export interface DockEstimateParts {
  base: number;
  pallets: number;
  parcels: number;
  raw: number;
  duration: number;
}

/** Base time + minutes per pallet + minutes per parcel, kept within the min / max and rounded up to the grid of the dock. */
export function estimateParts(
  rules: DockSlotRules | null,
  palletCount: number,
  parcelCount = 0,
): DockEstimateParts {
  const effective = rules ?? DEFAULT_SLOT_RULES;
  const base = effective.base_minutes;
  const pallets = effective.minutes_per_pallet * Math.max(0, palletCount);
  const parcels = effective.minutes_per_parcel * Math.max(0, parcelCount);
  const raw = base + pallets + parcels;
  const grid = Math.max(1, effective.grid_minutes);
  const gridded = Math.ceil(raw / grid) * grid;
  const duration = Math.max(
    effective.min_slot_minutes,
    Math.min(effective.max_slot_minutes, gridded),
  );
  return { base, pallets, parcels, raw, duration };
}

// --- Timeline ---

export interface TimelineRange {
  startMinute: number;
  endMinute: number;
}

/** Window shown by the grid: the union of the opening windows, widened to full hours (07:00 to 19:00 when nothing is known). */
export function timelineRange(windows: readonly DockWindow[]): TimelineRange {
  if (windows.length === 0) {
    return { startMinute: 7 * 60, endMinute: 19 * 60 };
  }
  const starts = windows.map((window) => minutesOfDay(window.start));
  const ends = windows.map((window) => {
    const minute = minutesOfDay(window.end);
    return minute === 0 ? 24 * 60 : minute;
  });
  return {
    startMinute: Math.floor(Math.min(...starts) / 60) * 60,
    endMinute: Math.ceil(Math.max(...ends) / 60) * 60,
  };
}

/** Hour labels (`07:00`, `08:00`, ...) of the header of the grid. */
export function hourMarks(range: TimelineRange): string[] {
  const marks: string[] = [];
  for (let minute = range.startMinute; minute < range.endMinute; minute += 60) {
    marks.push(minutesToClock(minute));
  }
  return marks;
}

export interface BlockGeometry {
  left: number;
  width: number;
}

/** Position of a block (percent of the row) from its ISO start and end; clipped to the range, never narrower than 1.5%. */
export function blockGeometry(
  startIso: string,
  endIso: string,
  range: TimelineRange,
): BlockGeometry {
  const total = Math.max(1, range.endMinute - range.startMinute);
  const start = Math.max(range.startMinute, minutesOfDay(startIso));
  const rawEnd = minutesOfDay(endIso);
  const end = Math.min(range.endMinute, rawEnd === 0 ? 24 * 60 : rawEnd);
  const left = ((start - range.startMinute) / total) * 100;
  const width = Math.max(1.5, ((end - start) / total) * 100);
  return {
    left: Math.max(0, Math.min(100, left)),
    width: Math.min(100 - Math.max(0, left), width),
  };
}

/** Position of the "now" marker in percent of the row, or `null` when outside the range. */
export function nowOffset(nowIso: string, range: TimelineRange): number | null {
  const minute = minutesOfDay(nowIso);
  if (minute < range.startMinute || minute > range.endMinute) {
    return null;
  }
  return ((minute - range.startMinute) / Math.max(1, range.endMinute - range.startMinute)) * 100;
}

// --- Dock configuration ---

export const WEEKDAY_KEYS = ['1', '2', '3', '4', '5', '6', '7'] as const;

export function defaultDayHours(): DockDayHours {
  return { open: '07:00', close: '18:00', breaks: [{ start: '12:00', end: '13:00' }] };
}

/** Monday to Friday open with a lunch break, weekend closed. */
export function defaultWeeklyHours(): DockWeeklyHours {
  const weekly: DockWeeklyHours = {};
  for (const key of WEEKDAY_KEYS) {
    weekly[key] = Number(key) <= 5 ? defaultDayHours() : null;
  }
  return weekly;
}

/** True when the day closes after it opens and every break lies inside the opening hours without overlapping the next one. */
export function dayHoursValid(day: DockDayHours | null): boolean {
  if (day === null) {
    return true;
  }
  const open = clockToMinutes(day.open);
  const close = clockToMinutes(day.close);
  if (close <= open) {
    return false;
  }
  let previousEnd = open;
  const ordered = [...day.breaks].sort((a, b) => clockToMinutes(a.start) - clockToMinutes(b.start));
  for (const pause of ordered) {
    const start = clockToMinutes(pause.start);
    const end = clockToMinutes(pause.end);
    if (end <= start || start < previousEnd || end > close) {
      return false;
    }
    previousEnd = end;
  }
  return true;
}

export function weeklyHoursValid(weekly: DockWeeklyHours): boolean {
  return Object.values(weekly).every((day) => dayHoursValid(day));
}

/** True when `max_slot_minutes >= min_slot_minutes` and the grid is a positive number of minutes. */
export function slotRulesValid(rules: DockSlotRules): boolean {
  return rules.max_slot_minutes >= rules.min_slot_minutes && rules.grid_minutes > 0;
}

// --- Misc ---

/** Absolute URL of a booking link path, for the clipboard. */
export function bookingUrl(origin: string, path: string): string {
  return `${origin.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Plates are written without spaces or dashes and in capitals. */
export function normalizePlate(value: string): string {
  return value.replace(/[\s-]+/g, '').toUpperCase();
}

/** Drops the empty filters so they do not reach the query string. */
export function activeFilters<T extends object>(filters: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

/** Name of the dictionary key of an enumeration value, e.g. `enumKey('STATUS', 'confirmed')`. */
export function enumKey(group: string, value: string): string {
  return `DOCK_SCHEDULING.UI.${group}.${value}`;
}

/** Writes a text to the clipboard (Clipboard API, with a hidden textarea as the fallback); false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea fallback
  }
  if (typeof document === 'undefined') {
    return false;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

/** Absolute URL of the booking link of the page origin. */
export function absoluteBookingUrl(path: string): string {
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return bookingUrl(origin, path);
}

/** Parts of the range not covered by an opening window (breaks, nights, closed day), as percent of the row, for the hatched shading. */
export function closedSegments(
  windows: readonly DockWindow[],
  range: TimelineRange,
): BlockGeometry[] {
  const total = Math.max(1, range.endMinute - range.startMinute);
  const open = windows
    .map((window) => {
      const end = minutesOfDay(window.end);
      return { start: minutesOfDay(window.start), end: end === 0 ? 24 * 60 : end };
    })
    .sort((a, b) => a.start - b.start);
  const segments: BlockGeometry[] = [];
  let cursor = range.startMinute;
  const push = (from: number, to: number): void => {
    if (to > from) {
      segments.push({
        left: ((from - range.startMinute) / total) * 100,
        width: ((to - from) / total) * 100,
      });
    }
  };
  for (const window of open) {
    push(cursor, Math.min(window.start, range.endMinute));
    cursor = Math.max(cursor, window.end);
  }
  push(cursor, range.endMinute);
  return segments;
}

/** `YYYY-MM-DD HH:mm:ss` of an ISO-8601 string, read as written; an empty string for no value. */
export function dateTimeLabel(iso: string | null | undefined): string {
  const match = iso ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(iso) : null;
  return match ? `${match[1]} ${match[2]}` : '';
}

/** Offers a JSON document as a file download; false outside a browser. */
export function downloadJson(filename: string, data: unknown): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}

/** `data:image/svg+xml;base64,...` of an SVG document, to show a QR code delivered as markup in an `img`. */
export function svgToDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/** Offers a data URI (the PNG of a QR code) as a file download; false outside a browser. */
export function downloadDataUri(filename: string, dataUri: string): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const link = document.createElement('a');
  link.href = dataUri;
  link.download = filename;
  link.click();
  return true;
}

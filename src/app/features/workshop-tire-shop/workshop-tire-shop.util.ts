import { HttpErrorResponse } from '@angular/common/http';
import {
  WtsAlertSeverity,
  WtsBay,
  WtsBookingConfig,
  WtsCountry,
  WtsDamageMark,
  WtsDamageZone,
  WtsDeposit,
  WtsDepositStatus,
  WtsInspectionStatus,
  WtsInvoiceLine,
  WtsLabel,
  WtsMapBin,
  WtsMapRack,
  WtsPickingRow,
  WtsPlannerBooking,
  WtsProblem,
  WtsSeason,
  WtsTimeLog,
  WtsTreadConfig,
  WtsVatRegime,
  WtsVehiclePayload,
  WtsVehicleSpec,
  WtsWarehouseMap,
  WtsWheel,
  WtsWheelCode,
  WtsWorkOrderStatus,
} from '@core';
import { downloadBlob } from '@shared';

/** Module key of the access map (`MODULE_ACCESS`), the permission module and the feature flag of the vertical. */
export const WORKSHOP_TIRE_SHOP_MODULE = 'workshop_tire_shop';

/** Translation key prefix of the vertical (group `workshopTireShop`). */
export const T = 'workshopTireShop';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the text the API translated, or the first validation message. */
export interface WtsOutcome {
  ok: boolean;
  /** Translated refusal (`detail` of the problem or the first validation message), null on success or when the API said nothing. */
  message: string | null;
  /** `code` of the problem, the screens branch on it (`bay_overlap`, `no_bay_available`, ...). */
  code: string | null;
  /** Values the API reports with the refusal. */
  context: Record<string, unknown>;
}

export const WTS_OK: WtsOutcome = { ok: true, message: null, code: null, context: {} };

export function problemOf(error: unknown): WtsProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as WtsProblem) : null;
}

/** First message of a 422 `errors` map. */
export function firstValidationMessage(problem: WtsProblem | null): string | null {
  for (const messages of Object.values(problem?.errors ?? {})) {
    if (messages.length > 0) {
      return messages[0];
    }
  }
  return null;
}

export function failureOf(error: unknown): WtsOutcome {
  const problem = problemOf(error);
  return {
    ok: false,
    message: problem?.detail ?? firstValidationMessage(problem),
    code: problem?.code ?? null,
    context: problem?.context ?? {},
  };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<WtsOutcome> {
  try {
    await work();
    return WTS_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** What a screen shows after a write. */
export interface WtsFeedback {
  type: 'success' | 'error';
  /** Translation key of a success message, null for an error (the text of the API is shown). */
  key: string | null;
  text: string | null;
}

export function feedbackOf(outcome: WtsOutcome, successKey: string): WtsFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : {
        type: 'error',
        key: outcome.message === null ? `${T}.general.error` : null,
        text: outcome.message,
      };
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Empty strings and blanks become null before they go to the API. */
export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Plate as the API stores it: upper case, no spaces or dashes. */
export function normalizePlate(value: string): string {
  return value.replace(/[\s.-]/g, '').toUpperCase();
}

// --- Dates ---

export function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Monday of the week of the date. */
export function startOfWeek(date: Date): Date {
  const day = (date.getDay() + 6) % 7;
  return addDays(startOfDay(date), -day);
}

export function isoOf(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function dateOf(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Whole days from `today` to a date (negative when past): the countdown of an inspection. */
export function daysUntil(due: string | null, today: Date = new Date()): number | null {
  if (!due) {
    return null;
  }
  const [year, month, day] = due.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) {
    return null;
  }
  const target = Date.UTC(year, month - 1, day);
  const origin = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - origin) / 86_400_000);
}

// --- Inspection countdown and rule indicator (CH MFK 5-3-2, IT revisione 4-2) ---

/** Same thresholds as the API: overdue below 0 days, critical up to 15, warning up to 60. */
export const INSPECTION_CRITICAL_DAYS = 15;
export const INSPECTION_WARNING_DAYS = 60;

export function inspectionStatusFor(days: number | null): WtsInspectionStatus {
  if (days === null) {
    return 'unknown';
  }
  if (days < 0) {
    return 'overdue';
  }
  if (days <= INSPECTION_CRITICAL_DAYS) {
    return 'critical';
  }
  return days <= INSPECTION_WARNING_DAYS ? 'warning' : 'ok';
}

/** NG-ZORRO tag colour of an inspection status. */
export function inspectionColor(status: WtsInspectionStatus): string {
  switch (status) {
    case 'ok':
      return 'green';
    case 'warning':
      return 'gold';
    case 'critical':
      return 'orange';
    case 'overdue':
      return 'red';
    default:
      return 'default';
  }
}

export interface WtsCountdown {
  key: string;
  params: Record<string, number>;
}

/** Text of the countdown: "in 12 days" or "overdue by 3 days". */
export function countdownOf(days: number | null): WtsCountdown | null {
  if (days === null) {
    return null;
  }
  return days < 0
    ? { key: `${T}.vehicle.inspectionOverdue`, params: { days: Math.abs(days) } }
    : { key: `${T}.vehicle.inspectionIn`, params: { days } };
}

/** Translation key of the rule of the inspection: the key of the API when there is one, else built from the rule code. */
export function ruleKeyOf(
  ruleCode: string | null | undefined,
  labelKey?: string | null,
): string | null {
  if (labelKey) {
    return labelKey.startsWith(`${T}.`) ? labelKey : `${T}.${labelKey}`;
  }
  return ruleCode ? `${T}.rule.${ruleCode}` : null;
}

/** Years after the first registration of the inspections of a rule, for the progress hint: 5-3-2 becomes [5, 8, 10]. */
export function inspectionYears(
  firstYears: number | null,
  thenYears: number[],
  count = 3,
): number[] {
  if (firstYears === null) {
    return [];
  }
  const years = [firstYears];
  for (let index = 0; index < count - 1; index += 1) {
    const step = thenYears[Math.min(index, thenYears.length - 1)] ?? firstYears;
    years.push(years[years.length - 1] + step);
  }
  return years;
}

// --- Tire hotel: tread depth, four corners ---

/** Fallback of the thresholds when the dictionary of the API is not loaded: the same reference values as `config/workshop_tire_shop.php`. */
export const DEFAULT_TREAD: WtsTreadConfig = { legal_minimum_mm: 1.6, winter_recommended_mm: 4 };

/** Fallback of the VAT rates (percent) while the dictionary is not loaded: the reference values of `config/workshop_tire_shop.php`, to be checked by the tax advisor. */
export const DEFAULT_VAT: Record<string, Record<WtsVatRegime, number>> = {
  CH: { standard: 8.1, reduced: 2.6, exempt: 0 },
  IT: { standard: 22, reduced: 10, exempt: 0 },
};

/** The four corners in the order of the widget: front axle on top, rear axle below. */
export const WHEEL_ORDER: readonly WtsWheel[] = ['fl', 'fr', 'rl', 'rr'];

/** AS (front left), AD (front right), PS (rear left), PD (rear right) mapped to the wheel field of the API. */
export const WHEEL_BY_CODE: Readonly<Record<WtsWheelCode, WtsWheel>> = {
  AS: 'fl',
  AD: 'fr',
  PS: 'rl',
  PD: 'rr',
};

export const CODE_BY_WHEEL: Readonly<Record<WtsWheel, WtsWheelCode>> = {
  fl: 'AS',
  fr: 'AD',
  rl: 'PS',
  rr: 'PD',
};

export type WtsDepthField =
  'tread_depth_fl_mm' | 'tread_depth_fr_mm' | 'tread_depth_rl_mm' | 'tread_depth_rr_mm';

export function depthField(wheel: WtsWheel): WtsDepthField {
  return `tread_depth_${wheel}_mm`;
}

export type WtsDepths = Record<WtsWheel, number | null>;

export function depthsOf(source: Partial<Record<WtsDepthField, number | null>>): WtsDepths {
  return {
    fl: source.tread_depth_fl_mm ?? null,
    fr: source.tread_depth_fr_mm ?? null,
    rl: source.tread_depth_rl_mm ?? null,
    rr: source.tread_depth_rr_mm ?? null,
  };
}

/** A live alert of the widget, same codes and thresholds as the warnings of the API. */
export interface WtsLiveAlert {
  code: 'tread.below_legal_minimum' | 'tread.below_winter_recommended';
  severity: WtsAlertSeverity;
  wheel: WtsWheel;
  positionCode: WtsWheelCode;
  depth: number;
  threshold: number;
}

/**
 * Alerts of a set while the mechanic types the depths: below the legal minimum is a danger on any set, below the winter recommendation a warning
 * on winter and all season sets only. A wheel raises one alert, the worse one.
 */
export function treadAlerts(
  depths: WtsDepths,
  season: WtsSeason | null,
  thresholds: WtsTreadConfig = DEFAULT_TREAD,
): WtsLiveAlert[] {
  const alerts: WtsLiveAlert[] = [];
  for (const wheel of WHEEL_ORDER) {
    const depth = depths[wheel];
    if (depth === null || Number.isNaN(depth)) {
      continue;
    }
    if (depth < thresholds.legal_minimum_mm) {
      alerts.push({
        code: 'tread.below_legal_minimum',
        severity: 'danger',
        wheel,
        positionCode: CODE_BY_WHEEL[wheel],
        depth,
        threshold: thresholds.legal_minimum_mm,
      });
    } else if (season !== 'summer' && season !== null && depth < thresholds.winter_recommended_mm) {
      alerts.push({
        code: 'tread.below_winter_recommended',
        severity: 'warning',
        wheel,
        positionCode: CODE_BY_WHEEL[wheel],
        depth,
        threshold: thresholds.winter_recommended_mm,
      });
    }
  }
  return alerts;
}

/** Severity of a single wheel, for the colour of its tire in the widget. */
export function wheelSeverity(
  alerts: readonly WtsLiveAlert[],
  wheel: WtsWheel,
): WtsAlertSeverity | null {
  return alerts.find((alert) => alert.wheel === wheel)?.severity ?? null;
}

export function alertKey(code: string): string {
  return `${T}.warning.${code}`;
}

export function alertColor(severity: WtsAlertSeverity): string {
  return severity === 'danger' ? 'red' : severity === 'warning' ? 'orange' : 'blue';
}

// --- Tire hotel: statuses ---

export function depositColor(status: WtsDepositStatus): string {
  switch (status) {
    case 'checked_in':
      return 'green';
    case 'picking_requested':
      return 'gold';
    case 'prepared_for_bay':
      return 'blue';
    case 'disposed':
      return 'red';
    default:
      return 'default';
  }
}

export function workOrderColor(status: WtsWorkOrderStatus): string {
  switch (status) {
    case 'booked':
      return 'blue';
    case 'checked_in':
    case 'in_progress':
      return 'gold';
    case 'completed':
      return 'green';
    case 'invoiced':
      return 'purple';
    case 'cancelled':
      return 'red';
    default:
      return 'default';
  }
}

export function seasonKey(season: string): string {
  return `${T}.enum.SEASON_TYPE.${season}`;
}

// --- ZPL labels ---

/** The text fields (`^FD...^FS`) of a ZPL II label: what the printer prints, for the on-screen preview. */
export function zplFields(zpl: string): string[] {
  const fields: string[] = [];
  for (const match of zpl.matchAll(/\^FD([\s\S]*?)\^FS/g)) {
    const value = match[1].replace(/\^FH\\?/g, '').trim();
    if (value !== '') {
      fields.push(value);
    }
  }
  return fields;
}

/** The four labels of a set as one printable `.zpl` file. */
export function zplFileContent(labels: readonly WtsLabel[]): string {
  return labels.map((label) => label.zpl.trim()).join('\n') + '\n';
}

export function zplFileName(depositCode: string): string {
  return `${depositCode.replace(/[^A-Za-z0-9_-]/g, '_')}.zpl`;
}

/** Downloads the labels as a `.zpl` file (the label printer reads it as raw ZPL II). */
export function downloadZpl(labels: readonly WtsLabel[], depositCode: string): void {
  downloadBlob(
    new Blob([zplFileContent(labels)], { type: 'application/zpl;charset=utf-8' }),
    zplFileName(depositCode),
  );
}

// --- Warehouse map ---

export type WtsBinState = 'locked' | 'full' | 'partial' | 'free';

export function binState(
  bin: Pick<WtsMapBin, 'is_locked' | 'occupied' | 'capacity_sets'>,
): WtsBinState {
  if (bin.is_locked) {
    return 'locked';
  }
  if (bin.occupied <= 0) {
    return 'free';
  }
  return bin.occupied >= bin.capacity_sets ? 'full' : 'partial';
}

/** Bins of a rack grouped by shelf, the shelves in order. */
export function shelvesOf(rack: WtsMapRack): { code: string; bins: WtsMapBin[] }[] {
  const shelves = new Map<string, WtsMapBin[]>();
  for (const bin of rack.bins) {
    const code = bin.shelf_code ?? '-';
    shelves.set(code, [...(shelves.get(code) ?? []), bin]);
  }
  return [...shelves.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([code, bins]) => ({ code, bins }));
}

export function allBins(map: WtsWarehouseMap | null): WtsMapBin[] {
  return (map?.zones ?? []).flatMap((zone) =>
    zone.aisles.flatMap((aisle) => aisle.racks.flatMap((rack) => rack.bins)),
  );
}

export function binUtilisation(bin: Pick<WtsMapBin, 'occupied' | 'capacity_sets'>): number {
  return bin.capacity_sets <= 0
    ? 0
    : Math.min(100, Math.round((bin.occupied / bin.capacity_sets) * 100));
}

// --- Picking queue ---

export interface WtsPickingTiming {
  kind: 'none' | 'upcoming' | 'late';
  minutes: number;
}

export function pickingTiming(
  row: Pick<WtsPickingRow, 'minutes_until_appointment'>,
): WtsPickingTiming {
  const minutes = row.minutes_until_appointment;
  if (minutes === null) {
    return { kind: 'none', minutes: 0 };
  }
  return minutes < 0 ? { kind: 'late', minutes: Math.abs(minutes) } : { kind: 'upcoming', minutes };
}

// --- Planner ---

export interface WtsDayWindow {
  start: number;
  end: number;
}

function minutesOf(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return (hour || 0) * 60 + (minute || 0);
}

export const DEFAULT_BOOKING_CONFIG: WtsBookingConfig = {
  slot_minutes: 30,
  day_start: '08:00',
  day_end: '18:00',
  default_duration_minutes: { mechanic: 120, alignment: 60, tire_change: 45 },
};

/** The opening window of a day in epoch milliseconds. */
export function dayWindow(
  day: Date,
  config: WtsBookingConfig = DEFAULT_BOOKING_CONFIG,
): WtsDayWindow {
  const base = startOfDay(day).getTime();
  return {
    start: base + minutesOf(config.day_start) * 60_000,
    end: base + minutesOf(config.day_end) * 60_000,
  };
}

export interface WtsPlacement {
  left: number;
  width: number;
}

/** Position of a booking in the timeline of a day, in percent of the opening window; null when it falls outside. */
export function placementOf(
  booking: Pick<WtsPlannerBooking, 'scheduled_start' | 'scheduled_end'>,
  window: WtsDayWindow,
): WtsPlacement | null {
  const start = dateOf(booking.scheduled_start)?.getTime();
  const end = dateOf(booking.scheduled_end)?.getTime();
  if (start === undefined || end === undefined || end <= window.start || start >= window.end) {
    return null;
  }
  const span = window.end - window.start;
  const left = (Math.max(start, window.start) - window.start) / span;
  const right = (Math.min(end, window.end) - window.start) / span;
  return { left: left * 100, width: Math.max((right - left) * 100, 1) };
}

/** Time under a horizontal offset (percent of the window), snapped to the slot grid. */
export function timeAtOffset(percent: number, window: WtsDayWindow, stepMinutes: number): Date {
  const clamped = Math.min(Math.max(percent, 0), 100);
  const raw = window.start + ((window.end - window.start) * clamped) / 100;
  const step = Math.max(1, stepMinutes) * 60_000;
  return new Date(Math.round((raw - window.start) / step) * step + window.start);
}

/** Percent offset of a pointer inside the row. */
export function offsetPercent(clientX: number, rect: { left: number; width: number }): number {
  return rect.width <= 0 ? 0 : ((clientX - rect.left) / rect.width) * 100;
}

export interface WtsMovedBooking {
  start: Date;
  end: Date;
}

/** A booking moved by a drag: the new start follows the pointer delta (snapped to the slot grid), the duration stays. */
export function moveBooking(
  booking: Pick<WtsPlannerBooking, 'scheduled_start' | 'scheduled_end'>,
  deltaPercent: number,
  window: WtsDayWindow,
  stepMinutes: number,
): WtsMovedBooking | null {
  const start = dateOf(booking.scheduled_start);
  const end = dateOf(booking.scheduled_end);
  if (!start || !end) {
    return null;
  }
  const delta = (deltaPercent / 100) * (window.end - window.start);
  const step = Math.max(1, stepMinutes) * 60_000;
  const shift = Math.round(delta / step) * step;
  return { start: new Date(start.getTime() + shift), end: new Date(end.getTime() + shift) };
}

/** Index of the bay row under a vertical pointer position. */
export function rowIndexAt(
  clientY: number,
  gridTop: number,
  rowHeight: number,
  rowCount: number,
): number {
  if (rowCount <= 0) {
    return -1;
  }
  return Math.min(rowCount - 1, Math.max(0, Math.floor((clientY - gridTop) / rowHeight)));
}

/** Hour marks of the timeline header: label and percent offset. */
export function hourMarks(window: WtsDayWindow): { hour: number; left: number }[] {
  const marks: { hour: number; left: number }[] = [];
  const span = window.end - window.start;
  const firstHour = new Date(window.start).getHours();
  const lastHour = new Date(window.end).getHours();
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const at = new Date(window.start);
    at.setHours(hour, 0, 0, 0);
    marks.push({ hour, left: ((at.getTime() - window.start) / span) * 100 });
  }
  return marks;
}

/** Default end of a booking made by a click: the usual duration of the bay type. */
export function defaultEnd(
  start: Date,
  bay: Pick<WtsBay, 'bay_type'>,
  config: WtsBookingConfig = DEFAULT_BOOKING_CONFIG,
): Date {
  return new Date(start.getTime() + (config.default_duration_minutes[bay.bay_type] ?? 60) * 60_000);
}

/** Booking of a bay that starts on a calendar day (week view). */
export function bookingsOn(bookings: readonly WtsPlannerBooking[], day: Date): WtsPlannerBooking[] {
  const key = ymd(day);
  return bookings.filter((booking) => {
    const start = dateOf(booking.scheduled_start);
    return start !== null && ymd(start) === key;
  });
}

/** Whether the tires of a tire change booking are on the bay: true, false, or null when the booking has no tire concern. */
export function tiresReady(booking: Pick<WtsPlannerBooking, 'tire_readiness'>): boolean | null {
  const readiness = booking.tire_readiness;
  return readiness && readiness.has_deposit ? readiness.ready : null;
}

// --- Work order: damage markers ---

export interface WtsRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A pointer position inside the silhouette as percentages (0 to 100, one decimal) of its box. */
export function markerFromPointer(
  clientX: number,
  clientY: number,
  rect: WtsRect,
): { x: number; y: number } {
  const clamp = (value: number): number => Math.min(100, Math.max(0, Math.round(value * 10) / 10));
  return {
    x: clamp(rect.width <= 0 ? 0 : ((clientX - rect.left) / rect.width) * 100),
    y: clamp(rect.height <= 0 ? 0 : ((clientY - rect.top) / rect.height) * 100),
  };
}

/** ViewBox of the silhouette: 100 wide, 200 tall (top view, front at the top), so a vertical percent is twice as many units. */
export const SILHOUETTE_VIEWBOX = { width: 100, height: 200 } as const;

export function markerToSvg(mark: Pick<WtsDamageMark, 'x' | 'y'>): { cx: number; cy: number } {
  return {
    cx: (mark.x / 100) * SILHOUETTE_VIEWBOX.width,
    cy: (mark.y / 100) * SILHOUETTE_VIEWBOX.height,
  };
}

/** The body zone under a point (percent of the silhouette): front and rear ends, the roof in the middle, the sides elsewhere. */
export function zoneAt(x: number, y: number): WtsDamageZone {
  if (y < 20) {
    return 'front';
  }
  if (y > 80) {
    return 'rear';
  }
  if (x >= 30 && x <= 70 && y >= 32 && y <= 68) {
    return 'roof';
  }
  return x < 50 ? 'left' : 'right';
}

export function damageZoneKey(zone: string): string {
  return `${T}.damage.${zone}`;
}

/** Number of marks per zone, for the summary under the silhouette. */
export function marksPerZone(marks: readonly WtsDamageMark[]): { zone: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const mark of marks) {
    counts.set(mark.zone, (counts.get(mark.zone) ?? 0) + 1);
  }
  return [...counts.entries()].map(([zone, count]) => ({ zone, count }));
}

// --- Work order: technician time tracker ---

export function openTimeLog(logs: readonly WtsTimeLog[]): WtsTimeLog | null {
  return logs.find((log) => log.ended_at === null) ?? null;
}

/** Starts the timer of a technician; nothing happens while a timer of the same technician is already running. */
export function startTimeLog(
  logs: readonly WtsTimeLog[],
  technician: string | null,
  now: Date,
): WtsTimeLog[] {
  if (logs.some((log) => log.ended_at === null && log.technician_user_id === technician)) {
    return [...logs];
  }
  return [
    ...logs,
    { technician_user_id: technician, started_at: now.toISOString(), ended_at: null },
  ];
}

/** Stops every running timer. */
export function stopTimeLogs(logs: readonly WtsTimeLog[], now: Date): WtsTimeLog[] {
  return logs.map((log) => (log.ended_at === null ? { ...log, ended_at: now.toISOString() } : log));
}

export function logMinutes(log: WtsTimeLog, now: Date): number {
  const start = dateOf(log.started_at)?.getTime();
  const end = dateOf(log.ended_at)?.getTime() ?? now.getTime();
  return start === undefined ? 0 : Math.max(0, Math.round((end - start) / 60_000));
}

export function totalMinutes(logs: readonly WtsTimeLog[], now: Date): number {
  return logs.reduce((sum, log) => sum + logMinutes(log, now), 0);
}

/** "1:05" for 65 minutes. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

// --- Work order: lines and invoice ---

export function splitInvoiceLines(lines: readonly WtsInvoiceLine[]): {
  labor: WtsInvoiceLine[];
  parts: WtsInvoiceLine[];
  regulatory: WtsInvoiceLine[];
} {
  return {
    labor: lines.filter((line) => line.kind === 'labor'),
    parts: lines.filter((line) => line.kind === 'part'),
    regulatory: lines.filter((line) => line.kind === 'regulatory'),
  };
}

/** Note under the statutory lines: PFU for Italy, vRG for Switzerland. */
export function regulatoryNoteKey(jurisdiction: WtsCountry): string {
  return jurisdiction === 'IT' ? `${T}.invoice.pfuNote` : `${T}.invoice.vrgNote`;
}

/** The statutory contribution of a regulatory line: `PFU` for Italy, `VRG` for Switzerland (the code of the line). */
export function regulatoryKind(line: Pick<WtsInvoiceLine, 'code'>): 'PFU' | 'VRG' | null {
  const code = (line.code ?? '').toUpperCase();
  return code.startsWith('PFU') ? 'PFU' : code.startsWith('VRG') ? 'VRG' : null;
}

/** Tire lines need a weight and a category: they drive the PFU and the vRG. */
export function tireLineComplete(line: {
  is_tire: boolean;
  tire_weight_kg: number | null;
  tire_category: string | null;
}): boolean {
  return (
    !line.is_tire ||
    (line.tire_weight_kg !== null && line.tire_weight_kg > 0 && line.tire_category !== null)
  );
}

// --- Campaigns ---

export function isMonthDay(value: string): boolean {
  const match = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(value);
  if (!match) {
    return false;
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  return day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** The windows typed as tags: whole numbers from 0 to 365, no duplicates, widest first. */
export function parseWindows(values: readonly (string | number)[]): number[] {
  const windows = new Set<number>();
  for (const value of values) {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 365) {
      windows.add(parsed);
    }
  }
  return [...windows].sort((a, b) => b - a);
}

// --- Misc ---

/** Deposits whose `allowed_transitions` include a target: enables the action buttons. */
export function canMove(
  deposit: Pick<WtsDeposit, 'allowed_transitions'>,
  target: WtsDepositStatus,
): boolean {
  return deposit.allowed_transitions.includes(target);
}

export function canTransition(
  order: { allowed_transitions: WtsWorkOrderStatus[] },
  target: WtsWorkOrderStatus,
): boolean {
  return order.allowed_transitions.includes(target);
}

/** The vehicle to create from the result of a registry lookup (connector auto-fill): every field the connector knows. */
export function vehiclePayloadFromSpec(
  spec: WtsVehicleSpec,
  fallbackPlate: string,
): WtsVehiclePayload {
  return {
    license_plate: normalizePlate(spec.license_plate ?? fallbackPlate),
    vin_number: spec.vin_number,
    swiss_type_approval_code: spec.swiss_type_approval_code,
    country_code: spec.country_code ?? undefined,
    vehicle_class: spec.vehicle_class ?? undefined,
    make: spec.make,
    model: spec.model,
    version: spec.version,
    engine_code: spec.engine_code,
    fuel_type: spec.fuel_type,
    kw_power: spec.kw_power,
    first_registration_date: spec.first_registration_date,
    approved_tire_sizes: spec.approved_tire_sizes,
  };
}

/** Label of a vehicle in the selects: plate, make and model. */
export function vehicleLabel(vehicle: {
  license_plate: string;
  make?: string | null;
  model?: string | null;
}): string {
  return [vehicle.license_plate, vehicle.make, vehicle.model].filter((part) => !!part).join(' ');
}

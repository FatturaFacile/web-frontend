import { HttpErrorResponse } from '@angular/common/http';
import {
  AttendanceAnomaly,
  AttendanceClockEvent,
  AttendanceGeofenceSite,
  AttendanceJurisdiction,
  AttendancePosition,
  AttendanceProblem,
  AttendanceStatus,
  AttendanceTeleworkQuota,
} from '@core';

/** Annual gross salary (CHF) a waiver of the time recording (art. 73a OLL 1) needs to exceed. */
export const WAIVER_MINIMUM_SALARY_CHF = 120_000;

/** The longest range of the inspection audit the API exports. */
export const AUDIT_MAXIMUM_DAYS = 366;

/** Key of the answer shown when a refusal carries no code the dictionary knows. */
export const GENERIC_ERROR_KEY = 'ATTENDANCE.ERR.generic';

export type MessageValues = Record<string, string | number>;

/** Key of the label of a backed enum case: `ATTENDANCE.ENUM.<NAME>.<value>`. */
export function enumKey(name: string, value: string): string {
  return `ATTENDANCE.ENUM.${name}.${value}`;
}

/** Key of the description of an anomaly code: `ATTENDANCE.ANOMALY_<CODE>`. */
export function anomalyKey(code: string): string {
  return `ATTENDANCE.ANOMALY_${code}`;
}

/** Key of the short title of an anomaly code: `ATTENDANCE.ENUM.ANOMALY_CODE.<CODE>`. */
export function anomalyTitleKey(code: string): string {
  return enumKey('ANOMALY_CODE', code);
}

/** Key of the text of an API refusal code: `ATTENDANCE.ERR.<code>`. */
export function errorKey(code: string): string {
  return `ATTENDANCE.ERR.${code}`;
}

const JURISDICTION_ZONES: Readonly<Record<AttendanceJurisdiction, string>> = {
  CH: 'Europe/Zurich',
  IT: 'Europe/Rome',
};

/** The time zone of the establishment of a jurisdiction (the API reports it as `timezone` of the profile). */
export function zoneOfJurisdiction(jurisdiction: AttendanceJurisdiction): string {
  return JURISDICTION_ZONES[jurisdiction];
}

/** Minutes as `h:mm` (a week of 40 hours is `40:00`), negative values with a leading minus. */
export function formatMinutes(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const absolute = Math.abs(Math.round(minutes));
  return `${sign}${Math.floor(absolute / 60)}:${String(absolute % 60).padStart(2, '0')}`;
}

/** Minutes as a signed `+h:mm` / `-h:mm` delta; zero has no sign. */
export function formatSignedMinutes(minutes: number): string {
  if (Math.round(minutes) === 0) {
    return '0:00';
  }
  return `${minutes > 0 ? '+' : ''}${formatMinutes(minutes)}`;
}

/** Seconds as `HH:MM:SS` for the live timer. */
export function formatTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return [hours, minutes, total % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Hours typed by a person (`7.5`) as whole minutes. */
export function hoursToMinutes(hours: number): number {
  return Math.round(hours * 60);
}

/** Whole minutes as hours with at most two decimals (`450` is `7.5`). */
export function minutesToHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

/** `HH:mm` of an instant in the time zone of the establishment. */
export function formatClock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(iso));
}

/** One interval of work: the end is null while the interval is open. */
export interface PunchSegment {
  start: string;
  end: string | null;
}

/** The working intervals of a day in the time zone of the establishment, built from the punches in order. */
export function punchSegments(
  events: readonly Pick<AttendanceClockEvent, 'event_type' | 'occurred_at'>[],
  timeZone: string,
): PunchSegment[] {
  const sorted = [...events].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
  const segments: PunchSegment[] = [];
  let start: string | null = null;
  for (const event of sorted) {
    const clock = formatClock(event.occurred_at, timeZone);
    if (event.event_type === 'clock_in' || event.event_type === 'break_end') {
      start = clock;
    } else if (
      (event.event_type === 'break_start' || event.event_type === 'clock_out') &&
      start !== null
    ) {
      segments.push({ start, end: clock });
      start = null;
    }
  }
  if (start !== null) {
    segments.push({ start, end: null });
  }
  return segments;
}

/** The timeline of a day, e.g. `08:30 → 12:30 | 13:30 → 17:30`; an open interval ends with an ellipsis. */
export function punchTimeline(
  events: readonly Pick<AttendanceClockEvent, 'event_type' | 'occurred_at'>[],
  timeZone: string,
): string {
  return punchSegments(events, timeZone)
    .map((segment) => `${segment.start} → ${segment.end ?? '…'}`)
    .join(' | ');
}

const EARTH_RADIUS_METERS = 6_371_000;

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great circle distance between two positions in metres (haversine). */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type GeofenceCheckState = 'inside' | 'outside' | 'no_sites';

export interface GeofenceCheck {
  state: GeofenceCheckState;
  /** The nearest active site, or null without sites. */
  site: AttendanceGeofenceSite | null;
  distance_meters: number | null;
}

/**
 * Client side pre-check of a position against the active sites: only a hint before the punch, the API decides
 * (`is_within_geofence` of the recorded event).
 */
export function checkGeofence(
  position: Pick<AttendancePosition, 'latitude' | 'longitude'>,
  sites: readonly AttendanceGeofenceSite[],
): GeofenceCheck {
  let nearest: AttendanceGeofenceSite | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const site of sites) {
    if (!site.is_active) {
      continue;
    }
    const distance = distanceMeters(position, site);
    if (distance < nearestDistance) {
      nearest = site;
      nearestDistance = distance;
    }
  }
  if (nearest === null) {
    return { state: 'no_sites', site: null, distance_meters: null };
  }
  return {
    state: nearestDistance <= nearest.radius_meters ? 'inside' : 'outside',
    site: nearest,
    distance_meters: Math.round(nearestDistance),
  };
}

/** The badge of a recorded punch: inside / outside the fence, or unknown when no position was sent. */
export type GeofenceBadge = 'inside' | 'outside' | 'wifi' | 'unknown';

export function geofenceBadge(
  event: Pick<AttendanceClockEvent, 'is_within_geofence' | 'wifi_ssid_matched'> | null,
): GeofenceBadge {
  if (event === null) {
    return 'unknown';
  }
  if (event.is_within_geofence === true) {
    return 'inside';
  }
  if (event.wifi_ssid_matched === true) {
    return 'wifi';
  }
  return event.is_within_geofence === false ? 'outside' : 'unknown';
}

/** Seconds of the open interval, measured against the server clock so a wrong device clock does not skew the timer. */
export function openIntervalSeconds(
  status: Pick<AttendanceStatus, 'state' | 'current_interval_started_at'>,
  nowMs: number,
  serverOffsetMs: number,
): number {
  if (status.state === 'clocked_out' || status.current_interval_started_at === null) {
    return 0;
  }
  return Math.max(
    0,
    (nowMs + serverOffsetMs - Date.parse(status.current_interval_started_at)) / 1000,
  );
}

/** Worked seconds of the shift: the closed intervals plus the open one while the employee works. */
export function workedSeconds(
  status: Pick<AttendanceStatus, 'state' | 'current_interval_started_at' | 'closed_worked_minutes'>,
  nowMs: number,
  serverOffsetMs: number,
): number {
  const open = status.state === 'working' ? openIntervalSeconds(status, nowMs, serverOffsetMs) : 0;
  return status.closed_worked_minutes * 60 + open;
}

export type TeleworkTone = 'normal' | 'warning' | 'exceeded';

/** The colour of the telework quota: normal, from the warning share of the quota, over the quota. */
export function teleworkTone(
  telework: Pick<
    AttendanceTeleworkQuota,
    'percentage' | 'maximum_percentage' | 'warning_percentage'
  >,
): TeleworkTone {
  if (telework.percentage > telework.maximum_percentage) {
    return 'exceeded';
  }
  return telework.percentage >= telework.warning_percentage ? 'warning' : 'normal';
}

/** Fill of the bar: the scale runs from 0 to the maximum of the quota (25 % for a cross-border commuter). */
export function teleworkFill(
  telework: Pick<AttendanceTeleworkQuota, 'percentage' | 'maximum_percentage'>,
): number {
  if (telework.maximum_percentage <= 0) {
    return telework.percentage > 0 ? 100 : 0;
  }
  return Math.min(100, Math.round((telework.percentage / telework.maximum_percentage) * 100));
}

/** The parameters of an anomaly: `[]` (an empty PHP array) is no parameters, minutes are shown as `h:mm`. */
export function anomalyParams(anomaly: Pick<AttendanceAnomaly, 'params'>): MessageValues {
  const values: MessageValues = {};
  const params = Array.isArray(anomaly.params) ? {} : anomaly.params;
  for (const [key, value] of Object.entries(params)) {
    if (value === null) {
      values[key] = '';
    } else if (typeof value === 'boolean') {
      values[key] = String(value);
    } else if (typeof value === 'number' && key.endsWith('_minutes')) {
      values[key] = formatMinutes(value);
    } else {
      values[key] = value;
    }
  }
  return values;
}

/** Only the scalar values of a refusal context can fill a placeholder (the list of dates cannot). */
export function contextParams(context: Record<string, unknown> | [] | undefined): MessageValues {
  const values: MessageValues = {};
  if (!context || Array.isArray(context)) {
    return values;
  }
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === 'string' || typeof value === 'number') {
      values[key] = value;
    }
  }
  return values;
}

/** The problem details of a refused call, or null for a network or server failure without a body. */
export function problemOf(error: unknown): AttendanceProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as AttendanceProblem) : null;
}

/** The refusal code of a failed call (`ATTENDANCE.ERR.<code>`), or null. */
export function errorCodeOf(error: unknown): string | null {
  const code = problemOf(error)?.code;
  return typeof code === 'string' && code !== '' ? code : null;
}

type Translator = (key: string, params?: MessageValues) => string;

/** The first message of a Laravel validation answer (`errors: { field: [message] }`), written by the API in the user's language. */
export function validationMessageOf(error: unknown): string | null {
  const body = problemOf(error) as { errors?: unknown } | null;
  if (body === null || body.errors === null || typeof body.errors !== 'object') {
    return null;
  }
  for (const messages of Object.values(body.errors as Record<string, unknown>)) {
    if (Array.isArray(messages) && typeof messages[0] === 'string') {
      return messages[0];
    }
  }
  return null;
}

/** The dictionary text of a refusal code with the parameters of its context, or null when the dictionary has none. */
function refusalText(
  code: string | null,
  context: Record<string, unknown> | [] | undefined,
  translate: Translator,
): string | null {
  if (code === null) {
    return null;
  }
  const params = contextParams(context);
  // The regime reaches the text as its label, not as the value of the enum.
  if (typeof params['regime'] === 'string') {
    params['regime'] = translate(enumKey('SECO_REGIME', params['regime']));
  }
  const key = errorKey(code);
  const text = translate(key, params);
  return text === key ? null : text;
}

/**
 * The text to show for a refused call: the dictionary entry of the refusal code, with the parameters of its context;
 * without a known code the validation message of the API, and finally the generic text.
 */
export function errorMessage(error: unknown, translate: Translator): string {
  return (
    refusalText(errorCodeOf(error), problemOf(error)?.context, translate) ??
    validationMessageOf(error) ??
    translate(GENERIC_ERROR_KEY)
  );
}

/** The text of a refusal code (the `blocked` items of a monthly close carry a code and a context). */
export function codeMessage(
  code: string | null,
  context: Record<string, unknown> | [] | undefined,
  translate: Translator,
): string {
  return refusalText(code, context, translate) ?? translate(GENERIC_ERROR_KEY);
}

/** `yyyy-MM-dd` of the first day of a month. */
export function monthStart(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}

/** `yyyy-MM-dd` of the last day of a month. */
export function monthEnd(year: number, month: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

/** The month before or after: January minus one is December of the previous year. */
export function shiftMonth(
  year: number,
  month: number,
  delta: -1 | 1,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The year and month of today in a time zone. */
export function currentMonth(
  timeZone: string,
  now: Date = new Date(),
): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone,
  }).formatToParts(now);
  const value = (type: string): number => Number(parts.find((part) => part.type === type)?.value);
  return { year: value('year'), month: value('month') };
}

/** `yyyy-MM-dd` of today in a time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

/** `June 2026` in the language of the interface. */
export function monthLabel(year: number, month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Short weekday and day, e.g. `Mon 02`. */
export function dayLabel(date: string, locale: string): { weekday: string; day: string } {
  const value = new Date(`${date}T00:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(value),
    day: new Intl.DateTimeFormat(locale, { day: '2-digit', timeZone: 'UTC' }).format(value),
  };
}

/** The local wall clock of a correction: `Y-m-d\TH:i` without offset, as the API expects it. */
export function correctionTimestamp(date: string, time: string): string {
  return `${date}T${time.slice(0, 5)}`;
}

/** The art. 73a waiver needs more than CHF 120,000 a year AND a signed individual waiver. */
export function waiverRequirementsMet(salary: number | null, signed: boolean): boolean {
  return signed && salary !== null && salary > WAIVER_MINIMUM_SALARY_CHF;
}

/** Days between two `yyyy-MM-dd` dates, both included. */
export function inclusiveDays(from: string, to: string): number {
  const span = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.floor(span / 86_400_000) + 1;
}

/** `null` when the range is valid, otherwise the key of the refusal the API would answer. */
export function auditRangeError(from: string, to: string): string | null {
  if (!from || !to) {
    return errorKey('range_invalid');
  }
  const days = inclusiveDays(from, to);
  if (days < 1) {
    return errorKey('range_invalid');
  }
  return days > AUDIT_MAXIMUM_DAYS ? errorKey('range_too_long') : null;
}

/** The overtime a timesheet shows, by jurisdiction: Swiss overtime is split in two, the Italian one is a single figure. */
export function overtimeMinutesOf(
  sheet: {
    jurisdiction: string;
    swiss_ueberstunden_minutes: number;
    swiss_ueberzeit_minutes: number;
    italian_overtime_minutes: number;
  } | null,
): number {
  if (sheet === null) {
    return 0;
  }
  return sheet.jurisdiction === 'IT'
    ? sheet.italian_overtime_minutes
    : sheet.swiss_ueberstunden_minutes + sheet.swiss_ueberzeit_minutes;
}

/** A list or an object keyed by id (PHP serialises a keyed collection as an object) as an array. */
export function asList<T>(value: readonly T[] | Record<string, T> | null | undefined): T[] {
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? [...value] : Object.values(value as Record<string, T>);
}

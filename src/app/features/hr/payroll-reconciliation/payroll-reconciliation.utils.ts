import { HttpErrorResponse } from '@angular/common/http';
import {
  Anomaly,
  AnomalyCode,
  AnomalySeverity,
  ExportFormat,
  ExportJurisdiction,
  PayableHours,
  ProblemInfo,
} from './payroll-reconciliation.models';

/** Minimum length of the override reason (config `hr_reconciliation.override_reason_min_length`, default 10). */
export const OVERRIDE_REASON_MIN_LENGTH = 10;

export const DEFAULT_PER_PAGE = 25;

export const PAGE_SIZES: readonly number[] = [10, 25, 50, 100];

export const EXPORT_FORMATS: readonly ExportFormat[] = ['lul_csv', 'lul_json', 'lul_xml', 'swissdec_elm'];

export const EXPORT_JURISDICTIONS: readonly ExportJurisdiction[] = ['IT', 'CH', 'all'];

/** Translation key of an anomaly code (`HCM_RECON.ANOMALY_<CODE>`). */
export function anomalyKey(code: AnomalyCode | string): string {
  return `HCM_RECON.ANOMALY_${code.toUpperCase()}`;
}

export function severityKey(severity: AnomalySeverity): string {
  return severity === 'blocking' ? 'HCM_RECON.SEVERITY_BLOCKING' : 'HCM_RECON.SEVERITY_WARNING';
}

export function severityColor(severity: AnomalySeverity): 'error' | 'warning' {
  return severity === 'blocking' ? 'error' : 'warning';
}

const EXPORT_FORMAT_KEYS: Readonly<Record<ExportFormat, string>> = {
  lul_csv: 'HCM_RECON.EXPORT_LUL_CSV',
  lul_json: 'HCM_RECON.EXPORT_LUL_JSON',
  lul_xml: 'HCM_RECON.EXPORT_LUL_XML',
  swissdec_elm: 'HCM_RECON.EXPORT_SWISSDEC_ELM',
};

export function exportFormatKey(format: ExportFormat): string {
  return EXPORT_FORMAT_KEYS[format];
}

export function jurisdictionKey(jurisdiction: ExportJurisdiction): string | null {
  return jurisdiction === 'all' ? 'HCM_RECON.EXPORT_ALL' : null;
}

/** The jurisdiction the API defaults to for a format: IT for the LUL files, CH for Swissdec. */
export function defaultJurisdiction(format: ExportFormat): ExportJurisdiction {
  return format === 'swissdec_elm' ? 'CH' : 'IT';
}

const EXTENSIONS: Readonly<Record<ExportFormat, string>> = {
  lul_csv: 'csv',
  lul_json: 'json',
  lul_xml: 'xml',
  swissdec_elm: 'xml',
};

/** The file name the API proposes, used only when the response carries no `Content-Disposition`. */
export function defaultExportFilename(format: ExportFormat, year: number, month: number): string {
  const prefix = format === 'swissdec_elm' ? 'swissdec_elm_attendance' : 'lul_attendance';

  return `${prefix}_${year}-${String(month).padStart(2, '0')}.${EXTENSIONS[format]}`;
}

/** The `filename` of a `Content-Disposition: attachment; filename="..."` header, or `null`. */
export function filenameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }

  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);

  return match ? decodeURIComponent(match[1].trim()) : null;
}

/** The calendar month before `now`: the month a payroll is usually closed for. */
export function previousMonth(now: Date = new Date()): { year: number; month: number } {
  const month = now.getMonth();

  return month === 0 ? { year: now.getFullYear() - 1, month: 12 } : { year: now.getFullYear(), month };
}

/** Year and month of a date the month picker returned. */
export function periodOf(date: Date): { year: number; month: number } {
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

/** First day of a payroll month, for the month picker. */
export function periodDate(year: number, month: number): Date {
  return new Date(year, month - 1, 1);
}

/** Why the lock form cannot be submitted, or `null` when it can. Blocking anomalies need an acknowledgement and a reason. */
export type LockIssue = 'acknowledge' | 'reason' | null;

export function lockIssue(
  hasBlocking: boolean,
  acknowledged: boolean,
  reason: string,
  minLength: number = OVERRIDE_REASON_MIN_LENGTH,
): LockIssue {
  if (!hasBlocking) {
    return null;
  }

  if (!acknowledged) {
    return 'acknowledge';
  }

  return reason.trim().length >= minLength ? null : 'reason';
}

/** Reduces a failed HTTP call to its status and the human message of the problem details or the first validation error. */
export function problemInfo(err: unknown): ProblemInfo {
  if (!(err instanceof HttpErrorResponse)) {
    return { status: 0, detail: null };
  }

  const body = err.error as {
    detail?: string;
    message?: string;
    errors?: Record<string, string[]>;
  } | null;
  const firstError = body?.errors ? Object.values(body.errors)[0]?.[0] : undefined;

  return { status: err.status, detail: body?.detail ?? firstError ?? body?.message ?? null };
}

/** Payable-hours columns of the per-employee breakdown, in display order, with the translation key of the header. */
export const HOURS_COLUMNS: readonly { key: keyof PayableHours; titleKey: string }[] = [
  { key: 'worked_hours', titleKey: 'HCM_WIZ.HOURS_WORKED' },
  { key: 'ordinary_hours', titleKey: 'HCM_RECON.HOURS_ORDINARY' },
  { key: 'overtime_hours', titleKey: 'HCM_RECON.HOURS_OVERTIME' },
  { key: 'night_hours', titleKey: 'HCM_RECON.HOURS_NIGHT' },
  { key: 'sunday_holiday_hours', titleKey: 'HCM_RECON.HOURS_SUNDAY_HOLIDAY' },
  { key: 'paid_leave_hours', titleKey: 'HCM_RECON.HOURS_PAID_LEAVE' },
  { key: 'unpaid_leave_hours', titleKey: 'HCM_RECON.HOURS_UNPAID_LEAVE' },
  { key: 'sick_hours', titleKey: 'HCM_RECON.HOURS_SICK' },
  { key: 'accident_hours', titleKey: 'HCM_RECON.HOURS_ACCIDENT' },
  { key: 'credited_hours', titleKey: 'HCM_WIZ.HOURS_CREDITED' },
  { key: 'payable_hours', titleKey: 'HCM_RECON.HOURS_PAYABLE' },
  { key: 'target_hours', titleKey: 'HCM_RECON.HOURS_TARGET' },
  { key: 'fte_target_hours', titleKey: 'HCM_RECON.HOURS_FTE_TARGET' },
  { key: 'balance_hours', titleKey: 'HCM_RECON.HOURS_BALANCE' },
];

/** The decimal-hours figure of a column (`'0.00'` when the API left it out). */
export function hoursOf(hours: PayableHours, key: keyof PayableHours): string {
  const value = hours[key];

  return typeof value === 'string' ? value : '0.00';
}

/** Detail keys the anomaly table shows, each with a translated label `HCM_WIZ.DETAIL_<KEY>`; ids and codes stay out. */
export const DETAIL_KEYS: readonly string[] = [
  'at',
  'planned_minutes',
  'leave_type',
  'start_date',
  'end_date',
  'days_waiting',
  'overlap_from',
  'overlap_to',
  'dates',
  'rest_minutes',
  'threshold_minutes',
  'rule',
  'week_start',
  'worked_minutes',
  'legal_maximum_minutes',
  'average_weekly_minutes',
  'limit_minutes',
  'year_minutes',
  'cap_minutes',
  'surplus_minutes',
  'rule_code',
  'minutes',
];

export interface DetailEntry {
  labelKey: string;
  value: string;
}

/** The details of an anomaly the user can read: known keys only, arrays joined, empty values dropped. */
export function detailEntries(anomaly: Pick<Anomaly, 'details'>): DetailEntry[] {
  const entries: DetailEntry[] = [];

  for (const key of DETAIL_KEYS) {
    const raw = anomaly.details?.[key];
    const value = Array.isArray(raw) ? raw.join(', ') : raw === null || raw === undefined ? '' : String(raw);

    if (value !== '') {
      entries.push({ labelKey: `HCM_WIZ.DETAIL_${key.toUpperCase()}`, value });
    }
  }

  return entries;
}

import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { EmployeeResource, WorkLocation } from '@core';
import { daysUntil } from '../../hse/hse.utils';
import { Employee360Tab, EMPLOYEE_360_TABS, StatusAction, TimeBankEntryType } from './employee-360.models';

export { daysUntil };

/** How close a date is: the thresholds follow the 60/30/7 day alerts of `hr:check-contract-deadlines`. */
export type ExpiryLevel = 'expired' | 'critical' | 'warning' | 'notice' | 'ok' | 'none';

export interface ExpiryInfo {
  level: ExpiryLevel;
  /** Whole days from today, negative once the date passed; null without a date. */
  days: number | null;
}

export const EXPIRY_COLORS: Readonly<Record<ExpiryLevel, string>> = {
  expired: 'red',
  critical: 'red',
  warning: 'orange',
  notice: 'gold',
  ok: 'green',
  none: 'default',
};

export function expiryInfo(date: string | null | undefined, today: Date = new Date()): ExpiryInfo {
  const days = daysUntil(date ?? null, today);

  if (days === null) {
    return { level: 'none', days: null };
  }
  if (days < 0) {
    return { level: 'expired', days };
  }
  if (days <= 7) {
    return { level: 'critical', days };
  }
  if (days <= 30) {
    return { level: 'warning', days };
  }

  return { level: days <= 60 ? 'notice' : 'ok', days };
}

/** Translation key and parameters of the text of an expiry tag. */
export function expiryLabel(info: ExpiryInfo): { key: string; params: Record<string, number> } {
  if (info.days === null) {
    return { key: 'HCM360.NO_EXPIRY', params: {} };
  }
  if (info.days < 0) {
    return { key: 'HCM360.EXPIRED_DAYS_AGO', params: { days: Math.abs(info.days) } };
  }
  if (info.days === 0) {
    return { key: 'HCM360.EXPIRES_TODAY', params: {} };
  }

  return { key: 'HCM360.DAYS_LEFT', params: { days: info.days } };
}

/** Hides all but the last `visible` characters of an identifier (AVS number, tax code, IBAN). */
export function maskIdentifier(value: string | null | undefined, visible = 4): string {
  const text = (value ?? '').trim();

  if (text === '') {
    return '';
  }
  if (text.length <= visible) {
    return '•'.repeat(text.length);
  }

  return '•'.repeat(text.length - visible) + text.slice(-visible);
}

const STATUS_KEYS: Readonly<Record<string, string>> = {
  suspended: 'HCM_MD.STATUS_SUSPENDED',
  parental_leave: 'HCM_MD.STATUS_PARENTAL_LEAVE',
};

/** Translation key of the two statuses the generic HR status tag does not know; null for every other status. */
export function periodStatusKey(status: string | null | undefined): string | null {
  return STATUS_KEYS[status ?? ''] ?? null;
}

export function workLocationKey(location: WorkLocation | string | null | undefined): string {
  return location ? `HCM_MD.WORK_LOCATION_${location.toUpperCase()}` : 'HCM_MD.WORK_LOCATION_UNSPECIFIED';
}

export function permitTypeKey(type: string): string {
  return `HCM_MD.PERMIT_${type.toUpperCase()}`;
}

export function safetyRoleKey(role: string): string {
  return `HCM_MD.ROLE_${role.toUpperCase()}`;
}

const TIME_BANK_KEYS: Readonly<Record<TimeBankEntryType, string>> = {
  opening: 'HCM_MD.TIME_BANK_OPENING',
  overtime_credit: 'HCM_MD.TIME_BANK_OVERTIME_CREDIT',
  time_off_debit: 'HCM_MD.TIME_BANK_TIME_OFF',
  adjustment: 'HCM_MD.TIME_BANK_ADJUSTMENT',
  expiry: 'HCM_MD.TIME_BANK_EXPIRY',
};

export function timeBankEntryKey(type: TimeBankEntryType): string {
  return TIME_BANK_KEYS[type];
}

/** Translation key of a soft IBAN warning code; an unknown code gets the generic text. */
export function ibanWarningKey(code: string): string {
  return code === 'iban_checksum_invalid' ? 'HCM360.IBAN_WARNING_CHECKSUM' : 'HCM360.IBAN_WARNING_GENERIC';
}

/** Splits signed minutes into the parts the `HCM360.DURATION_HM` text expects. */
export function minutesParts(minutes: number): { sign: string; hours: number; minutes: number } {
  const total = Math.abs(Math.trunc(minutes));

  return { sign: minutes < 0 ? '-' : minutes > 0 ? '+' : '', hours: Math.floor(total / 60), minutes: total % 60 };
}

/** Documents that keep a version history on the server. */
export const VERSIONED_DOCUMENT_TYPES: readonly string[] = ['contract', 'amendment', 'payslip'];

export function isVersionedDocument(type: string): boolean {
  return VERSIONED_DOCUMENT_TYPES.includes(type);
}

export function parseTab(value: string | null | undefined): Employee360Tab {
  return (EMPLOYEE_360_TABS as readonly string[]).includes(value ?? '') ? (value as Employee360Tab) : 'profile';
}

export interface TimelineEntry {
  kind: 'hire' | 'probation_end' | 'period' | 'termination';
  labelKey: string;
  date: string;
  endsOn: string | null;
  reason: string | null;
  color: string;
}

/**
 * The status history the employee resource lets us rebuild: hire, end of probation, the current suspension or parental
 * leave period and the termination. There is no endpoint that lists the lifecycle events, so past periods are not here.
 */
export function buildStatusTimeline(employee: EmployeeResource): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  if (employee.hire_date) {
    entries.push({ kind: 'hire', labelKey: 'HCM360.TL_HIRED', date: employee.hire_date, endsOn: null, reason: null, color: 'green' });
  }
  if (employee.probation_end_date) {
    entries.push({
      kind: 'probation_end',
      labelKey: 'HCM360.TL_PROBATION_END',
      date: employee.probation_end_date,
      endsOn: null,
      reason: null,
      color: 'blue',
    });
  }

  const periodKey = periodStatusKey(employee.employment_status);
  const period = employee.status_period;

  if (periodKey !== null && period?.started_on) {
    entries.push({
      kind: 'period',
      labelKey: periodKey,
      date: period.started_on,
      endsOn: period.ends_on,
      reason: period.reason,
      color: employee.employment_status === 'suspended' ? 'red' : 'purple',
    });
  }
  if (employee.termination_date) {
    entries.push({
      kind: 'termination',
      labelKey: 'HCM360.TL_TERMINATED',
      date: employee.termination_date,
      endsOn: null,
      reason: null,
      color: 'gray',
    });
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

/** Which lifecycle actions the employee can take now (the server stays the authority on the transitions). */
export function availableStatusActions(status: string, openable: readonly string[]): StatusAction[] {
  if (status === 'suspended') {
    return ['reinstate'];
  }
  if (status === 'parental_leave') {
    return ['parental_end'];
  }

  return openable.includes(status) ? ['suspend', 'parental_start'] : [];
}

const PHONE_PATTERN = /^[+0-9 ()./-]{5,30}$/;
const IBAN_PATTERN = /^[A-Za-z]{2}[0-9]{2}[0-9A-Za-z ]{8,30}$/;
const QR_IBAN_PATTERN = /^(CH|LI)[0-9]{2}[0-9A-Za-z ]{17}$/i;

function patternValidator(pattern: RegExp, error: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();

    return value === '' || pattern.test(value) ? null : { [error]: true };
  };
}

export const phoneValidator = (): ValidatorFn => patternValidator(PHONE_PATTERN, 'phone');

/**
 * Rules of the residence permit form, as the API applies them: every type but the EU long-term one needs both dates, the
 * expiry cannot precede the issue, and a requested renewal needs its date.
 */
export const permitGroupValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const value = group.value as {
    permit_type?: string;
    issued_on?: string;
    expires_on?: string;
    renewal_requested?: boolean;
    renewal_requested_on?: string;
  };
  const errors: Record<string, boolean> = {};

  if (value.permit_type !== 'eu_long_term') {
    if (!value.issued_on) {
      errors['issuedRequired'] = true;
    }
    if (!value.expires_on) {
      errors['expiresRequired'] = true;
    }
  }
  if (value.issued_on && value.expires_on && value.expires_on < value.issued_on) {
    errors['datesInverted'] = true;
  }
  if (value.renewal_requested && !value.renewal_requested_on) {
    errors['renewalDateRequired'] = true;
  }

  return Object.keys(errors).length > 0 ? errors : null;
};

/** Shape only: the checksum of an IBAN is a soft check of the server, never a reason to refuse it here. */
export const ibanShapeValidator = (): ValidatorFn => patternValidator(IBAN_PATTERN, 'iban');

/** A QR-IBAN is a Swiss or Liechtenstein IBAN of 21 characters; the server checks the checksum and the IID range. */
export const qrIbanShapeValidator = (): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').replace(/\s+/g, '');

    return value === '' || QR_IBAN_PATTERN.test(value) ? null : { qrIban: true };
  };

/** Strips the blanks of an IBAN before it is sent. */
export function compactIban(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

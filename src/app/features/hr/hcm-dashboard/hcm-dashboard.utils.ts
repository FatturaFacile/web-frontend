import { certificateKey } from '../../hse/hse.utils';
import {
  ClosingStatus,
  ExpiringSafetyItem,
  ExpiringSection,
  WorkPermitStatus,
} from './hcm-dashboard.models';

/** The windows (days) the user can pick; the API accepts 1 to 365. */
export const WINDOW_OPTIONS: readonly number[] = [30, 60, 90, 180, 365];

export const DEFAULT_WINDOW_DAYS = 60;

export type UrgencyColor = 'red' | 'volcano' | 'orange' | 'green';

/**
 * Colour of the days-remaining tag: overdue is red, up to a week volcano, up to a month orange, later green.
 * A missing figure (a permit with no validity date) is red as well: it needs somebody to look at it.
 */
export function urgencyColor(days: number | null): UrgencyColor {
  if (days === null || days < 0) {
    return 'red';
  }

  if (days <= 7) {
    return 'volcano';
  }

  return days <= 30 ? 'orange' : 'green';
}

/** Colour of the "waiting for N days" tag of a pending leave request: two weeks or more is red, a week orange. */
export function waitingColor(daysWaiting: number): 'red' | 'orange' | 'blue' {
  return daysWaiting >= 14 ? 'red' : daysWaiting >= 7 ? 'orange' : 'blue';
}

/** `true` when the item is already overdue. */
export function isOverdue(days: number | null): boolean {
  return days !== null && days < 0;
}

/** Positive number of days an overdue item is late (0 for items that are not overdue). */
export function overdueDays(days: number | null): number {
  return days !== null && days < 0 ? Math.abs(days) : 0;
}

const EMPLOYMENT_TYPE_KEYS: Readonly<Record<string, string>> = {
  full_time: 'HCM_DASH.EMPLOYMENT_FULL_TIME',
  part_time: 'HCM_DASH.EMPLOYMENT_PART_TIME',
  contractor: 'HCM_DASH.EMPLOYMENT_CONTRACTOR',
  apprentice: 'HCM_DASH.EMPLOYMENT_APPRENTICE',
  seasonal: 'HCM_DASH.EMPLOYMENT_SEASONAL',
};

/** Translation key of an employment type; an unknown value falls to the "other" key, never to the raw code. */
export function employmentTypeKey(type: string): string {
  return EMPLOYMENT_TYPE_KEYS[type] ?? 'HCM_DASH.EMPLOYMENT_OTHER';
}

const CONTRACT_TYPE_KEYS: Readonly<Record<string, string>> = {
  permanent: 'HCM_DASH.CONTRACT_PERMANENT',
  fixed_term: 'HCM_DASH.CONTRACT_FIXED_TERM',
  apprenticeship: 'HCM_DASH.CONTRACT_APPRENTICESHIP',
  contractor: 'HCM_DASH.CONTRACT_CONTRACTOR',
  internship: 'HCM_DASH.CONTRACT_INTERNSHIP',
};

export function contractTypeKey(type: string): string {
  return CONTRACT_TYPE_KEYS[type] ?? 'HCM_DASH.CONTRACT_OTHER';
}

const PERMIT_STATUS_KEYS: Readonly<Record<WorkPermitStatus, string>> = {
  expired: 'HCM_DASH.PERMIT_EXPIRED',
  expiring: 'HCM_DASH.PERMIT_EXPIRING',
  validity_missing: 'HCM_DASH.PERMIT_VALIDITY_MISSING',
};

export function permitStatusKey(status: WorkPermitStatus): string {
  return PERMIT_STATUS_KEYS[status];
}

const CLOSING_STATUS_KEYS: Readonly<Record<ClosingStatus, string>> = {
  open: 'HCM_RECON.STATUS_OPEN',
  closed: 'HCM_RECON.STATUS_CLOSED',
  reopened: 'HCM_RECON.STATUS_REOPENED',
};

export function closingStatusKey(status: ClosingStatus): string {
  return CLOSING_STATUS_KEYS[status];
}

/** NG-ZORRO tag colour of a payroll month status. */
export function closingStatusColor(status: ClosingStatus): 'success' | 'processing' | 'warning' {
  return status === 'closed' ? 'success' : status === 'reopened' ? 'warning' : 'processing';
}

/**
 * What a safety item is called: the certificate type (translated by the HSE keys), "Medical visit" and "Appointment"
 * have a key of their own, and a PPE item carries its product id, which is data, not text.
 */
export function safetyLabel(item: ExpiringSafetyItem): { key: string | null; text: string } {
  switch (item.subject_type) {
    case 'medical_visit':
      return { key: 'HCM_DASH.SUBJECT_MEDICAL_VISIT', text: '' };
    case 'appointment':
      return { key: 'HCM_DASH.SUBJECT_APPOINTMENT', text: '' };
    case 'certificate': {
      const key = certificateKey(item.label);

      return key === item.label ? { key: 'HCM_DASH.SUBJECT_CERTIFICATE', text: '' } : { key, text: '' };
    }
    default:
      return { key: null, text: item.label };
  }
}

/** Where a section sends the user to act on its items. */
export const SECTION_LINKS: Readonly<Record<ExpiringSection, string>> = {
  contracts: '/hr/employees',
  probations: '/hr/employees',
  work_permits: '/hr/employees',
  safety_certificates: '/hse/compliance-matrix',
  ppe_replacements: '/hse/compliance-matrix',
  medical_visits: '/hse/compliance-matrix',
};

/** Route of the screen a pending leave request is decided on. */
export function leaveQueueRoute(source: 'leave_management' | 'human_resources'): string {
  return source === 'leave_management' ? '/leave-management/requests' : '/hr/leave';
}

/** `YYYY-MM` of a payroll month, locale neutral. */
export function monthLabel(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

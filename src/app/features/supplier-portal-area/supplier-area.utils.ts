import { AreaRecord } from '@core';

/** Tag colour and translation key of a status, for every status the portal shows. */
export interface StatusStyle {
  color: string;
  label: string;
}

const UNKNOWN: StatusStyle = { color: 'default', label: 'SUPPLIER_AREA.STATUS_UNKNOWN' };

export const COMPLIANCE_STATES: Record<string, StatusStyle> = {
  missing: { color: 'red', label: 'SUPPLIER_AREA.COMPLIANCE_MISSING' },
  pending_verification: { color: 'blue', label: 'SUPPLIER_AREA.COMPLIANCE_PENDING_VERIFICATION' },
  valid: { color: 'green', label: 'SUPPLIER_AREA.COMPLIANCE_VALID' },
  expiring: { color: 'orange', label: 'SUPPLIER_AREA.COMPLIANCE_EXPIRING' },
  expired: { color: 'red', label: 'SUPPLIER_AREA.COMPLIANCE_EXPIRED' },
  rejected: { color: 'volcano', label: 'SUPPLIER_AREA.COMPLIANCE_REJECTED' },
};

export const CONFIRMATION_STATES: Record<string, StatusStyle> = {
  awaiting_confirmation: { color: 'gold', label: 'SUPPLIER_AREA.CONFIRMATION_AWAITING' },
  amendment_pending: { color: 'blue', label: 'SUPPLIER_AREA.CONFIRMATION_AMENDMENT_PENDING' },
  confirmed: { color: 'green', label: 'SUPPLIER_AREA.CONFIRMATION_CONFIRMED' },
  amendment_rejected: { color: 'volcano', label: 'SUPPLIER_AREA.CONFIRMATION_AMENDMENT_REJECTED' },
  cancelled: { color: 'default', label: 'SUPPLIER_AREA.CONFIRMATION_CANCELLED' },
};

export const AMENDMENT_STATUSES: Record<string, StatusStyle> = {
  pending: { color: 'blue', label: 'SUPPLIER_AREA.AMENDMENT_PENDING' },
  approved: { color: 'green', label: 'SUPPLIER_AREA.AMENDMENT_APPROVED' },
  rejected: { color: 'volcano', label: 'SUPPLIER_AREA.AMENDMENT_REJECTED' },
  withdrawn: { color: 'default', label: 'SUPPLIER_AREA.AMENDMENT_WITHDRAWN' },
};

export const AMENDMENT_REASONS: Record<string, string> = {
  delivery_date: 'SUPPLIER_AREA.REASON_DELIVERY_DATE',
  quantity: 'SUPPLIER_AREA.REASON_QUANTITY',
  price: 'SUPPLIER_AREA.REASON_PRICE',
  availability: 'SUPPLIER_AREA.REASON_AVAILABILITY',
  other: 'SUPPLIER_AREA.REASON_OTHER',
};

export const ASN_STATUSES: Record<string, StatusStyle> = {
  draft: { color: 'default', label: 'SUPPLIER_AREA.ASN_DRAFT' },
  submitted: { color: 'blue', label: 'SUPPLIER_AREA.ASN_SUBMITTED' },
  received: { color: 'green', label: 'SUPPLIER_AREA.ASN_RECEIVED' },
  cancelled: { color: 'red', label: 'SUPPLIER_AREA.ASN_CANCELLED' },
};

export const PROCESSING_STATUSES: Record<string, StatusStyle> = {
  received: { color: 'default', label: 'SUPPLIER_AREA.PROCESSING_RECEIVED' },
  in_approval: { color: 'blue', label: 'SUPPLIER_AREA.PROCESSING_IN_APPROVAL' },
  approved: { color: 'green', label: 'SUPPLIER_AREA.PROCESSING_APPROVED' },
  on_hold: { color: 'orange', label: 'SUPPLIER_AREA.PROCESSING_ON_HOLD' },
  rejected: { color: 'red', label: 'SUPPLIER_AREA.PROCESSING_REJECTED' },
};

export const PAYMENT_STATUSES: Record<string, StatusStyle> = {
  unpaid: { color: 'gold', label: 'SUPPLIER_AREA.PAYMENT_UNPAID' },
  partially_paid: { color: 'cyan', label: 'SUPPLIER_AREA.PAYMENT_PARTIALLY_PAID' },
  paid: { color: 'green', label: 'SUPPLIER_AREA.PAYMENT_PAID' },
};

export const TIMELINE_STEPS: Record<string, string> = {
  received: 'SUPPLIER_AREA.STEP_RECEIVED',
  under_approval: 'SUPPLIER_AREA.STEP_UNDER_APPROVAL',
  approved_for_payment: 'SUPPLIER_AREA.STEP_APPROVED_FOR_PAYMENT',
  rejected: 'SUPPLIER_AREA.STEP_REJECTED',
  on_hold: 'SUPPLIER_AREA.STEP_ON_HOLD',
  paid: 'SUPPLIER_AREA.STEP_PAID',
};

export const CHANGE_STATUSES: Record<string, StatusStyle> = {
  pending: { color: 'blue', label: 'SUPPLIER_AREA.CHANGE_PENDING' },
  approved: { color: 'green', label: 'SUPPLIER_AREA.CHANGE_APPROVED' },
  rejected: { color: 'volcano', label: 'SUPPLIER_AREA.CHANGE_REJECTED' },
  applied: { color: 'green', label: 'SUPPLIER_AREA.CHANGE_APPLIED' },
  cancelled: { color: 'default', label: 'SUPPLIER_AREA.CHANGE_CANCELLED' },
};

export const PROFILE_FIELDS: Record<string, string> = {
  company_name: 'SUPPLIER_AREA.FIELD_COMPANY_NAME',
  email: 'SUPPLIER_AREA.FIELD_EMAIL',
  phone: 'SUPPLIER_AREA.FIELD_PHONE',
  pec: 'SUPPLIER_AREA.FIELD_PEC',
  sdi_code: 'SUPPLIER_AREA.FIELD_SDI_CODE',
};

export function statusStyle(map: Record<string, StatusStyle>, status: unknown): StatusStyle {
  return map[String(status)] ?? UNKNOWN;
}

/** The text of a loosely typed record field. */
export function text(record: AreaRecord, key: string): string {
  const value = record[key];
  return value === null || value === undefined ? '' : String(value);
}

/** The file chosen on a file input, or null. */
export function pickedFile(event: Event): File | null {
  const input = event.target as HTMLInputElement | null;
  return input?.files?.item(0) ?? null;
}

/** Hands a downloaded file to the browser. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** A number typed in a form, or null when the field is empty. */
export function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** An empty form text as null. */
export function textOrNull(value: unknown): string | null {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** The message the API sent with an error (a Problem Details `detail`, or the envelope `message`), if any. */
export function apiErrorMessage(error: unknown): string | null {
  const body = (error as { error?: { detail?: unknown; message?: unknown } } | null)?.error;
  const detail = body?.detail ?? body?.message;
  return typeof detail === 'string' && detail !== '' ? detail : null;
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  ApPpe,
  ApProblem,
  ApSizeStock,
  ApSizeTableRow,
  ApVisitorSize,
  AP_VISITOR_SIZES,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): the dressing desk, the PPE register and the school bookings. */
export const ADVENTURE_PARKS_MODULE = 'adventure_parks';

/** Module of the setup, the PPE registry changes and the changes to a school booking. */
export const ADVENTURE_PARKS_MANAGE_MODULE = 'adventure_parks_manage';

/** Module key of the `invoice` ability: generating the FatturaPA of a school trip. */
export const ADVENTURE_PARKS_INVOICE_MODULE = 'adventure_parks_invoice';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface ApOutcome {
  ok: boolean;
  /** Translation key of the refusal (`adventureParks.error.<code>`), null on success. */
  errorKey: string | null;
  /** The domain code of the problem (`ppe_blocked`, `waiver_missing`, ...), null on success. */
  code: string | null;
  /** The text the API sent, for the cases the translation does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  /** Details of a domain block (serial, category and reason of a blocked PPE, the requested size of a sold out slot). */
  context: Record<string, unknown>;
}

export const AP_OK: ApOutcome = {
  ok: true,
  errorKey: null,
  code: null,
  detail: null,
  errors: {},
  context: {},
};

export function errorKey(code: string | null | undefined): string {
  return `adventureParks.error.${code ? code : 'generic'}`;
}

/** The problem details of a failed call, null when the body is not an object. */
export function problemOf(error: unknown): ApProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as ApProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export function failureOf(error: unknown): ApOutcome {
  const problem = problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  const code = problem?.code ?? (Object.keys(errors).length > 0 ? 'validation' : null);
  return {
    ok: false,
    errorKey: errorKey(code),
    code,
    detail: first ?? problem?.detail ?? problem?.message ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

// --- Dates ---

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function todayParam(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

// --- Capacity ---

export type ApCapacityLevel = 'ok' | 'low' | 'critical' | 'soldout' | 'none';

/** Colour class of a stock cell: sold out, under 10 %, under 30 % of the total left, otherwise fine. */
export function capacityLevel(stock: ApSizeStock | undefined): ApCapacityLevel {
  if (stock === undefined || stock.total <= 0) {
    return 'none';
  }
  if (stock.remaining <= 0) {
    return 'soldout';
  }
  const ratio = stock.remaining / stock.total;
  if (ratio < 0.1) {
    return 'critical';
  }
  if (ratio < 0.3) {
    return 'low';
  }
  return 'ok';
}

/** Display colour of a wristband name (a wristband is a physical colour, not a theme colour). */
export const WRISTBAND_HEX: Readonly<Record<string, string>> = {
  RED: '#e03131',
  BLUE: '#1971c2',
  GREEN: '#2f9e44',
  YELLOW: '#f2c200',
  ORANGE: '#f76707',
  PURPLE: '#7048e8',
  PINK: '#e64980',
  WHITE: '#f1f3f5',
};

export function wristbandHex(color: string | null | undefined): string {
  return WRISTBAND_HEX[(color ?? '').toUpperCase()] ?? '#868e96';
}

export function visitorSizes(): readonly ApVisitorSize[] {
  return AP_VISITOR_SIZES;
}

// --- Size recommendation ---

/** Size of a visitor from the size table of the waiver (height and weight both inside the range; the smallest fitting size). */
export function recommendSize(
  table: readonly ApSizeTableRow[],
  heightCm: number | null,
  weightKg: number | null,
): ApVisitorSize | null {
  if (heightCm === null || weightKg === null || heightCm <= 0 || weightKg <= 0) {
    return null;
  }
  const inRange = (value: number, min: number | null, max: number | null): boolean =>
    (min === null || value >= min) && (max === null || value <= max);
  const match = table.find(
    (row) =>
      inRange(heightCm, row.min_height_cm, row.max_height_cm) &&
      inRange(weightKg, row.min_weight_kg, row.max_weight_kg),
  );
  return match?.size ?? null;
}

// --- PPE ---

/** Colour of the lifespan progress bar from the percentage of the lifespan already used. */
export function lifespanColor(
  percent: number | null | undefined,
): 'success' | 'warning' | 'exception' {
  const used = percent ?? 0;
  if (used >= 100) {
    return 'exception';
  }
  return used >= 80 ? 'warning' : 'success';
}

export function ppeTagColor(ppe: Pick<ApPpe, 'status'>): string {
  switch (ppe.status) {
    case 'AVAILABLE':
      return 'green';
    case 'IN_USE':
      return 'blue';
    case 'MAINTENANCE_REQUIRED':
      return 'orange';
    case 'EXPIRED_BLOCKED':
      return 'red';
    default:
      return 'default';
  }
}

export function ticketTagColor(status: string): string {
  switch (status) {
    case 'WAIVER_SIGNED':
      return 'cyan';
    case 'EQUIPPED':
      return 'blue';
    case 'ON_COURSE':
      return 'green';
    case 'RETURNED':
      return 'default';
    case 'NO_SHOW':
      return 'red';
    default:
      return 'gold';
  }
}

export function schoolTagColor(status: string): string {
  switch (status) {
    case 'CONFIRMED':
      return 'blue';
    case 'COMPLETED':
      return 'green';
    case 'INVOICED':
      return 'purple';
    default:
      return 'default';
  }
}

export function alertTagColor(type: string): string {
  return type.endsWith('EXPIRED') || type.endsWith('OVERDUE') || type === 'DAILY_CHECK_MISSING'
    ? 'red'
    : 'orange';
}

/** Whether the participants still miss a harness: the open assignments of the ticket. */
export function openAssignments(
  participants: readonly { assignments: readonly { returned_at: string | null }[] }[],
): number {
  return participants.reduce(
    (total, participant) =>
      total +
      participant.assignments.filter((assignment) => assignment.returned_at === null).length,
    0,
  );
}

/** A number from a decimal string or a number; 0 when it is not one. */
export function numberOrZero(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

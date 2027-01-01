import { HttpErrorResponse } from '@angular/common/http';
import {
  RtiAdjustPayload,
  RtiBillingStatus,
  RtiCycleStatus,
  RtiMovementItem,
  RtiPickupStatus,
  RtiStatementLine,
  RtiUnitStatus,
} from '@core';

// --- Problem details ---

/** RFC 7807 refusal of the API; `context` carries the structured compliance block (unit, status, reason, residue). */
export interface RtiProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
  context: Record<string, unknown>;
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, unknown>;
}

/** Reads the RFC 7807 body of a failed request: the screens show the localised refusal of the API. */
export function problemOf(error: unknown): RtiProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    // The API prefixes the codes of the module ("rti.BLOCKED_IN_SANITATION"); the screens read them without it.
    code: body?.code?.replace(/^rti\./, '') ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
    context: body?.context ?? {},
  };
}

/** True when the refusal is a dispatch compliance block (sanitation, inspection, quarantine, residue). */
export function isComplianceBlock(problem: RtiProblem | null): boolean {
  return problem?.code?.startsWith('BLOCKED_') ?? false;
}

/** Refusal codes that name the status of the unit that blocks the dispatch. */
const BLOCKED_STATUSES: Readonly<Record<string, RtiUnitStatus>> = {
  BLOCKED_IN_SANITATION: 'in_sanitation',
  BLOCKED_INSPECTION_EXPIRED: 'inspection_expired',
  BLOCKED_MAINTENANCE: 'maintenance',
  BLOCKED_QUARANTINED_INCOMPATIBLE: 'quarantined_incompatible',
  BLOCKED_RETURNED_PENDING_SANITATION: 'returned_pending_sanitation',
};

/** Key of the status label shown beside a compliance refusal, from the context of the refusal or from its code. */
export function blockedStatusOf(problem: RtiProblem | null): RtiUnitStatus | null {
  const status = problem?.context['status'];
  if (typeof status === 'string') {
    return status as RtiUnitStatus;
  }
  return BLOCKED_STATUSES[problem?.code ?? ''] ?? null;
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function firstOfPreviousMonth(today: Date): Date {
  return new Date(today.getFullYear(), today.getMonth() - 1, 1);
}

export function lastOfPreviousMonth(today: Date): Date {
  return new Date(today.getFullYear(), today.getMonth(), 0);
}

// --- Filters ---

/** Drops the empty values of a filter object so the query string only carries real filters. */
export function activeFilters<T extends object>(filters: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  ) as Partial<T>;
}

// --- Colours of the status tags ---

export type RtiTagColor = 'default' | 'success' | 'processing' | 'warning' | 'error' | 'blue';

export function unitStatusColor(status: RtiUnitStatus): RtiTagColor {
  switch (status) {
    case 'available_clean':
      return 'success';
    case 'in_use_in_house':
      return 'blue';
    case 'at_customer':
    case 'at_supplier':
      return 'processing';
    case 'returned_pending_sanitation':
    case 'in_sanitation':
    case 'maintenance':
      return 'warning';
    case 'quarantined_incompatible':
    case 'inspection_expired':
    case 'lost_billed':
      return 'error';
    default:
      return 'default';
  }
}

export function billingStatusColor(status: RtiBillingStatus): RtiTagColor {
  switch (status) {
    case 'draft':
      return 'default';
    case 'approved':
      return 'processing';
    case 'invoiced':
      return 'success';
    default:
      return 'error';
  }
}

export function pickupStatusColor(status: RtiPickupStatus): RtiTagColor {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'scheduled_on_route':
      return 'processing';
    case 'completed':
      return 'success';
    default:
      return 'default';
  }
}

export function cycleStatusColor(status: RtiCycleStatus): RtiTagColor {
  switch (status) {
    case 'passed':
      return 'success';
    case 'failed_quarantined':
      return 'error';
    case 'in_progress':
      return 'processing';
    default:
      return 'default';
  }
}

// --- Custody lines ---

/** Splits what the operator scanned or pasted (one code per line, comma or semicolon) into unique codes. */
export function parseCodes(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\n,;]+/)
        .map((code) => code.trim())
        .filter((code) => code !== ''),
    ),
  ];
}

/** Comma separated allergens ("milk, soy") to the upper case list the API stores. */
export function parseAllergens(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,;]+/)
        .map((value) => value.trim().toUpperCase())
        .filter((value) => value !== ''),
    ),
  ];
}

export interface PoolLineInput {
  container_type_id: string | null;
  quantity: number | null;
}

/** The lines of a movement: one per scanned code (serialized) and one per pool line with a positive quantity. */
export function movementItems(
  codes: readonly string[],
  pool: readonly PoolLineInput[],
): RtiMovementItem[] {
  const serialized = codes.map((unit): RtiMovementItem => ({ unit }));
  const quantities = pool
    .filter((line) => !!line.container_type_id && (line.quantity ?? 0) > 0)
    .map((line): RtiMovementItem => ({
      container_type_id: line.container_type_id,
      quantity: line.quantity,
    }));

  return [...serialized, ...quantities];
}

/** A pool adjustment needs a counterparty, a type, a non zero delta and a reason. */
export function adjustmentValid(payload: Partial<RtiAdjustPayload>): boolean {
  return (
    !!payload.counterparty_type &&
    !!payload.counterparty_id &&
    !!payload.container_type_id &&
    !!payload.delta &&
    payload.delta !== 0 &&
    !!payload.notes?.trim()
  );
}

// --- Statement ---

export type FreePeriodState = 'within' | 'ending' | 'overdue';

/** Within the free period, ending (7 days or less left) or overdue (negative days left). */
export function freePeriodState(
  line: Pick<RtiStatementLine, 'days_remaining' | 'is_overdue'>,
): FreePeriodState {
  if (line.is_overdue || line.days_remaining < 0) {
    return 'overdue';
  }
  return line.days_remaining <= 7 ? 'ending' : 'within';
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Sum of the totals of a record of amounts (per currency) shown on one line: "120.00 EUR · 30.00 CHF". */
export function amountsLabel(amounts: Record<string, number> | undefined): string {
  return Object.entries(amounts ?? {})
    .map(([currency, amount]) => `${amount.toFixed(2)} ${currency}`)
    .join(' · ');
}

/** Decimal quantity without trailing zeros. */
export function quantityLabel(value: number): string {
  return String(Number(value.toFixed(3)));
}

/** Saves a blob under a file name through a temporary link. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  TpAgreementStatus,
  TpCorridor,
  TpCorridorStatus,
  TpDriverValue,
  TpIndicator,
  TpProblem,
  TpRunStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const TRANSFER_PRICING_MODULE = 'transfer_pricing';

// --- Outcomes and errors ---

export interface TpOutcome {
  ok: boolean;
  /** Translation key of the refusal (`tp.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail). */
  detail: string | null;
  errors: Record<string, string[]>;
  context: Record<string, unknown>;
}

export const TP_OK: TpOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

export function tpErrorKey(code: string | null | undefined): string {
  return `tp.error.${code ? code : 'generic'}`;
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function tpProblemOf(error: unknown): Promise<TpProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as TpProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as TpProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function tpFailureOf(error: unknown): Promise<TpOutcome> {
  const problem = await tpProblemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: tpErrorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// --- Permissions ---

const APPROVER_PERMISSIONS = ['tp_runs.approve', 'tp_runs.*', 'transfer_pricing.*', '*'];
const EXPORT_PERMISSIONS = ['tp_country_file.export', 'transfer_pricing.*', '*'];

/** Approving a run issues invoices in two companies: owners and admins, or a member granted `tp_runs.approve`. */
export function canApproveRuns(roles: readonly string[], permissions: readonly string[]): boolean {
  const granted = permissions.map((permission) => permission.trim().toLowerCase());
  return (
    roles.some((role) => ['owner', 'admin'].includes(role.trim().toLowerCase())) ||
    APPROVER_PERMISSIONS.some((permission) => granted.includes(permission))
  );
}

/** The country file export: write access to the module, or the `tp_country_file.export` permission. */
export function canExportDossier(canWrite: boolean, permissions: readonly string[]): boolean {
  const granted = permissions.map((permission) => permission.trim().toLowerCase());
  return canWrite || EXPORT_PERMISSIONS.some((permission) => granted.includes(permission));
}

// --- Numbers and dates ---

export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function dateParam(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** First and last day of the period that holds `reference`, for a period kind (MONTHLY, QUARTERLY, ANNUAL, YEAR_END). */
export function periodBounds(kind: string, reference: Date): { start: string; end: string } {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  switch (kind) {
    case 'QUARTERLY': {
      const first = month - (month % 3);
      return {
        start: dateParam(new Date(year, first, 1)),
        end: dateParam(new Date(year, first + 3, 0)),
      };
    }
    case 'ANNUAL':
    case 'YEAR_END':
      return { start: `${year}-01-01`, end: `${year}-12-31` };
    default:
      return {
        start: dateParam(new Date(year, month, 1)),
        end: dateParam(new Date(year, month + 1, 0)),
      };
  }
}

/** Adds decimal strings in cents, so that a total never shows float noise. */
export function sumAmounts(values: readonly (string | number | null | undefined)[]): string {
  const cents = values.reduce<number>(
    (carry, value) => carry + Math.round(toNumber(value) * 100),
    0,
  );
  return (cents / 100).toFixed(2);
}

// --- Custom key driver ---

/** Sum of the percentages of a custom key (rounded to the cent of a percent). */
export function customKeySum(
  values: readonly (TpDriverValue | number | string | null | undefined)[],
): number {
  const total = values.reduce<number>((carry, value) => {
    const raw = value !== null && typeof value === 'object' ? value.value : value;
    return carry + Math.round(toNumber(raw) * 100);
  }, 0);
  return total / 100;
}

/** A custom key is valid when it adds up to 100.00 %. */
export function isCustomKeyComplete(sum: number): boolean {
  return Math.abs(sum - 100) < 0.005;
}

// --- Corridor ---

/** Whether an indicator is a ratio (Berry ratio) or a percentage (ROS, net cost plus, ROCE). */
export function indicatorUnit(indicator: TpIndicator): '%' | '' {
  return indicator === 'BERRY_RATIO' ? '' : '%';
}

export function formatIndicator(
  indicator: TpIndicator,
  value: number | string | null | undefined,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const parsed = toNumber(value);
  return indicator === 'BERRY_RATIO' ? parsed.toFixed(2) : `${parsed.toFixed(2)} %`;
}

export interface CorridorGeometry {
  /** Left and width of the interquartile box, in percent of the bar. */
  boxLeft: number;
  boxWidth: number;
  medianLeft: number;
  /** Position of each given value (null stays null), clamped to the bar. */
  markers: (number | null)[];
  /** A value is outside the min - max scale of the study. */
  outOfScale: boolean;
}

/**
 * Geometry of the corridor bar: the scale runs from the minimum to the maximum of the study (widened when a value falls outside), the box is Q1 - Q3, the
 * line the median and the markers the values of the tested party (year to date, projected).
 */
export function corridorGeometry(
  corridor: TpCorridor,
  values: readonly (number | null)[],
): CorridorGeometry {
  const min = toNumber(corridor.min_value);
  const max = toNumber(corridor.max_value);
  const given = values.filter((value): value is number => value !== null);
  const low = Math.min(min, ...given);
  const high = Math.max(max, ...given);
  const span = high - low || 1;
  const at = (point: number): number => Math.min(100, Math.max(0, ((point - low) / span) * 100));
  const q1 = at(toNumber(corridor.q1_value));
  const q3 = at(toNumber(corridor.q3_value));
  return {
    boxLeft: q1,
    boxWidth: Math.max(0, q3 - q1),
    medianLeft: at(toNumber(corridor.median_value)),
    markers: values.map((value) => (value === null ? null : at(value))),
    outOfScale: given.some((value) => value < min || value > max),
  };
}

export function isOutOfRange(status: TpCorridorStatus): boolean {
  return status === 'OUT_OF_RANGE_BELOW_Q1' || status === 'OUT_OF_RANGE_ABOVE_Q3';
}

export function corridorStatusColor(status: TpCorridorStatus): string {
  switch (status) {
    case 'WITHIN_IQR':
      return 'green';
    case 'WARNING_NEAR_BOUNDARY':
      return 'gold';
    case 'OUT_OF_RANGE_BELOW_Q1':
    case 'OUT_OF_RANGE_ABOVE_Q3':
      return 'red';
    default:
      return 'default';
  }
}

export function runStatusColor(status: TpRunStatus): string {
  switch (status) {
    case 'INVOICED':
      return 'green';
    case 'APPROVED':
      return 'cyan';
    case 'SIMULATED':
      return 'blue';
    case 'REVERSED':
      return 'red';
    default:
      return 'default';
  }
}

export function agreementStatusColor(status: TpAgreementStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'SUSPENDED':
      return 'orange';
    case 'EXPIRED':
      return 'red';
    default:
      return 'default';
  }
}

export function classificationColor(classification: string): string {
  switch (classification) {
    case 'SHAREHOLDER_COST_EXCLUDED':
      return 'red';
    case 'PASS_THROUGH_NO_MARKUP':
      return 'gold';
    case 'ELIGIBLE_DIRECT':
      return 'green';
    default:
      return 'blue';
  }
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  CrBatchStatus,
  CrBatchType,
  CrItemStatus,
  CrMandateStatus,
  CrProblem,
  CrRiskStatus,
  CrTrafficLight,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const COLLECTION_REMITTANCES_MODULE = 'collection_remittances';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface CrOutcome {
  ok: boolean;
  /** Translation key of the refusal (`collections.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  context: Record<string, unknown>;
}

export const CR_OK: CrOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

export function errorKey(code: string | null | undefined): string {
  return `collections.error.${code ? code : 'generic'}`;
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
export async function problemOf(error: unknown): Promise<CrProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as CrProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as CrProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<CrOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

// --- Numbers and dates ---

export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function todayParam(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `YYYY-MM-DD` of a date moved by a number of days (local time). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const moved = new Date(year, month - 1, day + days);
  return todayParam(moved);
}

/** Adds two decimal strings in cents, so that a selection total never shows float noise. */
export function sumAmounts(values: readonly (string | number | null | undefined)[]): string {
  const cents = values.reduce<number>((carry, value) => carry + Math.round((toNumber(value) ?? 0) * 100), 0);
  return (cents / 100).toFixed(2);
}

// --- Identifiers ---

export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, '').toUpperCase();
}

/** ISO 13616 check (mod 97): the same rule the API applies to the debtor IBAN of a mandate. */
export function isValidIban(value: string): boolean {
  const iban = normalizeIban(value);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return false;
  }
  const numeric = (iban.slice(4) + iban.slice(0, 4))
    .split('')
    .map((char) => (/[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char))
    .join('');
  let remainder = 0;
  for (let index = 0; index < numeric.length; index += 7) {
    remainder = Number(`${remainder}${numeric.slice(index, index + 7)}`) % 97;
  }
  return remainder === 1;
}

export function isValidBic(value: string): boolean {
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(value.trim().toUpperCase());
}

// --- Batch types ---

export function needsMandate(type: CrBatchType | null | undefined): boolean {
  return type === 'SEPA_SDD_PAIN_008' || type === 'CH_LSV_PLUS' || type === 'CH_POSTFINANCE_BDD';
}

export function needsAbiCab(type: CrBatchType | null | undefined): boolean {
  return type === 'CBI_RIBA';
}

export function isFinancing(type: CrBatchType | null | undefined): boolean {
  return (
    type === 'INVOICE_ADVANCE_SBF' ||
    type === 'FACTORING_PRO_SOLUTO' ||
    type === 'FACTORING_PRO_SOLVENDO'
  );
}

export function isFactoring(type: CrBatchType | null | undefined): boolean {
  return type === 'FACTORING_PRO_SOLUTO' || type === 'FACTORING_PRO_SOLVENDO';
}

/** The accounting modes a batch type may be posted with (the API enforces the same table). */
export function allowedModes(type: CrBatchType | null | undefined) {
  switch (type) {
    case 'CBI_RIBA':
    case 'SEPA_SDD_PAIN_008':
    case 'CH_LSV_PLUS':
    case 'CH_POSTFINANCE_BDD':
      return ['AFTER_COLLECTION', 'SUBJECT_TO_COLLECTION'] as const;
    case 'INVOICE_ADVANCE_SBF':
      return ['SUBJECT_TO_COLLECTION'] as const;
    case 'FACTORING_PRO_SOLUTO':
      return ['PRO_SOLUTO'] as const;
    case 'FACTORING_PRO_SOLVENDO':
      return ['PRO_SOLVENDO'] as const;
    default:
      return [] as const;
  }
}

// --- Colours ---

export function trafficColor(light: CrTrafficLight | null | undefined): string {
  switch (light) {
    case 'RED':
      return 'red';
    case 'AMBER':
      return 'orange';
    default:
      return 'green';
  }
}

/** The `nz-progress` status of a utilisation: exception from 90 percent, active otherwise, success below 70. */
export function progressStatus(percentage: number): 'success' | 'active' | 'exception' {
  if (percentage >= 90) {
    return 'exception';
  }
  return percentage >= 70 ? 'active' : 'success';
}

export function progressColor(light: CrTrafficLight | null | undefined): string {
  switch (light) {
    case 'RED':
      return '#cf1322';
    case 'AMBER':
      return '#fa8c16';
    default:
      return '#52c41a';
  }
}

export function batchStatusColor(status: CrBatchStatus): string {
  switch (status) {
    case 'SETTLED':
      return 'green';
    case 'CLOSED_WITH_UNPAIDS':
      return 'red';
    case 'PARTIALLY_SETTLED':
      return 'gold';
    case 'SUBMITTED_TO_BANK':
      return 'blue';
    case 'FILE_GENERATED':
    case 'VALIDATED':
      return 'cyan';
    default:
      return 'default';
  }
}

export function itemStatusColor(status: CrItemStatus): string {
  switch (status) {
    case 'COLLECTED':
      return 'green';
    case 'UNPAID_RETURNED':
      return 'red';
    case 'RECALLED':
      return 'volcano';
    case 'PRESENTED':
      return 'blue';
    default:
      return 'default';
  }
}

export function mandateStatusColor(status: CrMandateStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'PENDING_SIGNATURE':
      return 'gold';
    case 'SUSPENDED':
      return 'orange';
    case 'REVOKED':
      return 'red';
    case 'EXPIRED':
      return 'default';
    default:
      return 'blue';
  }
}

export function riskColor(status: CrRiskStatus | null | undefined): string {
  switch (status) {
    case 'BLOCKED':
      return 'red';
    case 'HIGH':
      return 'volcano';
    case 'MEDIUM':
      return 'gold';
    default:
      return 'green';
  }
}

// --- Files ---

/** Saves a downloaded file through a temporary link (the answer of a blob request). */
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

/** File name of a download: the one the batch states, else a fallback with the kind. */
export function fileNameOf(batchNumber: number, kind: string, fileName: string | null): string {
  if (kind === 'main' && fileName) {
    return fileName;
  }
  const extension = kind === 'cession_bordereau' ? 'txt' : 'xml';
  return `remittance-${String(batchNumber).padStart(6, '0')}-${kind}.${extension}`;
}

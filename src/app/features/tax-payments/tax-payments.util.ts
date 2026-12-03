import { HttpErrorResponse } from '@angular/common/http';
import {
  F24_SECTIONS,
  TaxF24Section,
  TaxF24Line,
  TaxCode,
  TaxCredit,
  TaxPaymentIssue,
  TransmissionChannel,
} from '@core';

/** Overdue tax roll debt above which the horizontal offsets are blocked (Art. 31 DL 78/2010, Art. 37 DL 223/2006). */
export const OVERDUE_ROLLS_THRESHOLD = 1500;

/** Refusal of the API: the screens show its localised detail instead of throwing into the template. */
export interface TaxPaymentProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
  issues: TaxPaymentIssue[];
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: { issues?: TaxPaymentIssue[] };
}

/** Reads the RFC 7807 body of a failed request. */
export function problemOf(error: unknown): TaxPaymentProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    code: body?.code ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
    issues: body?.context?.issues ?? [],
  };
}

// --- Money (integer cents, so sums never drift) ---

export function toCents(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// --- F24 totals (the same rules as the API, so the editor shows the result while the user types) ---

export interface SectionTotals {
  debit: number;
  credit: number;
}

export interface F24Totals {
  debit: number;
  credit: number;
  net: number;
  bySection: Partial<Record<TaxF24Section, SectionTotals>>;
}

export function totalsOf(
  lines: readonly Pick<TaxF24Line, 'section' | 'debit_amount' | 'credit_amount'>[],
): F24Totals {
  const bySection: Partial<Record<TaxF24Section, SectionTotals>> = {};
  let debit = 0;
  let credit = 0;

  for (const line of lines) {
    const entry = (bySection[line.section] ??= { debit: 0, credit: 0 });
    const lineDebit = toCents(line.debit_amount);
    const lineCredit = toCents(line.credit_amount);
    entry.debit += lineDebit;
    entry.credit += lineCredit;
    debit += lineDebit;
    credit += lineCredit;
  }

  return { debit, credit, net: debit - credit, bySection };
}

/** An F24 with compensated credits must be sent through Entratel / Fisconline. */
export function requiresEntratel(lines: readonly Pick<TaxF24Line, 'credit_amount'>[]): boolean {
  return lines.some((line) => toCents(line.credit_amount) > 0);
}

export function channelFor(
  lines: readonly Pick<TaxF24Line, 'credit_amount'>[],
  requested: TransmissionChannel,
): TransmissionChannel {
  return requiresEntratel(lines) ? 'ade_f24_entratel' : requested;
}

/** Offsets are blocked while the overdue tax rolls exceed the threshold. */
export function offsetsBlocked(overdueRolls: string | number | null | undefined): boolean {
  return Number(overdueRolls ?? 0) > OVERDUE_ROLLS_THRESHOLD;
}

export function emptyLine(section: TaxF24Section): TaxF24Line {
  return {
    section,
    tax_code: '',
    entity_code: null,
    installment: null,
    reference_number: null,
    reference_year: String(new Date().getFullYear()),
    debit_amount: '0.00',
    credit_amount: '0.00',
    tax_credit_id: null,
  };
}

/** The lines of a section, in the order they were entered. */
export function linesOf(lines: readonly TaxF24Line[], section: TaxF24Section): TaxF24Line[] {
  return lines.filter((line) => line.section === section);
}

export function sectionsOf(lines: readonly TaxF24Line[]): TaxF24Section[] {
  return F24_SECTIONS.filter((section) => lines.some((line) => line.section === section));
}

/** What a code needs on the form, as the labels of the editor ask for it. */
export interface CodeRules {
  installment: boolean;
  year: boolean;
  entity: boolean;
  reference: boolean;
  debit: boolean;
  credit: boolean;
}

export function rulesOf(entry: TaxCode | undefined): CodeRules {
  return {
    installment: !!entry && (entry.requires_rateazione || entry.requires_mese),
    year: !!entry && entry.requires_anno,
    entity: !!entry && entry.requires_codice_ente,
    reference: !!entry && entry.requires_matricola,
    debit: entry?.allowed_debit ?? true,
    credit: entry?.allowed_credit ?? false,
  };
}

/** Credits that can be offset: still with a residual balance and with a code that allows the credit column. */
export function offsettableCredits(credits: readonly TaxCredit[]): TaxCredit[] {
  return credits.filter((credit) => toCents(credit.residual_amount) > 0);
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The 16th of the month after the period, the ordinary F24 deadline. */
export function defaultDueDate(
  year: number,
  periodType: 'month' | 'quarter',
  period: number,
): string {
  const lastMonth = periodType === 'quarter' ? period * 3 : period;
  return isoDate(new Date(year, lastMonth, 16));
}

export function activeFilters<T extends object>(
  filters: T,
): { [K in keyof T]?: NonNullable<T[K]> } {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  ) as { [K in keyof T]?: NonNullable<T[K]> };
}

// --- Files ---

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

// --- Swiss ---

/** Open amount of an installment, never below zero. */
export function openAmount(billed: string, paid: string): number {
  return Math.max(0, toCents(billed) - toCents(paid));
}

/** Share of the estimated liability already paid, capped for the progress bar. */
export function paidShare(paid: string, estimated: string): number {
  const total = toCents(estimated);
  return total <= 0 ? 0 : Math.min(100, Math.round((toCents(paid) / total) * 100));
}

export type BalanceDirection = 'payable' | 'receivable' | 'balanced';

/** Positive delta: more tax is due at the final settlement; negative: the advances exceed the estimate (refund). */
export function balanceDirection(delta: string): BalanceDirection {
  const cents = toCents(delta);
  if (cents === 0) {
    return 'balanced';
  }
  return cents > 0 ? 'payable' : 'receivable';
}

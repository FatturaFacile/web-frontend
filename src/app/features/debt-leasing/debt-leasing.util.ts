import { HttpErrorResponse } from '@angular/common/http';
import {
  DL_BUCKETS,
  DL_NOTA_COLUMNS,
  DlAlertType,
  DlBucket,
  DlGuaranteeStatus,
  DlInstallmentStatus,
  DlInterestType,
  DlLeasingStatus,
  DlLoanPayload,
  DlLoanStatus,
  DlLoanType,
  DlNotaColumn,
  DlNotaRow,
  DlPfn,
  DlProblem,
  DlSeverity,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) and of the feature flag. */
export const DEBT_LEASING_MODULE = 'debt_and_leasing';

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error, the legal violations and the field errors of a 422. */
export interface DlOutcome {
  ok: boolean;
  /** Translation key of the refusal (`debtLeasing.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  params: Record<string, string | number>;
  /** Legal-rule violation codes of a refused loan (`loan_rules_violated`), each with the key `debtLeasing.violation.<code>`. */
  violations: string[];
  errors: Record<string, string[]>;
}

export const DL_OK: DlOutcome = {
  ok: true,
  errorKey: null,
  code: null,
  detail: null,
  params: {},
  violations: [],
  errors: {},
};

export function errorKey(code: string | null | undefined): string {
  return `debtLeasing.error.${code ? code : 'generic'}`;
}

export function violationKey(code: string): string {
  return `debtLeasing.violation.${code}`;
}

export function findingKey(code: string): string {
  return `debtLeasing.finding.${code}`;
}

export function alertKey(type: DlAlertType): string {
  return `debtLeasing.alert.${type}`;
}

export function problemOf(error: unknown): DlProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as DlProblem) : null;
}

function scalarParams(
  params: Record<string, unknown> | undefined,
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (typeof value === 'string' || typeof value === 'number') {
      result[key] = value;
    }
  }
  return result;
}

function violationsOf(context: Record<string, unknown> | undefined): string[] {
  const list = context?.['violations'];
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
}

/** The outcome of a failed call: the `code` of the problem picks the key, `context` brings the parameters, a 422 the field errors. */
export function failureOf(error: unknown): DlOutcome {
  const problem = problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    code: problem?.code ?? null,
    detail: first ?? problem?.detail ?? null,
    params: scalarParams(problem?.context),
    violations: violationsOf(problem?.context),
    errors,
  };
}

// --- Colours of the status tags ---

const LOAN_COLORS: Record<DlLoanStatus, string> = {
  draft: 'default',
  active: 'green',
  renegotiated: 'blue',
  early_settled: 'purple',
  closed: 'default',
};

export function loanStatusColor(status: DlLoanStatus): string {
  return LOAN_COLORS[status] ?? 'default';
}

const INSTALLMENT_COLORS: Record<DlInstallmentStatus, string> = {
  scheduled: 'default',
  posted_to_ledger: 'blue',
  paid: 'green',
  overdue: 'red',
};

export function installmentStatusColor(status: DlInstallmentStatus): string {
  return INSTALLMENT_COLORS[status] ?? 'default';
}

const LEASING_COLORS: Record<DlLeasingStatus, string> = {
  active: 'green',
  redeemed: 'purple',
  terminated: 'orange',
  expired: 'default',
};

export function leasingStatusColor(status: DlLeasingStatus): string {
  return LEASING_COLORS[status] ?? 'default';
}

const GUARANTEE_COLORS: Record<DlGuaranteeStatus, string> = {
  active: 'green',
  expiring_soon: 'gold',
  pending_release: 'orange',
  released_returned: 'default',
  called_escussed: 'red',
};

export function guaranteeStatusColor(status: DlGuaranteeStatus): string {
  return GUARANTEE_COLORS[status] ?? 'default';
}

export function severityColor(severity: DlSeverity): string {
  return severity === 'critical' ? 'red' : severity === 'warning' ? 'gold' : 'blue';
}

/** `nz-alert` type of a severity. */
export function severityAlertType(severity: DlSeverity): 'error' | 'warning' | 'info' {
  return severity === 'critical' ? 'error' : severity === 'warning' ? 'warning' : 'info';
}

// --- Loan type rules (mirror of the strategies, for the wizard) ---

export function jurisdictionOf(type: DlLoanType): 'IT' | 'CH' {
  return type === 'swiss_fixed_rate_mortgage' || type === 'swiss_saron_mortgage' ? 'CH' : 'IT';
}

export function isSwissMortgage(type: DlLoanType | null | undefined): boolean {
  return type === 'swiss_fixed_rate_mortgage' || type === 'swiss_saron_mortgage';
}

export function isSaron(type: DlInterestType | null | undefined): boolean {
  return type === 'floating_saron_compound';
}

export function isFloating(type: DlInterestType | null | undefined): boolean {
  return type !== undefined && type !== null && type !== 'fixed';
}

/** Months between two installments of a frequency, to check that the duration is a whole number of installments. */
export function frequencyMonths(frequency: string): number {
  switch (frequency) {
    case 'quarterly':
      return 3;
    case 'semi_annual':
      return 6;
    case 'annual':
      return 12;
    default:
      return 1;
  }
}

/** Interest type that goes with a loan type, to preselect it in the wizard. */
export function defaultInterestType(type: DlLoanType): DlInterestType {
  return type === 'swiss_saron_mortgage' ? 'floating_saron_compound' : 'fixed';
}

/** Amortization method that goes with a loan type. */
export function defaultAmortizationMethod(type: DlLoanType): DlLoanPayload['amortization_method'] {
  return isSwissMortgage(type) ? 'swiss_direct_indirect' : 'french_constant_installment';
}

// --- Numbers and dates ---

/** Number of a decimal string for display maths (bar widths, sums); `0` when empty. Never used for booking amounts. */
export function asNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** `null` for an empty text, the trimmed text otherwise: the payloads send `null` for what the user left blank. */
export function blankToNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text === '' ? null : text;
}

// --- Debt maturity ladder and composition ---

export interface LadderBar {
  bucket: DlBucket;
  amount: string;
  /** Height (0-100) relative to the tallest bar. */
  percent: number;
}

/** The bars of the maturity ladder, in bucket order, scaled to the largest one. */
export function ladderBars(ladder: DlPfn['maturity_ladder']): LadderBar[] {
  const byBucket = new Map(ladder.map((row) => [row.bucket, row.amount]));
  const amounts = DL_BUCKETS.map((bucket) => byBucket.get(bucket) ?? '0.00');
  const max = Math.max(...amounts.map(asNumber), 0);
  return DL_BUCKETS.map((bucket, index) => ({
    bucket,
    amount: amounts[index],
    percent: max > 0 ? Math.round((asNumber(amounts[index]) / max) * 100) : 0,
  }));
}

export interface CompositionShare {
  key: 'loans' | 'mortgages' | 'leasing';
  amount: string;
  percent: number;
}

/** Share of loans, mortgages and leasing in the gross debt (rounded to one decimal). */
export function compositionShares(composition: DlPfn['composition']): CompositionShare[] {
  const keys = ['loans', 'mortgages', 'leasing'] as const;
  const total = keys.reduce((sum, key) => sum + asNumber(composition[key]), 0);
  return keys.map((key) => ({
    key,
    amount: composition[key],
    percent: total > 0 ? Math.round((asNumber(composition[key]) / total) * 1000) / 10 : 0,
  }));
}

/** Level of a facility utilization bar: from 90 % the line is nearly exhausted. */
export function utilizationStatus(percent: string): 'success' | 'normal' | 'exception' {
  const value = asNumber(percent);
  return value >= 90 ? 'exception' : value >= 75 ? 'normal' : 'success';
}

// --- Nota Integrativa CSV ---

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The table of the Nota Integrativa as CSV (one line per contract and fiscal year, then the totals), built from the rows the
 * screen shows. `headers` are the translated column titles, so the file follows the language of the user.
 */
export function notaIntegrativaCsv(
  contracts: { contract_number: string; rows: DlNotaRow[] }[],
  totals: DlNotaRow[],
  headers: {
    contract: string;
    fiscalYear: string;
    total: string;
    columns: Record<DlNotaColumn, string>;
  },
): string {
  const head = [
    headers.contract,
    headers.fiscalYear,
    ...DL_NOTA_COLUMNS.map((c) => headers.columns[c]),
  ];
  const lines = [head.map(csvCell).join(',')];
  for (const contract of contracts) {
    for (const row of contract.rows) {
      lines.push(
        [contract.contract_number, row.fiscal_year, ...DL_NOTA_COLUMNS.map((c) => row[c])]
          .map(csvCell)
          .join(','),
      );
    }
  }
  for (const row of totals) {
    lines.push(
      [headers.total, row.fiscal_year, ...DL_NOTA_COLUMNS.map((c) => row[c])]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

// --- Files ---

/** Saves a text file through a temporary link. */
export function saveText(content: string, filename: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob(['﻿', content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

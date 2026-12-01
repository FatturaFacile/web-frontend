import { HttpErrorResponse } from '@angular/common/http';
import {
  EbillHubSubscriptionStatus,
  EbillHubTxStatus,
  PagoPaBoard,
  PagoPaBoardLink,
  PagoPaDebtPosition,
  PagoPaFdrStatus,
  PagoPaGpdStatus,
  PagoPaPaymentStatus,
  PagoPaPayloadFormat,
  PagoPaReconState,
  PagoPaReceiptStatus,
  PeProblem,
  PeSplit,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) and feature flag of the hub. */
export const PAGOPA_EBILL_MODULE = 'pagopa_ebill';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API through the dictionary. */
export interface PeOutcome {
  ok: boolean;
  /** Code of the refusal (`debt_position_not_found`, ...): the text is `<scope>.ERR.<code>`. Null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API (used when the dictionary has no text for the code). */
  message: string | null;
  /** Values of the placeholders of the refusal. */
  context: Record<string, string | number>;
}

export const PE_OK: PeOutcome = { ok: true, code: null, message: null, context: {} };

/** Which dictionary family owns the error codes of a screen. */
export type PeScope = 'PAGOPA' | 'EBILL_HUB';

export interface PeFeedback {
  type: 'success' | 'error';
  /** Dictionary key of the success message. */
  key: string;
  outcome: PeOutcome;
}

export function problemOf(error: unknown): PeProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as PeProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): PeOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  const context: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (value !== null && value !== undefined) {
      context[key] = value;
    }
  }

  return { ok: false, code: problem?.code ?? null, message: text ?? firstFieldError, context };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<PeOutcome> {
  try {
    await work();
    return PE_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: PeOutcome, successKey: string): PeFeedback {
  return { type: outcome.ok ? 'success' : 'error', key: successKey, outcome };
}

/** Key of the dictionary text of a refusal code of the API. */
export function errorKey(code: string | null, scope: PeScope): string {
  return code ? `${scope}.ERR.${code}` : `${scope}.FEEDBACK.unknown`;
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: PeOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
  scope: PeScope,
): string {
  if (outcome.code) {
    const key = errorKey(outcome.code, scope);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate(`${scope}.FEEDBACK.unknown`);
}

// --- Amounts and codes ---

/** Cents as an amount in the currency unit. */
export function centsToAmount(cents: number | null | undefined): number {
  return Math.round(Number(cents ?? 0)) / 100;
}

/** An amount in the currency unit as whole cents (the API takes cents). */
export function amountToCents(amount: number | string | null | undefined): number {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

/** The 18-digit notice number in groups of four, the way the notice prints it. */
export function formatNoticeNumber(notice: string | null | undefined): string {
  return (notice ?? '').replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

/** Total of the amounts of a list of transfers (splits), in cents. */
export function splitsTotal(splits: readonly PeSplit[]): number {
  return splits.reduce((sum, split) => sum + (split.amount_cents ?? 0), 0);
}

const IBAN_PATTERN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;

export function isIbanShape(value: string | null | undefined): boolean {
  return IBAN_PATTERN.test((value ?? '').replace(/\s+/g, '').toUpperCase());
}

/**
 * The problems of a list of split rules, as dictionary keys: an IBAN of the wrong shape, a percentage out of range, more than five transfers
 * (SANP allows five per payment) or percentages that go above 100.
 */
export function splitRuleProblems(rules: readonly PeSplit[]): string[] {
  const problems: string[] = [];

  if (rules.length > 5) {
    problems.push('PAGOPA.CONFIG.splitTooMany');
  }
  if (rules.some((rule) => !isIbanShape(rule.iban))) {
    problems.push('PAGOPA.CONFIG.splitIbanInvalid');
  }
  const percent = rules.reduce((sum, rule) => sum + Number(rule.percentage ?? 0), 0);
  if (rules.some((rule) => Number(rule.percentage ?? 0) < 0) || percent > 100) {
    problems.push('PAGOPA.CONFIG.splitPercentOver');
  }

  return problems;
}

// --- Colours (tags always carry a text label too, colour is never the only signal) ---

export function gpdColor(status: PagoPaGpdStatus): string {
  switch (status) {
    case 'published':
    case 'updated':
      return 'green';
    case 'pending_publish':
      return 'blue';
    case 'cancelled':
    case 'expired':
      return 'red';
    default:
      return 'default';
  }
}

export function paymentColor(status: PagoPaPaymentStatus): string {
  switch (status) {
    case 'paid_rt':
      return 'cyan';
    case 'reconciled_fdr':
      return 'green';
    case 'partially_paid':
      return 'orange';
    case 'refunded':
      return 'purple';
    default:
      return 'default';
  }
}

export function fdrColor(status: PagoPaFdrStatus): string {
  switch (status) {
    case 'reconciled_ledger':
      return 'green';
    case 'matched_iur':
      return 'cyan';
    case 'discrepancy':
      return 'red';
    default:
      return 'default';
  }
}

export function receiptColor(status: PagoPaReceiptStatus): string {
  return status === 'matched' ? 'green' : status === 'discrepancy' ? 'red' : 'default';
}

export function reconColor(state: PagoPaReconState): string {
  switch (state) {
    case 'reconciled':
      return 'green';
    case 'partial':
      return 'orange';
    case 'discrepancy':
      return 'red';
    default:
      return 'default';
  }
}

export function txColor(status: EbillHubTxStatus): string {
  switch (status) {
    case 'paid':
      return 'green';
    case 'approved_for_payment':
    case 'viewed':
      return 'cyan';
    case 'delivered_to_ebanking':
    case 'submitted':
      return 'blue';
    case 'rejected':
      return 'red';
    case 'fallback_triggered':
      return 'orange';
    default:
      return 'default';
  }
}

export function subscriptionColor(status: EbillHubSubscriptionStatus): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'blocked':
      return 'red';
    case 'pending_consent':
      return 'orange';
    default:
      return 'default';
  }
}

// --- Board ---

/** The link of the board that belongs to a notice (its receipt, flow, credit and state). */
export function linkOfNotice(board: PagoPaBoard | null, noticeId: string): PagoPaBoardLink | null {
  return board?.links.find((link) => link.debt_position_id === noticeId) ?? null;
}

/** The state of a notice on the board: `open` when no link was made yet. */
export function reconStateOf(board: PagoPaBoard | null, noticeId: string): PagoPaReconState {
  return linkOfNotice(board, noticeId)?.state ?? 'open';
}

/** A notice is reconciled automatically when the whole chain notice, receipt, flow and credit is linked. */
export function isFullyLinked(link: PagoPaBoardLink | null): boolean {
  return !!link && link.state === 'reconciled' && !!link.receipt_id && !!link.flow_id && !!link.credit_id;
}

/** Ids of the elements of the three columns that a link ties together (used to highlight the chain). */
export function chainOf(
  board: PagoPaBoard | null,
  noticeId: string,
): { receipt: string | null; flow: string | null; credit: string | null } {
  const link = linkOfNotice(board, noticeId);
  return { receipt: link?.receipt_id ?? null, flow: link?.flow_id ?? null, credit: link?.credit_id ?? null };
}

/** Notices that can be published: drafts and notices waiting to be published. */
export function isPublishable(notice: PagoPaDebtPosition): boolean {
  return notice.gpd_sync_status === 'draft' || notice.gpd_sync_status === 'pending_publish';
}

/** A notice can be cancelled while nobody paid it. */
export function isCancellable(notice: PagoPaDebtPosition): boolean {
  return (
    notice.payment_status === 'unpaid' &&
    notice.gpd_sync_status !== 'cancelled' &&
    notice.gpd_sync_status !== 'expired'
  );
}

/** A flow can be reconciled by hand while its status is imported or in discrepancy. */
export function isManuallyReconcilable(status: PagoPaFdrStatus): boolean {
  return status === 'imported' || status === 'discrepancy';
}

// --- eBill ---

/** A transmission can be sent again after a rejection or when the fallback was used. */
export function canRedispatch(status: EbillHubTxStatus): boolean {
  return status === 'rejected' || status === 'fallback_triggered';
}

/** The fallback (QR-Bill by e-mail or post) can be forced while the debtor has not approved or paid. */
export function canTriggerFallback(status: EbillHubTxStatus): boolean {
  return status !== 'paid' && status !== 'fallback_triggered' && status !== 'approved_for_payment';
}

export function isFinalTransmission(status: EbillHubTxStatus): boolean {
  return status === 'paid';
}

/** Days until a certificate expires; null when unknown. */
export function daysUntil(date: string | null, today = new Date()): number | null {
  if (!date) {
    return null;
  }
  const target = Date.parse(date.slice(0, 10) + 'T00:00:00Z');
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Number.isNaN(target) ? null : Math.round((target - from) / 86_400_000);
}

// --- Files ---

/** The format of a file by its extension (the reports of PagoPA come as XML or JSON). */
export function formatOfFile(name: string): PagoPaPayloadFormat {
  return name.toLowerCase().endsWith('.json') ? 'json' : 'xml';
}

export function readTextFile(file: Blob): Promise<string> {
  return file.text();
}

/** Saves a text or blob as a file download (browser only). */
export function downloadAs(content: Blob | string, filename: string, type = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Opens a PDF blob in a new tab (the notice preview). */
export function previewPdf(blob: Blob): void {
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

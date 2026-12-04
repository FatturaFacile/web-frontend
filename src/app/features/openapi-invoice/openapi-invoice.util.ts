import { HttpErrorResponse } from '@angular/common/http';
import { OaiInvoiceState, OaiProblem, OaiReceiptStatus, OaiWebhookStatus } from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and sales roles. */
export const OPENAPI_INVOICE_MODULE = 'openapi_invoice';

/** What a store write answers: the screens show the translated error and, when there is one, the raw answer of OpenAPI.com. */
export interface OaiOutcome {
  ok: boolean;
  /** Translation key of the refusal (`openapiInvoice.error.<code>`), null on success. */
  errorKey: string | null;
  code: string | null;
  detail: string | null;
  /** What OpenAPI.com answered (status, message, errors), for the raw error inspection. */
  remote: { status: number | null; message: string | null; errors: unknown } | null;
}

export const OAI_OK: OaiOutcome = {
  ok: true,
  errorKey: null,
  code: null,
  detail: null,
  remote: null,
};

export function errorKey(code: string | null | undefined): string {
  return `openapiInvoice.error.${code ? code : 'unknown'}`;
}

export function problemOf(error: unknown): OaiProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as OaiProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a refusal of OpenAPI.com brings its raw answer. */
export function failureOf(error: unknown): OaiOutcome {
  const problem = problemOf(error);
  const first = Object.values(problem?.errors ?? {}).flat()[0];
  const hasRemote = problem?.remote_status !== undefined;
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    code: problem?.code ?? null,
    detail: first ?? problem?.detail ?? null,
    remote: hasRemote
      ? {
          status: problem?.remote_status ?? null,
          message: problem?.remote_message ?? null,
          errors: problem?.remote_errors ?? null,
        }
      : null,
  };
}

/** Runs a write and folds its failure into an outcome the screen can show. */
export async function attempt(action: () => Promise<unknown>): Promise<OaiOutcome> {
  try {
    await action();
    return OAI_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** NG-ZORRO tag colour of an invoice state. */
export function invoiceStateColor(state: OaiInvoiceState | null | undefined): string {
  switch (state) {
    case 'DONE':
      return 'green';
    case 'ERROR':
    case 'FAILED':
      return 'red';
    case 'SENT':
    case 'RECEIVED':
      return 'blue';
    case 'QUEUED':
    case 'NEW':
      return 'gold';
    default:
      return 'default';
  }
}

/** NG-ZORRO tag colour of a receipt / e-receipt status. */
export function receiptStatusColor(status: OaiReceiptStatus | string | null | undefined): string {
  switch (status) {
    case 'ready':
    case 'sent':
      return 'green';
    case 'failed':
    case 'error':
      return 'red';
    case 'voided':
      return 'default';
    case 'retry':
    case 'waiting':
      return 'orange';
    case 'submitted':
    case 'new':
      return 'blue';
    default:
      return 'default';
  }
}

export function webhookStatusColor(status: OaiWebhookStatus | null | undefined): string {
  switch (status) {
    case 'processed':
      return 'green';
    case 'failed':
      return 'red';
    case 'ignored':
      return 'default';
    default:
      return 'gold';
  }
}

/** Pretty-printed JSON for the raw inspection panels; never throws. */
export function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? null, null, 2);
  } catch {
    return String(value);
  }
}

/** Parses the JSON typed in an advanced field; null when it is empty or invalid. */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Saves a blob the API served (XML, PDF, attachment) through a temporary link. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Reads a text file chosen by the user (the FatturaPA XML). */
export function readFileText(file: File): Promise<string> {
  return file.text();
}

import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  OAI_OK,
  attempt,
  errorKey,
  failureOf,
  invoiceStateColor,
  parseJsonObject,
  prettyJson,
  problemOf,
  receiptStatusColor,
  webhookStatusColor,
} from './openapi-invoice.util';

const problem = (body: unknown, status = 422) => new HttpErrorResponse({ status, error: body });

describe('openapi-invoice util', () => {
  it('builds the translation key of an error code and falls back to unknown', () => {
    expect(errorKey('gateway_rate_limited')).toBe('openapiInvoice.error.gateway_rate_limited');
    expect(errorKey(null)).toBe('openapiInvoice.error.unknown');
    expect(errorKey('')).toBe('openapiInvoice.error.unknown');
  });

  it('reads the problem of an HTTP error and nothing else', () => {
    expect(problemOf(problem({ code: 'x' }))?.code).toBe('x');
    expect(problemOf(problem('plain text'))).toBeNull();
    expect(problemOf(new Error('boom'))).toBeNull();
  });

  it('folds a refusal of OpenAPI.com into an outcome with its raw answer', () => {
    const outcome = failureOf(
      problem({
        code: 'gateway_rejected',
        detail: 'OpenAPI.com rejected the request (422).',
        remote_status: 422,
        remote_message: 'Invalid recipient',
        remote_errors: { recipient: ['required'] },
      }),
    );

    expect(outcome).toEqual({
      ok: false,
      errorKey: 'openapiInvoice.error.gateway_rejected',
      code: 'gateway_rejected',
      detail: 'OpenAPI.com rejected the request (422).',
      remote: { status: 422, message: 'Invalid recipient', errors: { recipient: ['required'] } },
    });
  });

  it('prefers the first validation message as the detail', () => {
    const outcome = failureOf(
      problem({
        code: 'validation_error',
        detail: 'x',
        errors: { xml: ['The xml field is required.'] },
      }),
    );

    expect(outcome.detail).toBe('The xml field is required.');
    expect(outcome.remote).toBeNull();
  });

  it('turns a network failure into the unknown error', () => {
    const outcome = failureOf(new Error('offline'));

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('openapiInvoice.error.unknown');
    expect(outcome.code).toBeNull();
  });

  it('attempts a write and reports success or the folded failure', async () => {
    expect(await attempt(() => Promise.resolve('done'))).toBe(OAI_OK);

    const failed = await attempt(() => Promise.reject(problem({ code: 'invoice_not_retryable' })));
    expect(failed.ok).toBe(false);
    expect(failed.errorKey).toBe('openapiInvoice.error.invoice_not_retryable');
  });

  it('colours the states of invoices, receipts and callbacks', () => {
    expect(invoiceStateColor('DONE')).toBe('green');
    expect(invoiceStateColor('FAILED')).toBe('red');
    expect(invoiceStateColor('ERROR')).toBe('red');
    expect(invoiceStateColor('SENT')).toBe('blue');
    expect(invoiceStateColor('QUEUED')).toBe('gold');
    expect(invoiceStateColor(null)).toBe('default');

    expect(receiptStatusColor('ready')).toBe('green');
    expect(receiptStatusColor('failed')).toBe('red');
    expect(receiptStatusColor('retry')).toBe('orange');
    expect(receiptStatusColor('voided')).toBe('default');
    expect(receiptStatusColor(undefined)).toBe('default');

    expect(webhookStatusColor('processed')).toBe('green');
    expect(webhookStatusColor('failed')).toBe('red');
    expect(webhookStatusColor('ignored')).toBe('default');
    expect(webhookStatusColor('received')).toBe('gold');
  });

  it('pretty prints JSON for the raw panels without ever throwing', () => {
    expect(prettyJson({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(prettyJson(undefined)).toBe('null');

    const circular: Record<string, unknown> = {};
    circular['self'] = circular;
    expect(() => prettyJson(circular)).not.toThrow();
  });

  it('parses the advanced JSON field only when it holds an object', () => {
    expect(parseJsonObject('  {"a": 1} ')).toEqual({ a: 1 });
    expect(parseJsonObject('')).toBeNull();
    expect(parseJsonObject('   ')).toBeNull();
    expect(parseJsonObject('[1, 2]')).toBeNull();
    expect(parseJsonObject('"text"')).toBeNull();
    expect(parseJsonObject('{broken')).toBeNull();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenApiInvoiceApiService } from '@core';
import { OaiLogsStore } from './oai-logs.store';

const wrap = <T>(data: T) => ({
  success: true,
  message: 'ok',
  data,
  meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 },
});
const problem = (code: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail: code } }));

describe('OaiLogsStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof OaiLogsStore>;

  beforeEach(() => {
    api = {
      listApiLogs: vi.fn(() => of(wrap([{ id: 'l-1', method: 'GET', path: '/IT-invoices' }]))),
      listWebhookEvents: vi.fn(() =>
        of(wrap([{ id: 'e-1', event: 'customer-invoice', status: 'failed' }])),
      ),
      reprocessWebhookEvent: vi.fn(() => of(wrap({ id: 'e-1', status: 'processed' }))),
    };
    TestBed.configureTestingModule({
      providers: [OaiLogsStore, { provide: OpenApiInvoiceApiService, useValue: api }],
    });
    store = TestBed.inject(OaiLogsStore);
  });

  it('loads the API calls and asks only for the failed ones when filtered', async () => {
    await store.loadApi(1);
    expect(api['listApiLogs']).toHaveBeenLastCalledWith(undefined, 1);
    expect(store.apiLogs()).toHaveLength(1);

    await store.loadApi(1, true);
    expect(api['listApiLogs']).toHaveBeenLastCalledWith(false, 1);
    expect(store.apiOnlyFailed()).toBe(true);
  });

  it('loads the callbacks filtered by status', async () => {
    await store.loadEvents(1, 'failed');

    expect(api['listWebhookEvents']).toHaveBeenCalledWith('failed', 1);
    expect(store.events()).toHaveLength(1);
    expect(store.eventStatus()).toBe('failed');
    expect(store.loading()).toBe(false);
  });

  it('reports a failed load with the key of the problem code', async () => {
    api['listApiLogs'].mockReturnValue(problem('gateway_unavailable', 502));

    await store.loadApi(1);

    expect(store.error()).toBe('openapiInvoice.error.gateway_unavailable');
    expect(store.loading()).toBe(false);
  });

  it('reprocesses a callback and reloads the list', async () => {
    const outcome = await store.reprocess('e-1');

    expect(outcome.ok).toBe(true);
    expect(api['reprocessWebhookEvent']).toHaveBeenCalledWith('e-1');
    expect(api['listWebhookEvents']).toHaveBeenCalledTimes(1);
    expect(store.busy()).toBe(false);
  });

  it('returns the refusal of a reprocessing without throwing', async () => {
    api['reprocessWebhookEvent'].mockReturnValue(problem('webhook_event_not_found', 404));

    const outcome = await store.reprocess('missing');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('openapiInvoice.error.webhook_event_not_found');
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { OpenApiInvoiceApiService } from '@core';

describe('OpenApiInvoiceApiService', () => {
  let service: OpenApiInvoiceApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/openapi-invoice`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OpenApiInvoiceApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OpenApiInvoiceApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  it('reads and saves the settings', () => {
    service.getSettings().subscribe();
    httpTesting.expectOne({ method: 'GET', url: `${base}/settings` }).flush({ data: {} });

    service.saveSettings({ is_enabled: true, api_token: 'tok_1234567890' }).subscribe();
    const save = httpTesting.expectOne({ method: 'PUT', url: `${base}/settings` });
    expect(save.request.body).toEqual({ is_enabled: true, api_token: 'tok_1234567890' });
    save.flush({ data: {} });
  });

  it('tests the connection and rotates the webhook secret with POSTs', () => {
    service.testConnection().subscribe();
    httpTesting
      .expectOne({ method: 'POST', url: `${base}/settings/test-connection` })
      .flush({ data: {} });

    service.rotateWebhookSecret().subscribe();
    httpTesting
      .expectOne({ method: 'POST', url: `${base}/settings/rotate-webhook-secret` })
      .flush({ data: {} });
  });

  it('manages the company configurations', () => {
    service.listConfigurations('FR').subscribe();
    httpTesting
      .expectOne(
        (r) =>
          r.method === 'GET' &&
          r.url === `${base}/configurations` &&
          r.params.get('country') === 'FR',
      )
      .flush({ data: [] });

    service.registerCallbacks('c-1').subscribe();
    httpTesting
      .expectOne({ method: 'POST', url: `${base}/configurations/c-1/callbacks` })
      .flush({ data: {} });

    service.deleteConfiguration('c-1').subscribe();
    httpTesting
      .expectOne({ method: 'DELETE', url: `${base}/configurations/c-1` })
      .flush({ data: null });

    service.getAnnuaire('c-1').subscribe();
    httpTesting
      .expectOne({ method: 'GET', url: `${base}/configurations/c-1/annuaire` })
      .flush({ data: {} });
  });

  it('validates and sends an Italian invoice and queues the other countries', () => {
    service.validateXml('<xml/>').subscribe();
    const validate = httpTesting.expectOne({ method: 'POST', url: `${base}/invoices/validate` });
    expect(validate.request.body).toEqual({ xml: '<xml/>' });
    validate.flush({ data: {} });

    service.sendItalianInvoice({ xml: '<xml/>', send_now: true }).subscribe();
    const italian = httpTesting.expectOne({ method: 'POST', url: `${base}/invoices/italian` });
    expect(italian.request.body).toMatchObject({ send_now: true });
    italian.flush({ data: {} });

    service.retryInvoice('i-1').subscribe();
    httpTesting
      .expectOne({ method: 'POST', url: `${base}/invoices/i-1/retry` })
      .flush({ data: {} });
  });

  it('filters the invoice list through query parameters', () => {
    service.listInvoices({ country: 'IT', state: 'SENT', page: 2 }).subscribe();

    const request = httpTesting.expectOne(
      (r) => r.method === 'GET' && r.url === `${base}/invoices`,
    );
    expect(request.request.params.get('country')).toBe('IT');
    expect(request.request.params.get('state')).toBe('SENT');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ data: [] });
  });

  it('filters the API log by success and the callbacks by status', () => {
    service.listApiLogs(false, 3).subscribe();
    const logs = httpTesting.expectOne((r) => r.method === 'GET' && r.url === `${base}/api-logs`);
    expect(logs.request.params.get('success')).toBe('0');
    expect(logs.request.params.get('page')).toBe('3');
    logs.flush({ data: [] });

    service.listWebhookEvents('failed').subscribe();
    const events = httpTesting.expectOne(
      (r) => r.method === 'GET' && r.url === `${base}/webhook-events`,
    );
    expect(events.request.params.get('status')).toBe('failed');
    events.flush({ data: [] });

    service.reprocessWebhookEvent('e-1').subscribe();
    httpTesting
      .expectOne({ method: 'POST', url: `${base}/webhook-events/e-1/reprocess` })
      .flush({ data: {} });
  });
});

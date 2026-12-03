import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PublicAdministrationApiService } from './public-administration-api.service';

describe('PublicAdministrationApiService', () => {
  let service: PublicAdministrationApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/public-administration`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PublicAdministrationApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PublicAdministrationApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    [
      'lookupIpa',
      'GET',
      'ipa/lookup?code=UF1234&refresh=1',
      () => service.lookupIpa('UF1234', true),
    ],
    [
      'lookupIpa without refresh',
      'GET',
      'ipa/lookup?code=UF1234',
      () => service.lookupIpa('UF1234'),
    ],
    ['searchIpa', 'GET', 'ipa/search?q=asl&limit=10', () => service.searchIpa('asl')],
    ['verifyContactIpa', 'POST', 'contacts/c1/verify-ipa', () => service.verifyContactIpa('c1')],
    ['validateInvoice', 'GET', 'invoices/i1/validation', () => service.validateInvoice('i1')],
    [
      'previewSplitPayment',
      'POST',
      'split-payment/preview',
      () =>
        service.previewSplitPayment({
          contact_id: 'c1',
          total_gross: '1',
          total_tax: '0',
          items: [],
        }),
    ],
    ['getNsoSummary', 'GET', 'nso/summary', () => service.getNsoSummary()],
    [
      'listNsoOrders',
      'GET',
      'nso/orders?status=received&q=asl',
      () => service.listNsoOrders({ status: 'received', q: 'asl' }),
    ],
    ['getNsoOrder', 'GET', 'nso/orders/o1', () => service.getNsoOrder('o1')],
    [
      'importNsoOrder xml',
      'POST',
      'nso/orders/import',
      () => service.importNsoOrder({ xml: '<Order/>', cycle: 'simple' }),
    ],
    [
      'resolveNsoOrder',
      'POST',
      'nso/orders/o1/resolve',
      () => service.resolveNsoOrder('o1', { lines: { '1': 'p1' } }),
    ],
    [
      'respondNsoOrder',
      'POST',
      'nso/orders/o1/respond',
      () => service.respondNsoOrder('o1', { action: 'accept' }),
    ],
    ['invoiceNsoOrder', 'POST', 'nso/orders/o1/invoice', () => service.invoiceNsoOrder('o1')],
  ];

  it.each(cases)('%s calls the endpoint', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.urlWithParams === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('imports pasted XML as JSON and a file as multipart', () => {
    service.importNsoOrder({ xml: '<Order/>', cycle: 'complete' }).subscribe();
    const json = httpTesting.expectOne(`${base}/nso/orders/import`);
    expect(json.request.body).toEqual({ xml: '<Order/>', cycle: 'complete' });
    json.flush({ success: true, message: 'ok', data: null });

    const file = new File(['<Order/>'], 'order.xml', { type: 'text/xml' });
    service.importNsoOrder({ file, cycle: 'simple' }).subscribe();
    const multipart = httpTesting.expectOne(`${base}/nso/orders/import`);
    const body = multipart.request.body as FormData;
    expect(body.get('file')).toBeInstanceOf(File);
    expect(body.get('cycle')).toBe('simple');
    multipart.flush({ success: true, message: 'ok', data: null });
  });

  it('uploads the IPA registry file as multipart', () => {
    service.importIpaRegistry(new File(['x'], 'ipa.csv')).subscribe();

    const request = httpTesting.expectOne(`${base}/ipa/import`);
    expect((request.request.body as FormData).get('file')).toBeInstanceOf(File);
    request.flush({ success: true, message: 'ok', data: {} });
  });
});

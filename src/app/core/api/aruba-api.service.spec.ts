import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArubaApiService } from './aruba-api.service';

describe('ArubaApiService', () => {
  let service: ArubaApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/aruba`;
  const settings = `${environment.apiBaseUrl}/settings/aruba`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ArubaApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ArubaApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getConfiguration', 'GET', settings, () => service.getConfiguration()],
    ['testConnection', 'POST', `${settings}/test-connection`, () => service.testConnection()],
    [
      'rotateWebhookSecret',
      'POST',
      `${settings}/webhook-secret/rotate`,
      () => service.rotateWebhookSecret(),
    ],
    ['syncMulticedenti', 'POST', `${settings}/multicedenti/sync`, () => service.syncMulticedenti()],
    [
      'multicedentiReport',
      'POST',
      `${settings}/multicedenti/report`,
      () => service.multicedentiReport(),
    ],
    ['summary', 'GET', `${base}/summary`, () => service.summary()],
    ['sync', 'POST', `${base}/sync`, () => service.sync()],
    ['getInvoice out', 'GET', `${base}/invoices-out/i1`, () => service.getInvoice('out', 'i1')],
    ['getInvoice in', 'GET', `${base}/invoices-in/i1`, () => service.getInvoice('in', 'i1')],
    [
      'invoiceNotifications',
      'GET',
      `${base}/invoices-in/i1/notifications`,
      () => service.invoiceNotifications('in', 'i1'),
    ],
    ['simulatorTypes', 'GET', `${base}/simulator/types`, () => service.simulatorTypes()],
    ['xml', 'GET', `${base}/invoices-in/i1/xml`, () => service.xml('in', 'i1')],
    ['zip', 'GET', `${base}/invoices-out/i1/zip`, () => service.zip('out', 'i1')],
    ['pdd', 'GET', `${base}/invoices-out/i1/pdd`, () => service.pdd('out', 'i1')],
    ['refreshEsito', 'POST', `${base}/esiti/e1/refresh`, () => service.refreshEsito('e1')],
    ['getDownload', 'GET', `${base}/downloads/d1`, () => service.getDownload('d1')],
    ['downloadFile', 'GET', `${base}/downloads/d1/file`, () => service.downloadFile('d1')],
    [
      'financialCommunicationPdd',
      'GET',
      `${base}/financial-communications/c1/pdd`,
      () => service.financialCommunicationPdd('c1'),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, url, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === url);
    expect(request.request.method).toBe(method);
    request.flush(request.request.responseType === 'blob' ? new Blob(['']) : {});
  });

  it('saves the configuration with PUT', () => {
    service.saveConfiguration({ environment: 'demo', auto_sign: true } as never).subscribe();

    const request = httpTesting.expectOne(settings);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ environment: 'demo' });
    request.flush(request.request.responseType === 'blob' ? new Blob(['']) : {});
  });

  it('sends an invoice through Aruba, optionally queued', () => {
    service.sendInvoice('inv-1', true).subscribe();

    const request = httpTesting.expectOne(`${base}/invoices/inv-1/send`);
    expect(request.request.method).toBe('POST');
    expect(JSON.stringify(request.request.body)).toContain('queue');
    request.flush(request.request.responseType === 'blob' ? new Blob(['']) : {});
  });

  it('sends the buyer outcome of a received invoice', () => {
    service.sendEsito('i1', 'EC02', 'Wrong amount').subscribe();

    const request = httpTesting.expectOne(`${base}/invoices-in/i1/esito`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ esito: 'EC02' });
    request.flush(request.request.responseType === 'blob' ? new Blob(['']) : {});
  });
});

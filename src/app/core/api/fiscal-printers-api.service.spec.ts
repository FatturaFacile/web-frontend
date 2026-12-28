import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FiscalPrintersApiService } from './fiscal-printers-api.service';

describe('FiscalPrintersApiService', () => {
  let service: FiscalPrintersApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/fiscal-printers`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FiscalPrintersApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FiscalPrintersApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const device = {
    name: 'Cassa',
    country_code: 'IT',
    driver_protocol: 'EpsonFiscalXml',
    store_warehouse_id: null,
    pos_terminal_id: null,
    matricola_rt: '99IEC000123',
    ip_address_or_serial_port: '10.0.0.5',
    port: 80,
    timeout_ms: 5000,
    uid_mwst: null,
    vat_department_mapping: {},
    payment_terminal_config: null,
  } as const;

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getOptions', 'GET', 'options', () => service.getOptions()],
    ['listDevices', 'GET', 'devices', () => service.listDevices({ country_code: 'CH', q: 'zh' })],
    ['getDevice', 'GET', 'devices/d1', () => service.getDevice('d1')],
    ['createDevice', 'POST', 'devices', () => service.saveDevice({ ...device })],
    ['updateDevice', 'PUT', 'devices/d1', () => service.saveDevice({ ...device }, 'd1')],
    ['deleteDevice', 'DELETE', 'devices/d1', () => service.deleteDevice('d1')],
    ['testConnection', 'POST', 'devices/d1/test-connection', () => service.testConnection('d1')],
    ['getDeviceStatus', 'GET', 'devices/d1/status', () => service.getDeviceStatus('d1')],
    [
      'executeZClosure',
      'POST',
      'devices/d1/z-closure',
      () => service.executeZClosure('d1', '2027-01-18'),
    ],
    [
      'previewReceipt',
      'POST',
      'receipts/preview',
      () => service.previewReceipt({ fiscal_device_id: 'd1' }),
    ],
    [
      'emitReceipt',
      'POST',
      'receipts',
      () => service.emitReceipt({ fiscal_device_id: 'd1', pos_order_id: 's1' }),
    ],
    [
      'listReceipts',
      'GET',
      'receipts',
      () => service.listReceipts({ document_type: 'VoidReceipt' }),
    ],
    ['getReceipt', 'GET', 'receipts/r1', () => service.getReceipt('r1')],
    [
      'voidReceipt',
      'POST',
      'receipts/r1/void',
      () => service.voidReceipt('r1', { reason: 'typo' }),
    ],
    ['confirmReceipt', 'POST', 'receipts/r1/confirm', () => service.confirmReceipt('r1', '<ok/>')],
    ['returnReceipt', 'POST', 'receipts/r1/return', () => service.returnReceipt('r1')],
    [
      'listClosures',
      'GET',
      'closures',
      () => service.listClosures({ transmission_status: 'Pending' }),
    ],
    ['getClosure', 'GET', 'closures/c1', () => service.getClosure('c1')],
    ['downloadClosureXml', 'GET', 'closures/c1/xml', () => service.downloadClosureXml('c1')],
    [
      'retryTransmission',
      'POST',
      'closures/c1/retry-transmission',
      () => service.retryTransmission('c1'),
    ],
    [
      'initiateTerminalTransaction',
      'POST',
      'payment-terminal-transactions',
      () =>
        service.initiateTerminalTransaction({
          fiscal_device_id: 'd1',
          amount: 12.2,
          currency: 'CHF',
        }),
    ],
    [
      'getTerminalTransaction',
      'GET',
      'payment-terminal-transactions/t1',
      () => service.getTerminalTransaction('t1'),
    ],
    [
      'cancelTerminalTransaction',
      'POST',
      'payment-terminal-transactions/t1/cancel',
      () => service.cancelTerminalTransaction('t1'),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);

    expect(request.request.method).toBe(method);
    request.flush(
      request.request.responseType === 'blob'
        ? new Blob([''])
        : { success: true, message: 'ok', data: {} },
    );
  });

  it('sends the list filters as query parameters and skips the empty ones', () => {
    service.listDevices({ country_code: 'CH', q: '', status: '' }).subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/devices`);

    expect(request.request.params.get('country_code')).toBe('CH');
    expect(request.request.params.has('q')).toBe(false);
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the closure date only when given and downloads the XML as a blob', () => {
    service.executeZClosure('d1').subscribe();
    const noDate = httpTesting.expectOne(`${base}/devices/d1/z-closure`);
    expect(noDate.request.body).toEqual({});
    noDate.flush({ success: true, message: 'ok', data: {} });

    service.executeZClosure('d1', '2027-01-18').subscribe();
    const withDate = httpTesting.expectOne(`${base}/devices/d1/z-closure`);
    expect(withDate.request.body).toEqual({ closure_date: '2027-01-18' });
    withDate.flush({ success: true, message: 'ok', data: {} });

    service.downloadClosureXml('c1').subscribe();
    const download = httpTesting.expectOne(`${base}/closures/c1/xml`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['<z/>']));
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PagoPaEbillApiService } from './pagopa-ebill-api.service';

describe('PagoPaEbillApiService', () => {
  let service: PagoPaEbillApiService;
  let httpTesting: HttpTestingController;
  const pagopa = `${environment.apiBaseUrl}/fiscal/pagopa`;
  const ebill = `${environment.apiBaseUrl}/fiscal/ebill`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PagoPaEbillApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PagoPaEbillApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const config = {
    company_id: 'c1',
    creditor_fiscal_code: '80012345678',
    creditor_name: 'Comune di Test',
    station_id: '80012345678_01',
    intermediary_id: '80012345678',
    application_code: '02',
    aux_digit: '3' as const,
    transport: 'rest' as const,
    provider: 'sandbox' as const,
    split_rules: [],
    is_active: true,
  };
  const biller = {
    company_id: 'c1',
    biller_id: '41100000000',
    biller_name: 'Muster SA',
    network_partner: 'six_paynet' as const,
    provider: 'sandbox_simulator' as const,
    standing_approval_enabled: false,
    fallback_channel: 'email_qr_bill' as const,
    fallback_delay_hours: 48,
    active: true,
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['pagopa dictionary', 'GET', `${pagopa}/dictionary`, () => service.getPagoPaDictionary()],
    ['list configs', 'GET', `${pagopa}/configs`, () => service.listConfigs()],
    ['create config', 'POST', `${pagopa}/configs`, () => service.saveConfig(config)],
    ['update config', 'PUT', `${pagopa}/configs/k1`, () => service.saveConfig(config, 'k1')],
    ['delete config', 'DELETE', `${pagopa}/configs/k1`, () => service.deleteConfig('k1')],
    ['test config', 'POST', `${pagopa}/configs/k1/test-connection`, () => service.testConfig('k1')],
    ['debt position', 'GET', `${pagopa}/debt-positions/d1`, () => service.getDebtPosition('d1')],
    [
      'publish batch',
      'POST',
      `${pagopa}/debt-positions/publish-batch`,
      () => service.publishBatch({ config_id: 'k1', ids: ['d1'] }),
    ],
    ['cancel', 'POST', `${pagopa}/debt-positions/d1/cancel`, () => service.cancelDebtPosition('d1')],
    ['notify app io', 'POST', `${pagopa}/debt-positions/d1/notify-app-io`, () => service.notifyAppIo('d1')],
    ['notice', 'GET', `${pagopa}/debt-positions/d1/notice`, () => service.downloadNotice('d1')],
    [
      'by invoice',
      'GET',
      `${pagopa}/debt-positions/by-invoice/i1`,
      () => service.getDebtPositionByInvoice('i1'),
    ],
    ['export', 'GET', `${pagopa}/debt-positions/export`, () => service.exportDebtPositions()],
    [
      'ingest receipt',
      'POST',
      `${pagopa}/rt-receipts`,
      () => service.ingestReceipt({ payload: '<rt/>', format: 'xml' }),
    ],
    [
      'import flow',
      'POST',
      `${pagopa}/fdr-flows/import`,
      () => service.importFlow({ payload: '{}', format: 'json' }),
    ],
    ['reconcile flow', 'POST', `${pagopa}/fdr-flows/f1/reconcile`, () => service.reconcileFlow('f1', 'l1')],
    ['board', 'GET', `${pagopa}/reconciliation/board`, () => service.getBoard({ config_id: 'k1' })],
    [
      'manual reconcile',
      'POST',
      `${pagopa}/reconciliation/manual`,
      () => service.reconcileManually({ fdr_flow_id: 'f1', bank_statement_line_id: 'l1' }),
    ],
    ['ebill dictionary', 'GET', `${ebill}/dictionary`, () => service.getEbillDictionary()],
    ['list billers', 'GET', `${ebill}/billers`, () => service.listBillers()],
    ['create biller', 'POST', `${ebill}/billers`, () => service.saveBiller(biller)],
    ['update biller', 'PUT', `${ebill}/billers/b1`, () => service.saveBiller(biller, 'b1')],
    ['delete biller', 'DELETE', `${ebill}/billers/b1`, () => service.deleteBiller('b1')],
    ['test biller', 'POST', `${ebill}/billers/b1/test-connection`, () => service.testBiller('b1')],
    [
      'lookup',
      'POST',
      `${ebill}/recipients/lookup`,
      () => service.lookupRecipient({ biller_profile_id: 'b1', email: 'a@b.ch' }),
    ],
    ['by customer', 'GET', `${ebill}/recipients/by-customer/c1`, () => service.getRecipientsOfCustomer('c1')],
    [
      'dispatch',
      'POST',
      `${ebill}/transmissions/dispatch`,
      () => service.dispatch({ invoice_id: 'i1', force_fallback: true }),
    ],
    ['fallback', 'POST', `${ebill}/transmissions/t1/fallback`, () => service.triggerFallback('t1')],
    ['redispatch', 'POST', `${ebill}/transmissions/t1/redispatch`, () => service.redispatch('t1')],
    ['sync', 'POST', `${ebill}/transmissions/sync`, () => service.syncTransmissions()],
    [
      'transmission by invoice',
      'GET',
      `${ebill}/transmissions/by-invoice/i1`,
      () => service.getTransmissionByInvoice('i1'),
    ],
  ];

  it.each(cases)('%s calls the endpoint', (_name, method, url, call) => {
    call().subscribe();
    const request = httpTesting.expectOne((req) => req.url === url);
    expect(request.request.method).toBe(method);
    request.flush(
      request.request.responseType === 'blob'
        ? new Blob()
        : { success: true, message: 'ok', data: null },
    );
  });

  it('reads the notice and the export as blobs', () => {
    service.downloadNotice('d1').subscribe();
    const request = httpTesting.expectOne(`${pagopa}/debt-positions/d1/notice`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['%PDF']));
  });

  it('drops empty filters from the list requests', () => {
    service.listDebtPositions({ search: '', payment_status: 'unpaid', page: 2 }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${pagopa}/debt-positions`);
    expect(request.request.params.has('search')).toBe(false);
    expect(request.request.params.get('payment_status')).toBe('unpaid');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the bank line of the flow reconciliation', () => {
    service.reconcileFlow('f1', 'l1').subscribe();
    const request = httpTesting.expectOne(`${pagopa}/fdr-flows/f1/reconcile`);
    expect(request.request.body).toEqual({ bank_statement_line_id: 'l1' });
    request.flush({ success: true, message: 'ok', data: null });
  });
});

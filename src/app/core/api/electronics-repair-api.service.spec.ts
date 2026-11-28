import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ElectronicsRepairApiService } from './electronics-repair-api.service';

describe('ElectronicsRepairApiService', () => {
  let service: ElectronicsRepairApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/erepair`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ElectronicsRepairApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ElectronicsRepairApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  /** Subscribes, answers the one request the call makes and returns it for the assertions. */
  function expectCall<T>(call: Observable<T>, method: string, url: string, body: object | null = null) {
    call.subscribe();
    const request = httpTesting.expectOne(url);
    expect(request.request.method).toBe(method);
    request.flush(body);
    return request.request;
  }

  it('reads the figures, the reference lists and the IMEI lookup', () => {
    expectCall(service.getStats(), 'GET', `${base}/dashboard/stats`);
    expectCall(service.getReference(), 'GET', `${base}/reference`);

    service.lookup('490154203237518').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/lookup`);
    expect(request.request.params.get('imei')).toBe('490154203237518');
    request.flush({});
  });

  it('lists the tickets with filters and reads the board', () => {
    service.listTickets({ status: 'in_progress', express: true }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/tickets`);
    expect(request.request.params.get('status')).toBe('in_progress');
    expect(request.request.params.get('express')).toBe('true');
    request.flush({});

    expectCall(service.getBoard(), 'GET', `${base}/board`);
    expectCall(service.getTicket('t1'), 'GET', `${base}/tickets/t1`);
  });

  it('posts the intake, the move, the completion and the delivery', () => {
    const intake = { customer_name: 'A', imei_or_serial: '1', signature_image: 'data:image/png;base64,AA' };
    expect(expectCall(service.createTicket(intake), 'POST', `${base}/tickets`).body).toEqual(intake);
    expect(expectCall(service.moveTicket('t1', 'in_progress'), 'POST', `${base}/tickets/t1/move`).body).toEqual({ status: 'in_progress' });
    expect(expectCall(service.completeTicket('t1', { results: {}, override_reason: 'm' }), 'POST', `${base}/tickets/t1/complete`).body).toEqual({ results: {}, override_reason: 'm' });
    expect(expectCall(service.deliverTicket('t1'), 'POST', `${base}/tickets/t1/deliver`).body).toEqual({ invoice_id: null });
    expect(expectCall(service.deliverTicket('t1', 'inv'), 'POST', `${base}/tickets/t1/deliver`).body).toEqual({ invoice_id: 'inv' });
  });

  it('sends the microscope quote as a multipart form with the photo', () => {
    const photo = new File(['x'], 'board.jpg', { type: 'image/jpeg' });

    const request = expectCall(service.sendQuote('t1', { photo, quote_delta: 35, finding: 'torn FPC', channel: 'whatsapp' }), 'POST', `${base}/tickets/t1/quote-updates`);

    expect(request.body).toBeInstanceOf(FormData);
    const form = request.body as FormData;
    expect(form.get('quote_delta')).toBe('35');
    expect(form.get('finding')).toBe('torn FPC');
    expect(form.get('channel')).toBe('whatsapp');
    expect(form.get('photo')).toBeInstanceOf(File);
  });

  it('reveals the credentials with a POST (never cached) and reads the audit trail', () => {
    expect(expectCall(service.revealCredentials('t1'), 'POST', `${base}/tickets/t1/credentials/reveal`).body).toEqual({});
    expectCall(service.getWipeLogs('t1'), 'GET', `${base}/tickets/t1/wipe-logs`);
    expectCall(service.getLabels('t1'), 'GET', `${base}/tickets/t1/labels`);
  });

  it('manages the loaner assignment', () => {
    expect(expectCall(service.assignLoaner('t1', 'l1'), 'POST', `${base}/tickets/t1/loaner`).body).toEqual({ loaner_device_id: 'l1' });
    expectCall(service.returnLoaner('t1'), 'POST', `${base}/tickets/t1/loaner/return`);
  });

  it('handles the parts and the RMA claims', () => {
    const variant = { sku: 'S', part_name: 'P', device_model: 'M', quality_tier: 'SoftOLED' as const, retail_price: 1, b2b_price: 1 };
    expectCall(service.saveVariant(variant), 'POST', `${base}/parts`);
    expectCall(service.saveVariant(variant, 'v1'), 'PUT', `${base}/parts/v1`);
    expect(expectCall(service.adjustStock('v1', -2), 'POST', `${base}/parts/v1/stock`).body).toEqual({ delta: -2 });
    expect(expectCall(service.fitPart('t1', { barcode: '123' }), 'POST', `${base}/tickets/t1/parts`).body).toEqual({ barcode: '123' });
    expectCall(service.removePart('p1'), 'DELETE', `${base}/ticket-parts/p1`);
    expect(expectCall(service.flagDefective('p1', 'dead'), 'POST', `${base}/ticket-parts/p1/defective`).body).toEqual({ note: 'dead' });
    expect(expectCall(service.updateClaim('c1', { status: 'SHIPPED' }), 'PUT', `${base}/rma-claims/c1`).body).toEqual({ status: 'SHIPPED' });

    service.listVariants({ quality_tier: 'SoftOLED', low_stock: true }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/parts`);
    expect(list.request.params.get('quality_tier')).toBe('SoftOLED');
    list.flush({});
    service.listClaims().subscribe();
    httpTesting.expectOne((req) => req.url === `${base}/rma-claims`).flush({});
  });

  it('manages the fleet of loaners and the partner shops', () => {
    expectCall(service.listLoaners(), 'GET', `${base}/loaners`);
    expectCall(service.saveLoaner({ label: 'L', imei_or_serial: 'S' }), 'POST', `${base}/loaners`);
    expectCall(service.saveLoaner({ label: 'L', imei_or_serial: 'S' }, 'l1'), 'PUT', `${base}/loaners/l1`);
    expectCall(service.deleteLoaner('l1'), 'DELETE', `${base}/loaners/l1`);

    service.listDealers().subscribe();
    httpTesting.expectOne((req) => req.url === `${base}/dealers`).flush({});
    expectCall(service.saveDealer({ name: 'Shop' }), 'POST', `${base}/dealers`);
    expectCall(service.saveDealer({ name: 'Shop' }, 'd1'), 'PUT', `${base}/dealers/d1`);
    expectCall(service.deleteDealer('d1'), 'DELETE', `${base}/dealers/d1`);
    expect(expectCall(service.submitDealerOrder('d1', { service_type: 'CPU_REBALLING', device_label: 'b' }), 'POST', `${base}/dealers/d1/orders`).body).toEqual({ service_type: 'CPU_REBALLING', device_label: 'b' });
    expect(expectCall(service.setDealerOrderStatus('o1', 'COMPLETED'), 'PUT', `${base}/dealer-orders/o1/status`).body).toEqual({ status: 'COMPLETED' });
  });

  it('reads and closes the monthly billing', () => {
    service.getBilling('2028-02', 'd1').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/dealer-billing`);
    expect(request.request.params.get('month')).toBe('2028-02');
    expect(request.request.params.get('dealer_id')).toBe('d1');
    request.flush({});

    expect(expectCall(service.closeBilling('d1', '2028-02'), 'POST', `${base}/dealer-billing/close`).body).toEqual({ dealer_id: 'd1', month: '2028-02' });
  });

  it('works the unclaimed devices and the buyback, downloading the deed as a blob', () => {
    expectCall(service.listUnclaimed(), 'GET', `${base}/unclaimed`);
    expectCall(service.runReminders(), 'POST', `${base}/unclaimed/reminders/run`);
    service.listBuybacks().subscribe();
    httpTesting.expectOne((req) => req.url === `${base}/buybacks`).flush({});
    expectCall(service.recordBuyback({ seller_name: 'A', imei_or_serial: '1', purchase_price: 10 }), 'POST', `${base}/buybacks`);

    service.downloadDeed('b1').subscribe();
    const deed = httpTesting.expectOne(`${base}/buybacks/b1/deed`);
    expect(deed.request.responseType).toBe('blob');
    deed.flush(new Blob(['%PDF']));
  });

  it('calls the public pages on their own paths and builds the photo address', () => {
    expectCall(service.getPublicTicket('tok'), 'GET', `${base}/public/tickets/tok`);
    expectCall(service.getPublicQuote('q'), 'GET', `${base}/public/quotes/q`);
    expectCall(service.answerPublicQuote('q', true), 'POST', `${base}/public/quotes/q/approve`);
    expectCall(service.answerPublicQuote('q', false), 'POST', `${base}/public/quotes/q/reject`);
    expect(service.publicQuotePhotoUrl('q')).toBe(`${base}/public/quotes/q/photo`);
  });
});

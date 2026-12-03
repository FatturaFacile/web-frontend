import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SupplierPortalAreaApiService } from './supplier-portal-area-api.service';

describe('SupplierPortalAreaApiService', () => {
  let service: SupplierPortalAreaApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/supplier-self-service`;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [SupplierPortalAreaApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SupplierPortalAreaApiService);
    httpMock = TestBed.inject(HttpTestingController);
    service.setToken('tok');
  });

  afterEach(() => httpMock.verify());

  it('exchanges a magic link without a token header and keeps the session token', () => {
    service.setToken(null);
    service.exchangeMagicLink('link').subscribe();
    const req = httpMock.expectOne(`${base}/auth/exchange`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'link' });
    expect(req.request.headers.has('X-Supplier-Token')).toBe(false);
    req.flush({ data: { token: 'session', expires_at: 'x', purpose: 'login', subject_type: null, subject_id: null, supplier: { id: 's', company_name: 'ACME' } } });
    expect(service.token()).toBe('session');
    expect(sessionStorage.getItem('supplier-portal-area-token')).toBe('session');
  });

  it('sends the session token in the X-Supplier-Token header on reads', () => {
    const reads: [() => unknown, string][] = [
      [() => service.getDashboard().subscribe(), '/dashboard'],
      [() => service.getCompliance().subscribe(), '/compliance'],
      [() => service.getProfile().subscribe(), '/profile'],
      [() => service.getProfileChanges().subscribe(), '/profile-changes'],
      [() => service.getActivity().subscribe(), '/activity'],
      [() => service.getAmendments('p1').subscribe(), '/purchase-orders/p1/amendments'],
      [() => service.getAsns().subscribe(), '/asns'],
      [() => service.getAsn('a1').subscribe(), '/asns/a1'],
      [() => service.getInvoice('i1').subscribe(), '/invoices/i1'],
      [() => service.getRfqAttachments('r1').subscribe(), '/rfqs/r1/attachments'],
    ];
    for (const [call, path] of reads) {
      call();
      const req = httpMock.expectOne(`${base}${path}`);
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('X-Supplier-Token')).toBe('tok');
      req.flush({ data: [] });
    }
  });

  it('downloads a tender document as a blob', () => {
    service.downloadRfqAttachment('r1', 'f1').subscribe();
    const req = httpMock.expectOne(`${base}/rfqs/r1/attachments/f1/download`);
    expect(req.request.responseType).toBe('blob');
    expect(req.request.headers.get('X-Supplier-Token')).toBe('tok');
    req.flush(new Blob(['x']));
  });

  it('accepts an order with an optional confirmation number and proposes and withdraws amendments', () => {
    service.acceptPurchaseOrder('p1', 'CONF-1').subscribe();
    expect(httpMock.expectOne(`${base}/purchase-orders/p1/accept`).request.body).toEqual({ confirmation_number: 'CONF-1' });

    service.acceptPurchaseOrder('p1').subscribe();
    expect(httpMock.expectOne(`${base}/purchase-orders/p1/accept`).request.body).toEqual({});

    const payload = { reason: 'price' as const, lines: [{ purchase_order_line_id: 'l1', proposed_unit_price: 9 }] };
    service.requestAmendment('p1', payload).subscribe();
    expect(httpMock.expectOne(`${base}/purchase-orders/p1/amendments`).request.body).toEqual(payload);

    service.withdrawAmendment('m1').subscribe();
    expect(httpMock.expectOne(`${base}/amendments/m1/withdraw`).request.method).toBe('POST');
  });

  it('posts the quote as multipart with the lines as JSON text', () => {
    const file = new File(['x'], 'offer.pdf');
    service.submitBid('r1', { action: 'submit', currency_code: 'EUR', valid_until: null, lines: [{ rfq_line_id: 'l1', unit_price: 3, minimum_order_quantity: 10 }], quote_attachment: file }).subscribe();
    const req = httpMock.expectOne(`${base}/rfqs/r1/bid`);
    const form = req.request.body as FormData;
    expect(form.get('action')).toBe('submit');
    expect(form.get('currency_code')).toBe('EUR');
    expect(form.has('valid_until')).toBe(false);
    expect(JSON.parse(String(form.get('lines')))).toEqual([{ rfq_line_id: 'l1', unit_price: 3, minimum_order_quantity: 10 }]);
    expect(form.get('quote_attachment')).toBeInstanceOf(File);
  });

  it('posts a shipping notice as multipart with orders and lines as JSON text, then submits and cancels', () => {
    service
      .createAsn({ submit: true, purchase_order_ids: ['p1'], carrier_name: 'DHL', estimated_arrival_date: '2027-02-01', lines: [{ purchase_order_line_id: 'l1', quantity_shipped: 5, batch_number: 'B1', expiry_date: '2028-01-01' }], delivery_note: new File(['x'], 'dn.pdf') })
      .subscribe();
    const form = httpMock.expectOne(`${base}/asns`).request.body as FormData;
    expect(form.get('submit')).toBe('1');
    expect(JSON.parse(String(form.get('purchase_order_ids')))).toEqual(['p1']);
    expect(JSON.parse(String(form.get('lines')))[0]).toMatchObject({ batch_number: 'B1', expiry_date: '2028-01-01' });
    expect(form.get('carrier_name')).toBe('DHL');
    expect(form.get('delivery_note')).toBeInstanceOf(File);

    service.submitAsn('a1').subscribe();
    expect(httpMock.expectOne(`${base}/asns/a1/submit`).request.method).toBe('POST');
    service.cancelAsn('a1').subscribe();
    expect(httpMock.expectOne(`${base}/asns/a1/cancel`).request.method).toBe('POST');
  });

  it('posts an invoice, a document, a profile change and a bank change', () => {
    service.submitInvoice({ file: new File(['x'], 'inv.xml'), invoice_number: 'F1', date: '2027-01-02', total_amount: 122, purchase_order_id: 'p1' }).subscribe();
    const invoice = httpMock.expectOne(`${base}/invoices`).request.body as FormData;
    expect(invoice.get('invoice_number')).toBe('F1');
    expect(invoice.get('total_amount')).toBe('122');
    expect(invoice.get('purchase_order_id')).toBe('p1');
    expect(invoice.has('asn_id')).toBe(false);

    service.uploadDocument({ requirement_id: 'q1', file: new File(['x'], 'iso.pdf'), reference: 'ISO-1', expires_at: '2028-01-01' }).subscribe();
    const document = httpMock.expectOne(`${base}/documents`).request.body as FormData;
    expect(document.get('reference')).toBe('ISO-1');
    expect(document.has('issued_at')).toBe(false);

    service.requestProfileChange({ phone: '+39 02 1' }).subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes`).request.body).toEqual({ phone: '+39 02 1' });
    service.requestBankChange({ account_holder: 'A', iban: 'IT60' }).subscribe();
    expect(httpMock.expectOne(`${base}/bank-changes`).request.method).toBe('POST');
  });

  it('forgets the token on logout', () => {
    service.logout().subscribe();
    httpMock.expectOne(`${base}/logout`).flush({ logged_out: true });
    expect(service.token()).toBeNull();
    expect(sessionStorage.getItem('supplier-portal-area-token')).toBeNull();
  });
});

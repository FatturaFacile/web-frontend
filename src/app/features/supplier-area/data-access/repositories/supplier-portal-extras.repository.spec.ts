import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isMagicSecondFactor } from '../../domain/portal-extras.model';
import { SUPPLIER_TEST_BASE, useTestApiBase } from '../../testing/supplier-area-fixtures';
import { SupplierPortalExtrasRepository, toFormData } from './supplier-portal-extras.repository';

describe('SupplierPortalExtrasRepository', () => {
  let repository: SupplierPortalExtrasRepository;
  let http: HttpTestingController;
  let restore: () => void;

  beforeEach(() => {
    restore = useTestApiBase();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), SupplierPortalExtrasRepository] });
    repository = TestBed.inject(SupplierPortalExtrasRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    restore();
  });

  it('exchanges a magic link and unwraps the session', () => {
    let token = '';
    repository.exchange('a'.repeat(64)).subscribe((exchange) => (token = isMagicSecondFactor(exchange) ? '' : exchange.token));
    const req = http.expectOne(`${SUPPLIER_TEST_BASE}/auth/exchange`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ token: 'a'.repeat(64) });
    req.flush({ data: { token: 'session', expires_at: '2030-01-01T00:00:00Z', purpose: 'login', subject_type: null, subject_id: null, supplier: { id: 's1', company_name: 'ACME' } } });
    expect(token).toBe('session');
  });

  it('reads the dashboard, the compliance matrix, the profile and the activity', () => {
    repository.dashboard().subscribe();
    http.expectOne(`${SUPPLIER_TEST_BASE}/dashboard`).flush({ data: {} });
    repository.compliance().subscribe();
    http.expectOne(`${SUPPLIER_TEST_BASE}/compliance`).flush({ data: [] });
    repository.profile().subscribe();
    http.expectOne(`${SUPPLIER_TEST_BASE}/profile`).flush({ data: {} });
    repository.activity().subscribe();
    http.expectOne(`${SUPPLIER_TEST_BASE}/activity`).flush({ data: [] });
  });

  it('sends an invoice as multipart, without the empty fields', () => {
    const file = new File(['%PDF'], 'f.pdf', { type: 'application/pdf' });
    repository
      .submitInvoice({ file, invoice_number: 'F-1', date: '2030-01-02', due_date: null, total_net: null, total_tax: null, total_amount: '122.00', currency: null, purchase_order_id: null, notes: null })
      .subscribe();
    const req = http.expectOne(`${SUPPLIER_TEST_BASE}/invoices`);
    const body = req.request.body as FormData;
    expect(body.get('invoice_number')).toBe('F-1');
    expect(body.get('total_amount')).toBe('122.00');
    expect(body.has('due_date')).toBe(false);
    expect(body.get('file')).toBeInstanceOf(File);
    req.flush({ data: {} });
  });

  it('sends a quote with the lines as JSON text and the attachment', () => {
    const attachment = new File(['x'], 'offer.pdf');
    repository
      .submitBid('r1', {
        action: 'draft',
        supplier_quote_reference: null,
        valid_until: '2030-02-01',
        payment_terms_days: 60,
        incoterms: null,
        general_notes: null,
        lines: [{ rfq_line_id: 'l1', unit_price: '1.20', quoted_quantity: null, lead_time_days: 14, minimum_order_quantity: '50', is_no_bid: false, supplier_notes: null }],
        attachment,
      })
      .subscribe();
    const req = http.expectOne(`${SUPPLIER_TEST_BASE}/rfqs/r1/bid`);
    const body = req.request.body as FormData;
    expect(body.get('action')).toBe('draft');
    expect(JSON.parse(String(body.get('lines')))[0].minimum_order_quantity).toBe('50');
    expect(body.get('quote_attachment')).toBeInstanceOf(File);
    req.flush({});
  });

  it('requests a profile change with its reason', () => {
    repository.requestProfileChange({ email: 'new@example.it' }, 'moved').subscribe();
    const req = http.expectOne(`${SUPPLIER_TEST_BASE}/profile-changes`);
    expect(req.request.body).toEqual({ email: 'new@example.it', reason: 'moved' });
    req.flush({ data: {} });
  });

  it('builds a multipart body without null, undefined or empty values', () => {
    const body = toFormData({ a: 'x', b: null, c: undefined, d: '', e: 3 });
    expect([...body.keys()]).toEqual(['a', 'e']);
  });
});

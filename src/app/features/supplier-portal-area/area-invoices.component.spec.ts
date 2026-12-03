import { afterEach, describe, expect, it } from 'vitest';
import { AreaInvoicesComponent } from './area-invoices.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

const INVOICE = { id: 'i1', invoice_number: 'F-1', date: '2027-01-02', due_date: '2027-02-01', total_amount: '122.00', currency: 'EUR', processing_status: 'approved', payment_status: 'paid' };

describe('AreaInvoicesComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(AreaInvoicesComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/invoices`).flush({ data: [INVOICE] });
    created.harness.http.expectOne(`${AREA_BASE}/purchase-orders`).flush({ data: [{ id: 'p1', order_number: 'PO-1' }] });
    created.harness.http.expectOne(`${AREA_BASE}/asns`).flush({ data: [{ id: 'a1', asn_number: 'ASN-1' }] });
    created.fixture.detectChanges();
    return created;
  }

  it('lists the invoices with processing and payment status', () => {
    const { fixture } = open();
    const text = textOf(fixture);
    expect(text).toContain('F-1');
    expect(text).toContain('SUPPLIER_AREA.PROCESSING_APPROVED');
    expect(text).toContain('SUPPLIER_AREA.PAYMENT_PAID');
  });

  it('shows the timeline and the payments of an invoice', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.show('i1');
    harness.http.expectOne(`${AREA_BASE}/invoices/i1`).flush({
      data: {
        ...INVOICE,
        purchase_order_id: null,
        asn_id: null,
        timeline: [
          { step: 'received', reached: true, at: '2027-01-02T10:00:00Z' },
          { step: 'paid', reached: true, at: '2027-02-01' },
        ],
        payments: [{ value_date: '2027-02-01', amount: '122.00', currency: 'EUR', payment_reference: 'WIRE-77' }],
      },
    });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.STEP_PAID');
    expect(textOf(fixture)).toContain('WIRE-77');
  });

  it('sends an invoice linked to an order as multipart', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open();
    fixture.componentInstance.form.patchValue({ invoice_number: 'F-2', date: '2027-01-05', total_amount: '244', purchase_order_id: 'p1' });
    fixture.componentInstance.file.set(new File(['<x/>'], 'f2.xml'));
    fixture.componentInstance.send();
    const req = harness.http.expectOne(`${AREA_BASE}/invoices`);
    const form = req.request.body as FormData;
    expect(form.get('invoice_number')).toBe('F-2');
    expect(form.get('purchase_order_id')).toBe('p1');
    expect(form.has('asn_id')).toBe(false);
    req.flush({ data: { ...INVOICE, id: 'i2', timeline: [], payments: [] } });
    harness.http.expectOne(`${AREA_BASE}/invoices`).flush({ data: [INVOICE] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('shows the server message for a duplicate invoice', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.form.patchValue({ invoice_number: 'F-1', date: '2027-01-02', total_amount: '1' });
    fixture.componentInstance.file.set(new File(['x'], 'f.pdf'));
    fixture.componentInstance.send();
    harness.http.expectOne(`${AREA_BASE}/invoices`).flush({ detail: 'An invoice with this number and date was already received from this supplier.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('An invoice with this number and date was already received from this supplier.');
  });
});

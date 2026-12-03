import { afterEach, describe, expect, it } from 'vitest';
import { AreaRfqDetailComponent } from './area-rfq-detail.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

const RFQ = {
  id: 'r1',
  rfq_number: 'RFQ-1',
  title: 'Bolts',
  currency: 'EUR',
  response_deadline: '2027-03-01',
  can_quote: true,
  lines: [{ id: 'l1', line_number: 1, description: 'M8 bolt', quantity: '100', uom: 'pcs' }],
  quote: null,
};

describe('AreaRfqDetailComponent', () => {
  afterEach(verifyHttp);

  function open(data: object = RFQ) {
    const created = createArea(AreaRfqDetailComponent, { id: 'r1' });
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/rfqs/r1`).flush({ data });
    created.harness.http.expectOne(`${AREA_BASE}/rfqs/r1/attachments`).flush({ data: [{ id: 'f1', file_name: 'spec.pdf', mime_type: 'application/pdf', size_bytes: 10 }] });
    created.fixture.detectChanges();
    return created;
  }

  it('shows the tender documents and one quote line per request line', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('spec.pdf');
    expect(fixture.componentInstance.lines.length).toBe(1);
    expect(fixture.componentInstance.lines.at(0).value['quoted_quantity']).toBe('100');
  });

  it('submits the quote as multipart with the filled lines', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.lines.at(0).patchValue({ unit_price: '2.5', lead_time_days: '7', minimum_order_quantity: '50' });
    fixture.componentInstance.send('submit');
    const req = harness.http.expectOne(`${AREA_BASE}/rfqs/r1/bid`);
    const form = req.request.body as FormData;
    expect(form.get('action')).toBe('submit');
    expect(JSON.parse(String(form.get('lines')))[0]).toMatchObject({ rfq_line_id: 'l1', unit_price: 2.5, lead_time_days: 7, minimum_order_quantity: 50 });
    req.flush({ data: {} });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('shows the server message when the quote is refused', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.send('draft');
    harness.http.expectOne(`${AREA_BASE}/rfqs/r1/bid`).flush({ detail: 'The deadline has passed.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('The deadline has passed.');
  });

  it('shows the closed notice when the request cannot be quoted any more', () => {
    const { fixture } = open({ ...RFQ, can_quote: false });
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.QUOTE_CLOSED');
  });

  it('declines the request', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.decline();
    harness.http.expectOne(`${AREA_BASE}/rfqs/r1/decline`).flush({ declined: true });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.QUOTE_CLOSED');
  });
});

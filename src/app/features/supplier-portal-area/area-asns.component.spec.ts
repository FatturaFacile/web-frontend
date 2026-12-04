import { afterEach, describe, expect, it } from 'vitest';
import { AreaAsnsComponent } from './area-asns.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

const DRAFT = { id: 'a1', asn_number: 'ASN-1', status: 'draft', carrier_name: 'DHL', waybill_number: 'WB1', tracking_number: null, estimated_arrival_date: '2027-02-01' };

describe('AreaAsnsComponent', () => {
  afterEach(verifyHttp);

  function open(rows: object[] = [DRAFT]) {
    const created = createArea(AreaAsnsComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/asns`).flush({ data: rows });
    created.fixture.detectChanges();
    return created;
  }

  it('lists the notices with their state', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('ASN-1');
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.ASN_DRAFT');
  });

  it('submits a draft and reloads the list', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.submit(DRAFT as never);
    harness.http.expectOne(`${AREA_BASE}/asns/a1/submit`).flush({ data: { ...DRAFT, status: 'submitted' } });
    harness.http.expectOne(`${AREA_BASE}/asns`).flush({ data: [{ ...DRAFT, status: 'submitted' }] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('shows the lines of a notice when it is expanded', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.toggle(DRAFT as never);
    harness.http.expectOne(`${AREA_BASE}/asns/a1`).flush({ data: { ...DRAFT, lines: [{ purchase_order_id: 'p1', purchase_order_line_id: 'l1', quantity_shipped: '5.0000', batch_number: 'B-9', expiry_date: '2028-01-01', package_reference: null }] } });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('B-9');
  });

  it('shows the server message when a notice cannot be cancelled', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.cancel(DRAFT as never);
    harness.http.expectOne(`${AREA_BASE}/asns/a1/cancel`).flush({ detail: 'This notice can no longer be cancelled.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('This notice can no longer be cancelled.');
  });
});

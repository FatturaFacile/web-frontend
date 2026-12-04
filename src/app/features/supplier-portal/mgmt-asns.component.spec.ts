import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { MgmtAsnsComponent } from './mgmt-asns.component';

const ASN = { id: 'a1', asn_number: 'ASN-1', supplier_id: 's1', status: 'submitted' as const, carrier_name: 'DHL', waybill_number: 'WB1', tracking_number: null, estimated_arrival_date: '2027-02-01' };

describe('MgmtAsnsComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(MgmtAsnsComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne((r) => r.url === `${MGMT_BASE}/asns`).flush({ data: [ASN] });
    created.fixture.detectChanges();
    return created;
  }

  it('lists the announced shipments and offers the receipt of the submitted ones', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('ASN-1');
    expect(textOf(fixture)).toContain('SUPPLIER_PORTAL_MGMT.RECEIVE');
  });

  it('shows the lines with batch and expiry when expanded', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.toggle(ASN as never);
    harness.http.expectOne(`${MGMT_BASE}/asns/a1`).flush({ data: { ...ASN, lines: [{ purchase_order_id: 'p1', purchase_order_line_id: 'l1', quantity_shipped: '5', batch_number: 'B-9', expiry_date: '2028-01-01', package_reference: null }] } });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('B-9');
  });

  it('receives a shipment with the chosen date and inspection flag, then reloads', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open(ASN as never);
    fixture.componentInstance.form.patchValue({ received_date: '2027-02-02', inspection_required: true });
    fixture.componentInstance.receive();
    const req = harness.http.expectOne(`${MGMT_BASE}/asns/a1/receive`);
    expect(req.request.body).toEqual({ received_date: '2027-02-02', warehouse_id: null, inspection_required: true });
    req.flush({ data: { ...ASN, status: 'received', purchase_receipt_ids: ['r1'] } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/asns`).flush({ data: [] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('shows an error when the receipt fails', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open(ASN as never);
    fixture.componentInstance.receive();
    harness.http.expectOne(`${MGMT_BASE}/asns/a1/receive`).flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalled();
  });
});

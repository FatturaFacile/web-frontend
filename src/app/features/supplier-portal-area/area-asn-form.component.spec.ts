import { afterEach, describe, expect, it } from 'vitest';
import { AreaAsnFormComponent } from './area-asn-form.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

const ORDERS = [
  { id: 'p1', order_number: 'PO-1', status: 'confirmed' },
  { id: 'p2', order_number: 'PO-2', status: 'sent' },
];

describe('AreaAsnFormComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(AreaAsnFormComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/purchase-orders`).flush({ data: ORDERS });
    created.fixture.detectChanges();
    return created;
  }

  it('offers only the confirmed orders', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('PO-1');
    expect(textOf(fixture)).not.toContain('PO-2');
  });

  it('builds a line per order line and submits the notice with batch and expiry', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.toggleOrder(ORDERS[0]);
    harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1`).flush({ data: { id: 'p1', lines: [{ id: 'l1', line_number: 1, description: 'Bolt', quantity_ordered: '10' }] } });
    fixture.detectChanges();
    expect(fixture.componentInstance.lines.length).toBe(1);
    expect(fixture.componentInstance.valid()).toBe(false);

    fixture.componentInstance.form.patchValue({ carrier_name: 'DHL', estimated_arrival_date: '2027-02-01' });
    fixture.componentInstance.lines.at(0).patchValue({ quantity_shipped: '6', batch_number: 'B1', expiry_date: '2028-01-01' });
    expect(fixture.componentInstance.valid()).toBe(true);

    fixture.componentInstance.save(true);
    const req = harness.http.expectOne(`${AREA_BASE}/asns`);
    const form = req.request.body as FormData;
    expect(form.get('submit')).toBe('1');
    expect(JSON.parse(String(form.get('purchase_order_ids')))).toEqual(['p1']);
    expect(JSON.parse(String(form.get('lines')))).toEqual([{ purchase_order_line_id: 'l1', quantity_shipped: 6, batch_number: 'B1', expiry_date: '2028-01-01', package_reference: null }]);
    req.flush({ data: {} });
    expect(harness.navigate).toHaveBeenCalledWith(['/supplier-portal-area/asns']);
  });

  it('shows the server message when the shipped quantity is too high', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.toggleOrder(ORDERS[0]);
    harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1`).flush({ data: { id: 'p1', lines: [{ id: 'l1', line_number: 1, description: 'Bolt', quantity_ordered: '10' }] } });
    fixture.componentInstance.save(false);
    harness.http.expectOne(`${AREA_BASE}/asns`).flush({ detail: 'Line 1: the shipped quantity exceeds the quantity still open on the order.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('Line 1: the shipped quantity exceeds the quantity still open on the order.');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { AreaOrderDetailComponent } from './area-order-detail.component';
import { AREA_BASE, AreaHarness, createArea, textOf, verifyHttp } from './supplier-area.testing';

const ORDER = {
  id: 'p1',
  order_number: 'PO-1',
  status: 'sent',
  confirmation_state: 'awaiting_confirmation',
  currency: 'EUR',
  total_gross: '122.00',
  lines: [{ id: 'l1', line_number: 1, description: 'Bolt', quantity_ordered: '10', quantity_received: '0', uom: 'pcs', unit_price: '2.00' }],
};

describe('AreaOrderDetailComponent', () => {
  afterEach(verifyHttp);

  function open(order: object = ORDER, amendments: object[] = []) {
    const created = createArea(AreaOrderDetailComponent, { id: 'p1' });
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1`).flush({ data: order });
    created.harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1/amendments`).flush({ data: amendments });
    created.fixture.detectChanges();
    return created;
  }

  function reload(harness: AreaHarness, order: object = ORDER): void {
    harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1`).flush({ data: order });
    harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1/amendments`).flush({ data: [] });
  }

  it('accepts the order in one click with the optional confirmation number', () => {
    const { fixture, harness } = open();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.ACCEPT_ORDER');
    fixture.componentInstance.confirmationNumber.setValue('SUP-77');
    fixture.componentInstance.accept();
    const req = harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1/accept`);
    expect(req.request.body).toEqual({ confirmation_number: 'SUP-77' });
    req.flush({ data: {} });
    reload(harness, { ...ORDER, status: 'confirmed', confirmation_state: 'confirmed' });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('proposes changes per line and drops the lines that propose nothing', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.openAmendment();
    fixture.componentInstance.form.patchValue({ reason: 'price', proposed_delivery_date: '2027-05-01' });
    fixture.componentInstance.amendLines.at(0).patchValue({ proposed_unit_price: '2.4' });
    fixture.componentInstance.propose();
    const req = harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1/amendments`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ reason: 'price', proposed_delivery_date: '2027-05-01', lines: [{ purchase_order_line_id: 'l1', proposed_unit_price: 2.4 }] });
    req.flush({ data: {} });
    reload(harness);
  });

  it('hides the acceptance while a counter-proposal waits and lets the supplier withdraw it', () => {
    const pending = { id: 'm1', purchase_order_id: 'p1', supplier_id: 's', status: 'pending' as const, reason: 'price', requested_at: '2027-01-01T10:00:00Z', proposed_delivery_date: null, decision_note: null, supplier_note: null, price_adjustment_note: null, decided_at: null };
    const { fixture, harness } = open({ ...ORDER, confirmation_state: 'amendment_pending' }, [pending]);
    expect(textOf(fixture)).not.toContain('SUPPLIER_AREA.ACCEPT_ORDER');
    fixture.componentInstance.withdraw(pending);
    harness.http.expectOne(`${AREA_BASE}/amendments/m1/withdraw`).flush({ data: {} });
    reload(harness);
  });

  it('shows the server message when the order cannot be accepted', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.accept();
    harness.http.expectOne(`${AREA_BASE}/purchase-orders/p1/accept`).flush({ detail: 'This order is not waiting for confirmation.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('This order is not waiting for confirmation.');
  });
});

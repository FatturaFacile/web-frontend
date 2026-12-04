import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { MgmtAmendmentsComponent } from './mgmt-amendments.component';

const AMENDMENT = { id: 'm1', purchase_order_id: 'p1', order_number: 'PO-1', supplier_id: 's1', status: 'pending' as const, reason: 'price', supplier_note: 'Raw material up', proposed_delivery_date: '2027-05-01', price_adjustment_note: null, requested_at: '2027-01-01T10:00:00Z', decided_at: null, decision_note: null, lines: [{ purchase_order_line_id: 'l1', proposed_quantity: null, proposed_unit_price: '2.40', proposed_delivery_date: null, note: null }] };

describe('MgmtAmendmentsComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(MgmtAmendmentsComponent);
    created.fixture.detectChanges();
    const req = created.harness.http.expectOne((r) => r.url === `${MGMT_BASE}/po-amendments`);
    expect(req.request.params.get('status')).toBe('pending');
    req.flush({ data: [AMENDMENT] });
    created.fixture.detectChanges();
    return created;
  }

  it('lists the pending counter-proposals with their lines', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('PO-1');
    expect(textOf(fixture)).toContain('Raw material up');
    expect(textOf(fixture)).toContain('2.40');
  });

  it('approves a counter-proposal and reloads', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.approve(AMENDMENT);
    harness.http.expectOne(`${MGMT_BASE}/po-amendments/m1/approve`).flush({ data: { ...AMENDMENT, status: 'approved' } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/po-amendments`).flush({ data: [] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('needs a reason to reject and sends it', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.openReject(AMENDMENT);
    expect(fixture.componentInstance.note.invalid).toBe(true);
    fixture.componentInstance.reject();
    fixture.componentInstance.note.setValue(' Too late ');
    fixture.componentInstance.reject();
    const req = harness.http.expectOne(`${MGMT_BASE}/po-amendments/m1/reject`);
    expect(req.request.body).toEqual({ note: 'Too late' });
    req.flush({ data: { ...AMENDMENT, status: 'rejected' } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/po-amendments`).flush({ data: [] });
  });

  it('shows an error when the approval fails', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.approve(AMENDMENT);
    harness.http.expectOne(`${MGMT_BASE}/po-amendments/m1/approve`).flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalled();
  });
});

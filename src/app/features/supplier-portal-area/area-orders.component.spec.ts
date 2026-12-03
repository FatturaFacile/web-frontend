import { afterEach, describe, expect, it } from 'vitest';
import { AreaOrdersComponent } from './area-orders.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

describe('AreaOrdersComponent', () => {
  afterEach(verifyHttp);

  it('lists the orders with their confirmation state', () => {
    const { fixture, harness } = createArea(AreaOrdersComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/purchase-orders`).flush({ data: [{ id: 'p1', order_number: 'PO-1', status: 'sent', confirmation_state: 'awaiting_confirmation', total_gross: '122.00', currency: 'EUR' }] });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('PO-1');
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.CONFIRMATION_AWAITING');
  });

  it('shows an empty state', () => {
    const { fixture, harness } = createArea(AreaOrdersComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/purchase-orders`).flush({ data: [] });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.ORDERS_EMPTY');
  });
});

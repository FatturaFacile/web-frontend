import { afterEach, describe, expect, it } from 'vitest';
import { AreaDashboardComponent } from './area-dashboard.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

describe('AreaDashboardComponent', () => {
  afterEach(verifyHttp);

  it('shows the KPIs and the invoices by status', () => {
    const { fixture, harness } = createArea(AreaDashboardComponent);
    fixture.detectChanges();
    const req = harness.http.expectOne(`${AREA_BASE}/dashboard`);
    expect(req.request.headers.get('X-Supplier-Token')).toBe('tok');
    req.flush({
      data: {
        open_rfqs: 3,
        orders_to_confirm: 2,
        amendments_pending: 1,
        asns_in_transit: 4,
        compliance: { expiring: 1, expired: 1, missing: 2, pending_verification: 0 },
        invoices: { total: 3, by_processing_status: { approved: 2, in_approval: 1 }, by_payment_status: { unpaid: 2, paid: 1 } },
      },
    });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('SUPPLIER_AREA.KPI_OPEN_RFQS');
    expect(text).toContain('SUPPLIER_AREA.PAYMENT_UNPAID: 2');
    expect(text).toContain('SUPPLIER_AREA.PROCESSING_APPROVED: 2');
  });

  it('shows an error when the numbers cannot be loaded', () => {
    const { fixture, harness } = createArea(AreaDashboardComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/dashboard`).flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.LOAD_ERROR');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { AreaActivityComponent } from './area-activity.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

describe('AreaActivityComponent', () => {
  afterEach(verifyHttp);

  it('lists the activity of the supplier', () => {
    const { fixture, harness } = createArea(AreaActivityComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/activity`).flush({ data: [{ id: 'e1', supplier_id: 's', actor_type: 'supplier', actor_id: 's', action: 'purchase_order_accepted', subject_type: 'purchase_order', subject_id: 'p1', ip_address: '10.0.0.1', user_agent: null, diff: null, created_at: '2027-01-02T10:00:00Z' }] });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('purchase_order_accepted');
    expect(textOf(fixture)).toContain('10.0.0.1');
  });

  it('shows an error when the log cannot be loaded', () => {
    const { fixture, harness } = createArea(AreaActivityComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/activity`).flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.LOAD_ERROR');
  });
});

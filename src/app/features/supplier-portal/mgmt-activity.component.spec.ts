import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { MgmtActivityComponent } from './mgmt-activity.component';

const ENTRY = { id: 'e1', supplier_id: 's1', actor_type: 'buyer' as const, actor_id: 'u1', action: 'profile_change_approved', subject_type: 'profile_change', subject_id: 'c1', ip_address: '10.0.0.2', user_agent: null, diff: { phone: { from: null, to: '+39 02 1' } }, created_at: '2027-01-02T10:00:00Z' };

describe('MgmtActivityComponent', () => {
  afterEach(verifyHttp);

  it('shows the entries with the changed values', () => {
    const { fixture, harness } = createArea(MgmtActivityComponent);
    fixture.detectChanges();
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/activity-logs`).flush({ data: [ENTRY] });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('profile_change_approved');
    expect(textOf(fixture)).toContain('phone: - → +39 02 1');
  });

  it('filters by actor', () => {
    const { fixture, harness } = createArea(MgmtActivityComponent);
    fixture.detectChanges();
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/activity-logs`).flush({ data: [] });
    fixture.componentInstance.setActor('supplier');
    const req = harness.http.expectOne((r) => r.url === `${MGMT_BASE}/activity-logs`);
    expect(req.request.params.get('actor_type')).toBe('supplier');
    req.flush({ data: [] });
  });
});

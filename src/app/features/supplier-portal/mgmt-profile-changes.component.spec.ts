import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { MgmtProfileChangesComponent } from './mgmt-profile-changes.component';

const CHANGE = { id: 'c1', supplier_id: 's1', status: 'pending' as const, current_values: { phone: null }, requested_values: { phone: '+39 02 1' }, reason: 'New office', decided_at: null, decision_note: null, created_at: null };

describe('MgmtProfileChangesComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(MgmtProfileChangesComponent);
    created.fixture.detectChanges();
    const req = created.harness.http.expectOne((r) => r.url === `${MGMT_BASE}/profile-changes`);
    expect(req.request.params.get('status')).toBe('pending');
    req.flush({ data: [CHANGE] });
    created.fixture.detectChanges();
    return created;
  }

  it('shows the requested change against the current value', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('phone: - → +39 02 1');
  });

  it('approves a change and reloads', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.approve(CHANGE);
    harness.http.expectOne(`${MGMT_BASE}/profile-changes/c1/approve`).flush({ data: { ...CHANGE, status: 'approved' } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/profile-changes`).flush({ data: [] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('needs a reason to reject and sends it', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.openReject(CHANGE);
    fixture.componentInstance.reject();
    fixture.componentInstance.note.setValue('Not verifiable');
    fixture.componentInstance.reject();
    const req = harness.http.expectOne(`${MGMT_BASE}/profile-changes/c1/reject`);
    expect(req.request.body).toEqual({ note: 'Not verifiable' });
    req.flush({ data: { ...CHANGE, status: 'rejected' } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/profile-changes`).flush({ data: [] });
  });
});

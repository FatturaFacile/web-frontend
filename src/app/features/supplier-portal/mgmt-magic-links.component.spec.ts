import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { MgmtMagicLinksComponent } from './mgmt-magic-links.component';

const LINK = { id: 'm1', supplier_id: 's1', purpose: 'rfq', subject_type: 'rfq', subject_id: 'r1', sent_to: 'a@acme.it', expires_at: '2027-03-01T10:00:00Z', redeemed_at: null, revoked_at: null, is_usable: true, created_at: null };

describe('MgmtMagicLinksComponent', () => {
  afterEach(verifyHttp);

  function open() {
    const created = createArea(MgmtMagicLinksComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne((r) => r.url === `${MGMT_BASE}/magic-links`).flush({ data: [LINK] });
    created.harness.http.expectOne((r) => r.url.includes('/suppliers')).flush({ data: [{ id: 's1', company_name: 'ACME Srl' }] });
    created.fixture.detectChanges();
    return created;
  }

  it('lists the links with the supplier name and the state', () => {
    const { fixture } = open();
    expect(textOf(fixture)).toContain('ACME Srl');
    expect(textOf(fixture)).toContain('SUPPLIER_PORTAL_MGMT.LINK_ACTIVE');
  });

  it('sends a link scoped to a request and reloads the list', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open();
    fixture.componentInstance.form.patchValue({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1' });
    fixture.componentInstance.send();
    const req = harness.http.expectOne((r) => r.url === `${MGMT_BASE}/magic-links` && r.method === 'POST');
    expect(req.request.body).toEqual({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1', email: null });
    req.flush({ data: LINK });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/magic-links` && r.method === 'GET').flush({ data: [LINK] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('leaves the subject out of a login link', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.form.patchValue({ supplier_id: 's1', purpose: 'login', subject_id: 'ignored' });
    fixture.componentInstance.send();
    const req = harness.http.expectOne((r) => r.url === `${MGMT_BASE}/magic-links` && r.method === 'POST');
    expect(req.request.body.subject_id).toBeNull();
    req.flush({}, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalled();
  });

  it('revokes a link that is still usable', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.revoke(LINK as never);
    harness.http.expectOne(`${MGMT_BASE}/magic-links/m1/revoke`).flush({ data: { ...LINK, revoked_at: 'x', is_usable: false } });
    harness.http.expectOne((r) => r.url === `${MGMT_BASE}/magic-links` && r.method === 'GET').flush({ data: [] });
    expect(harness.message.success).toHaveBeenCalled();
  });
});

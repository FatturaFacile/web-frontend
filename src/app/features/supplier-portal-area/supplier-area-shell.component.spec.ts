import { afterEach, describe, expect, it } from 'vitest';
import { SupplierAreaShellComponent } from './supplier-area-shell.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

describe('SupplierAreaShellComponent', () => {
  afterEach(verifyHttp);

  it('asks for the personal link when there is no token and no magic link', () => {
    sessionStorage.clear();
    const { fixture, harness } = createArea(SupplierAreaShellComponent);
    harness.api.setToken(null);
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.MISSING_LINK');
  });

  it('exchanges a magic link, keeps the session and opens the record the link was sent for', () => {
    const { fixture, harness } = createArea(SupplierAreaShellComponent, {}, { magic: 'link-token' });
    harness.api.setToken(null);
    fixture.detectChanges();
    const req = harness.http.expectOne(`${AREA_BASE}/auth/exchange`);
    expect(req.request.body).toEqual({ token: 'link-token' });
    req.flush({ data: { token: 'session', expires_at: 'x', purpose: 'purchase_order', subject_type: 'purchase_order', subject_id: 'po-1', supplier: { id: 's', company_name: 'ACME' } } });
    fixture.detectChanges();

    expect(harness.api.token()).toBe('session');
    expect(harness.navigate).toHaveBeenCalledWith(['/supplier-portal-area', 'orders', 'po-1'], { replaceUrl: true });
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.NAV_ORDERS');
  });

  it('shows the invalid link message when the link was already used', () => {
    const { fixture, harness } = createArea(SupplierAreaShellComponent, {}, { magic: 'used' });
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/auth/exchange`).flush({ message: 'gone' }, { status: 410, statusText: 'Gone' });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.INVALID_LINK');
  });

  it('keeps a personal token as the session, removes it from the address and verifies it', () => {
    const { fixture, harness } = createArea(SupplierAreaShellComponent, {}, { token: 'personal' });
    fixture.detectChanges();
    expect(harness.navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { token: null }, replaceUrl: true }));
    const me = harness.http.expectOne(`${AREA_BASE}/me`);
    expect(me.request.headers.get('X-Supplier-Token')).toBe('personal');
    me.flush({ data: {} });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.NAV_DASHBOARD');
  });

  it('signs out and forgets the token', () => {
    const { fixture, harness } = createArea(SupplierAreaShellComponent, {}, { token: 'personal' });
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/me`).flush({ data: {} });
    fixture.componentInstance.logout();
    harness.http.expectOne(`${AREA_BASE}/logout`).flush({ logged_out: true });
    fixture.detectChanges();
    expect(harness.api.token()).toBeNull();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.MISSING_LINK');
  });
});

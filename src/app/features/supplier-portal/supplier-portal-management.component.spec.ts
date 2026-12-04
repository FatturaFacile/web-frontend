import { afterEach, describe, expect, it } from 'vitest';
import { createArea, MGMT_BASE, textOf, verifyHttp } from '../supplier-portal-area/supplier-area.testing';
import { SupplierPortalManagementComponent } from './supplier-portal-management.component';

describe('SupplierPortalManagementComponent', () => {
  afterEach(verifyHttp);

  it('shows the title and opens on the magic links tab', () => {
    const { fixture, harness } = createArea(SupplierPortalManagementComponent);
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_PORTAL_MGMT.TITLE');
    expect(textOf(fixture)).toContain('SUPPLIER_PORTAL_MGMT.TAB_LINKS');
    harness.http.match((r) => r.url === `${MGMT_BASE}/magic-links`).forEach((req) => req.flush({ data: [] }));
    harness.http.match((r) => r.url.includes('/suppliers')).forEach((req) => req.flush({ data: [] }));
  });
});

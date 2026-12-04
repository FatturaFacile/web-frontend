import { TestBed } from '@angular/core/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { ComplianceOverride, Dossier, PortalUser } from '@domain/supplier-portal/qualification.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { pageOf, problemError } from '../../../../testing/supplier-portal';
import { QualificationStore } from './qualification.store';

const override = (patch: Partial<ComplianceOverride> = {}): ComplianceOverride => ({
  id: 'o-1',
  supplierId: 's-1',
  scope: 'BOTH',
  reason: 'Urgent order',
  grantedBy: null,
  grantedAt: null,
  expiresAt: '2028-03-10T10:00:00+00:00',
  revokedAt: null,
  revokeReason: null,
  isActive: true,
  useCount: 0,
  lastUsedAt: null,
  ...patch,
});

const user = (patch: Partial<PortalUser> = {}): PortalUser => ({
  id: 'u-1',
  supplierId: 's-1',
  name: 'Mia',
  email: 'mia@example.test',
  orgRole: 'ACCOUNTING',
  status: 'INVITED',
  locale: null,
  twoFactorEnabled: false,
  twoFactorMethod: null,
  invitedAt: null,
  suspendedAt: null,
  lastLoginAt: null,
  ...patch,
});

function setup(api: Partial<Record<keyof QualificationApiService, unknown>>) {
  TestBed.configureTestingModule({ providers: [QualificationStore, { provide: QualificationApiService, useValue: api }] });
  return TestBed.inject(QualificationStore);
}

describe('QualificationStore', () => {
  it('keeps the suppliers with their page and clears the loading flag', () => {
    const store = setup({ suppliers: vi.fn(() => of(pageOf([{ supplierId: 's-1' }]))) });

    store.loadSuppliers({ blocked: true });

    expect(store.suppliers()).toHaveLength(1);
    expect(store.suppliersMeta().total).toBe(1);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('loads a dossier together with the overrides of the supplier and drops the history of the previous one', () => {
    const dossier = { supplier: { id: 's-1' }, rows: [] } as unknown as Dossier;
    const api = { dossier: vi.fn(() => of(dossier)), overrides: vi.fn(() => of([override()])), history: vi.fn(() => of([])) };
    const store = setup(api);

    store.loadDossier('s-1');

    expect(store.dossier()).toBe(dossier);
    expect(store.overrides()).toHaveLength(1);
    expect(api.overrides).toHaveBeenCalledWith('s-1');
    expect(store.history()).toEqual([]);
  });

  it('keeps the problem of a failed load', () => {
    const store = setup({ dossier: vi.fn(() => throwError(() => problemError(404, { detail: 'Not yours' }))), overrides: vi.fn(() => of([])) });

    store.loadDossier('s-9');

    expect(store.dossier()).toBeNull();
    expect(store.error()).toMatchObject({ status: 404, detail: 'Not yours' });
    expect(store.loading()).toBe(false);
  });

  it('answers true on a decision and false with the problem when it fails, the saving flag always back to false', () => {
    const approve = vi.fn().mockReturnValueOnce(of({ id: 'd-1' })).mockReturnValueOnce(throwError(() => problemError(422, { code: 'document_not_pending' })));
    const store = setup({ approveDocument: approve });
    const answers: boolean[] = [];

    store.approveDocument('d-1', { reference: null, issuedAt: null, expiresAt: null, reviewerNotes: null }).subscribe((ok) => answers.push(ok));
    store.approveDocument('d-1', { reference: null, issuedAt: null, expiresAt: null, reviewerNotes: null }).subscribe((ok) => answers.push(ok));

    expect(answers).toEqual([true, false]);
    expect(store.error()?.code).toBe('document_not_pending');
    expect(store.saving()).toBe(false);
  });

  it('puts a granted override first and replaces a revoked one in place', () => {
    const store = setup({
      grantOverride: vi.fn(() => of(override({ id: 'o-2' }))),
      revokeOverride: vi.fn(() => of(override({ id: 'o-1', isActive: false, revokedAt: '2028-03-02T00:00:00+00:00' }))),
      overrides: vi.fn(() => of([override()])),
      dossier: vi.fn(() => of({ rows: [] })),
    });
    store.loadDossier('s-1');

    store.grantOverride({ supplierId: 's-1', scope: 'BOTH', reason: 'Urgent order', expiresAt: '2028-03-10T10:00:00.000Z' }).subscribe();
    expect(store.overrides().map((entry) => entry.id)).toEqual(['o-2', 'o-1']);

    store.revokeOverride('o-1', null).subscribe();
    expect(store.overrides().find((entry) => entry.id === 'o-1')?.isActive).toBe(false);
    expect(store.overrides()).toHaveLength(2);
  });

  it('adds an invited portal user and updates it when it is suspended and reactivated', () => {
    const store = setup({
      portalUsers: vi.fn(() => of([])),
      invitePortalUser: vi.fn(() => of(user())),
      suspendPortalUser: vi.fn(() => of(user({ status: 'SUSPENDED' }))),
      reactivatePortalUser: vi.fn(() => of(user({ status: 'ACTIVE' }))),
      resendInvitation: vi.fn(() => of(true)),
    });
    store.loadPortalUsers('s-1');

    store.invitePortalUser('s-1', { name: 'Mia', email: 'mia@example.test', orgRole: 'ACCOUNTING', locale: null }).subscribe();
    expect(store.portalUsers()).toHaveLength(1);

    store.suspendPortalUser('u-1').subscribe();
    expect(store.portalUsers()[0].status).toBe('SUSPENDED');

    store.reactivatePortalUser('u-1').subscribe();
    expect(store.portalUsers()[0].status).toBe('ACTIVE');

    let resent = false;
    store.resendInvitation('u-1').subscribe((ok) => (resent = ok));
    expect(resent).toBe(true);
  });

  it('reports a business conflict of a portal user as a problem with its code', () => {
    const store = setup({ invitePortalUser: vi.fn(() => throwError(() => problemError(409, { code: 'portal_user_exists' }))) });
    let ok = true;

    store.invitePortalUser('s-1', { name: 'Mia', email: 'mia@example.test', orgRole: 'ACCOUNTING', locale: null }).subscribe((value) => (ok = value));

    expect(ok).toBe(false);
    expect(store.error()).toMatchObject({ status: 409, code: 'portal_user_exists' });
    store.clearError();
    expect(store.error()).toBeNull();
  });
});

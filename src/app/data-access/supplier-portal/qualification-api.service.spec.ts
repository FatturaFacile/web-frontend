import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '@core/http/error-handling.context';
import { QualificationApiService } from './qualification-api.service';

const base = `${environment.apiBaseUrl}/supplier-portal`;

const documentDto = {
  id: 'd-1',
  verification_status: 'APPROVED',
  reference: null,
  issued_at: null,
  expires_at: null,
  days_to_expiry: null,
  has_file: true,
  original_name: 'a.pdf',
  mime_type: 'application/pdf',
  file_size: 10,
  submitted_via: 'portal',
  reviewed_at: null,
  rejection_reason: null,
  created_at: null,
};

describe('QualificationApiService', () => {
  let api: QualificationApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(QualificationApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the suppliers with the blocked filter and the page', () => {
    let result: unknown;
    api.suppliers({ blocked: true, page: 2, perPage: 10 }).subscribe((page) => (result = page));

    const request = http.expectOne((req) => req.url === `${base}/compliance/suppliers`);
    expect(request.request.params.get('blocked')).toBe('1');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush({
      data: [{ supplier_id: 's-1', company_name: 'Alfa', country: 'IT', onboarding_status: 'approved', is_blocked: true, blocking_issues: [], completeness_percent: 40, warning_count: 0, has_active_override: false }],
      meta: { current_page: 2, per_page: 10, total: 11, last_page: 2 },
    });

    expect(result).toMatchObject({ items: [{ supplierId: 's-1', isBlocked: true }], meta: { currentPage: 2, total: 11, lastPage: 2 } });
  });

  it('leaves the blocked filter out when it is not set', () => {
    api.suppliers({ blocked: null }).subscribe();

    const request = http.expectOne((req) => req.url === `${base}/compliance/suppliers`);
    expect(request.request.params.has('blocked')).toBe(false);
    request.flush({ data: [] });
  });

  it('reads the dossier and the history of a requirement', () => {
    let rows = 0;
    api.dossier('s-1').subscribe((dossier) => (rows = dossier.rows.length));
    http.expectOne(`${base}/suppliers/s-1/compliance`).flush({
      data: { supplier: { id: 's-1', company_name: 'Alfa' }, summary: { is_blocked: false, blocking_issues: [], completeness_percent: 100, required_count: 0, approved_count: 0, warning_count: 0 }, overrides: [], rows: [] },
    });
    expect(rows).toBe(0);

    let versions = 0;
    api.history('s-1', 'r-1').subscribe((history) => (versions = history.length));
    http.expectOne(`${base}/suppliers/s-1/compliance/requirements/r-1/history`).flush({ data: [documentDto, documentDto] });
    expect(versions).toBe(2);
  });

  it('fetches the preview as a blob through the HTTP client', () => {
    let blob: Blob | null = null;
    api.previewDocument('d-1').subscribe((file) => (blob = file));

    const request = http.expectOne(`${base}/documents/d-1/preview`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

    expect((blob as unknown as Blob).type).toBe('application/pdf');
  });

  it('approves with the review data and rejects with the reason, the server wording handled locally', () => {
    api.approveDocument('d-1', { reference: 'R', issuedAt: null, expiresAt: '2029-01-01', reviewerNotes: null }).subscribe();
    const approve = http.expectOne(`${base}/documents/d-1/accept`);
    expect(approve.request.body).toEqual({ reference: 'R', issued_at: null, expires_at: '2029-01-01', reviewer_notes: null });
    expect(approve.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(409);
    approve.flush({ data: documentDto });

    api.rejectDocument('d-1', { reason: 'Blurred', reviewerNotes: 'internal' }).subscribe();
    const reject = http.expectOne(`${base}/documents/d-1/reject`);
    expect(reject.request.body).toEqual({ reason: 'Blurred', reviewer_notes: 'internal' });
    reject.flush({ data: { ...documentDto, verification_status: 'REJECTED' } });
  });

  it('lists, grants and revokes the emergency overrides', () => {
    api.overrides('s-1', true).subscribe();
    const list = http.expectOne((req) => req.url === `${base}/compliance/overrides`);
    expect(list.request.params.get('supplier_id')).toBe('s-1');
    expect(list.request.params.get('active')).toBe('1');
    list.flush({ data: [] });

    api.grantOverride({ supplierId: 's-1', scope: 'BOTH', reason: 'Urgent order', expiresAt: '2028-03-10T10:00:00.000Z' }).subscribe();
    const grant = http.expectOne(`${base}/compliance/overrides`);
    expect(grant.request.method).toBe('POST');
    expect(grant.request.body).toEqual({ supplier_id: 's-1', scope: 'BOTH', reason: 'Urgent order', expires_at: '2028-03-10T10:00:00.000Z' });
    grant.flush({ data: { id: 'o-1', supplier_id: 's-1', scope: 'BOTH', reason: 'Urgent order', granted_by: null, granted_at: null, expires_at: null, revoked_at: null, revoke_reason: null, is_active: true, use_count: 0, last_used_at: null } });

    api.revokeOverride('o-1', null).subscribe();
    const revoke = http.expectOne(`${base}/compliance/overrides/o-1/revoke`);
    expect(revoke.request.body).toEqual({ reason: null });
    revoke.flush({ data: { id: 'o-1', supplier_id: 's-1', scope: 'BOTH', reason: 'x', granted_by: null, granted_at: null, expires_at: null, revoked_at: '2028-03-02T00:00:00+00:00', revoke_reason: null, is_active: false, use_count: 0, last_used_at: null } });
  });

  it('invites, suspends, reactivates and re-sends the invitation of a portal user', () => {
    const user = { id: 'u-1', supplier_id: 's-1', name: 'Mia', email: 'mia@example.test', org_role: 'OWNER', status: 'INVITED', locale: null, two_factor_enabled: false, two_factor_method: null, invited_at: null, suspended_at: null, last_login_at: null };

    api.invitePortalUser('s-1', { name: 'Mia', email: 'mia@example.test', orgRole: 'OWNER', locale: null }).subscribe();
    const invite = http.expectOne(`${base}/suppliers/s-1/portal-users`);
    expect(invite.request.body).toEqual({ name: 'Mia', email: 'mia@example.test', org_role: 'OWNER' });
    invite.flush({ data: user });

    api.suspendPortalUser('u-1').subscribe();
    http.expectOne(`${base}/portal-users/u-1/suspend`).flush({ data: { ...user, status: 'SUSPENDED' } });

    api.reactivatePortalUser('u-1').subscribe();
    http.expectOne(`${base}/portal-users/u-1/reactivate`).flush({ data: user });

    let sent = false;
    api.resendInvitation('u-1').subscribe((value) => (sent = value));
    http.expectOne(`${base}/portal-users/u-1/resend-invitation`).flush({ data: { sent: true } });
    expect(sent).toBe(true);
  });
});

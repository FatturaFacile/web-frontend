import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SupplierPortalManagementApiService } from './supplier-portal-management-api.service';

describe('SupplierPortalManagementApiService', () => {
  let service: SupplierPortalManagementApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/supplier-portal`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SupplierPortalManagementApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists with the filters that are set, leaving out the empty ones', () => {
    service.getProfileChanges({ status: 'pending', supplier_id: '' }).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}/profile-changes`);
    expect(req.request.params.get('status')).toBe('pending');
    expect(req.request.params.has('supplier_id')).toBe(false);
    req.flush({ data: [] });
  });

  it('sends and revokes magic links', () => {
    service.sendMagicLink({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1', email: 'a@example.it' }).subscribe();
    const send = httpMock.expectOne(`${base}/magic-links`);
    expect(send.request.method).toBe('POST');
    expect(send.request.body).toEqual({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1', email: 'a@example.it' });
    send.flush({ data: {} });

    service.revokeMagicLink('l1').subscribe();
    expect(httpMock.expectOne(`${base}/magic-links/l1/revoke`).request.method).toBe('POST');
  });

  it('approves and rejects profile changes', () => {
    service.approveProfileChange('c1').subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes/c1/approve`).request.body).toEqual({});
    service.approveProfileChange('c1', 'ok').subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes/c1/approve`).request.body).toEqual({ note: 'ok' });
    service.rejectProfileChange('c1', 'not verifiable').subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes/c1/reject`).request.body).toEqual({ note: 'not verifiable' });
  });

  it('reads the activity log with its filters', () => {
    service.getActivityLogs({ supplier_id: 's1', actor_type: 'buyer' }).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}/activity-logs`);
    expect(req.request.params.get('actor_type')).toBe('buyer');
    req.flush({ data: [] });
  });
});

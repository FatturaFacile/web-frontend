import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SupplierPortalManagementApiService } from './supplier-portal-management-api.service';

describe('SupplierPortalManagementApiService', () => {
  let service: SupplierPortalManagementApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/supplier-portal`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SupplierPortalManagementApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SupplierPortalManagementApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists with the filters that are set, leaving out the empty ones', () => {
    service.getAmendments({ status: 'pending', supplier_id: '' }).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${base}/po-amendments`);
    expect(req.request.params.get('status')).toBe('pending');
    expect(req.request.params.has('supplier_id')).toBe(false);
    req.flush({ data: [] });

    service.getActivityLogs({ actor_type: 'buyer', per_page: 50 }).subscribe();
    const logs = httpMock.expectOne((r) => r.url === `${base}/activity-logs`);
    expect(logs.request.params.get('actor_type')).toBe('buyer');
    expect(logs.request.params.get('per_page')).toBe('50');
    logs.flush({ data: [] });
  });

  it('sends and revokes magic links', () => {
    service.sendMagicLink({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1' }).subscribe();
    const send = httpMock.expectOne(`${base}/magic-links`);
    expect(send.request.method).toBe('POST');
    expect(send.request.body).toEqual({ supplier_id: 's1', purpose: 'rfq', subject_id: 'r1' });

    service.revokeMagicLink('m1').subscribe();
    expect(httpMock.expectOne(`${base}/magic-links/m1/revoke`).request.method).toBe('POST');
    service.getMagicLinks({ supplier_id: 's1' }).subscribe();
    expect(httpMock.expectOne((r) => r.url === `${base}/magic-links`).request.params.get('supplier_id')).toBe('s1');
  });

  it('approves and rejects counter-proposals and profile changes', () => {
    service.approveAmendment('m1').subscribe();
    expect(httpMock.expectOne(`${base}/po-amendments/m1/approve`).request.body).toEqual({});
    service.approveAmendment('m1', 'ok').subscribe();
    expect(httpMock.expectOne(`${base}/po-amendments/m1/approve`).request.body).toEqual({ note: 'ok' });
    service.rejectAmendment('m1', 'too late').subscribe();
    expect(httpMock.expectOne(`${base}/po-amendments/m1/reject`).request.body).toEqual({ note: 'too late' });
    service.approveProfileChange('c1').subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes/c1/approve`).request.method).toBe('POST');
    service.rejectProfileChange('c1', 'no').subscribe();
    expect(httpMock.expectOne(`${base}/profile-changes/c1/reject`).request.body).toEqual({ note: 'no' });
  });

  it('reads and receives shipping notices', () => {
    service.getAsn('a1').subscribe();
    expect(httpMock.expectOne(`${base}/asns/a1`).request.method).toBe('GET');
    service.receiveAsn('a1', { received_date: '2027-02-01', inspection_required: true }).subscribe();
    const req = httpMock.expectOne(`${base}/asns/a1/receive`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ received_date: '2027-02-01', inspection_required: true });
  });
});

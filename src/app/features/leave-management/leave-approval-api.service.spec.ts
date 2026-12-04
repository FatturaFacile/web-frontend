import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LeaveApprovalApiService } from './leave-approval-api.service';

const BASE = `${environment.apiBaseUrl}/leave-management`;

describe('LeaveApprovalApiService', () => {
  let api: LeaveApprovalApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(LeaveApprovalApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the steps of a request', () => {
    api.steps('r1').subscribe();

    http.expectOne({ method: 'GET', url: `${BASE}/requests/r1/approval-steps` }).flush({ data: [] });
  });

  it('posts the decision with its comment', () => {
    api.decide('r1', 'reject', 'Too many absent').subscribe();

    expect(http.expectOne({ method: 'POST', url: `${BASE}/requests/r1/decisions` }).request.body).toEqual({ decision: 'reject', comment: 'Too many absent' });

    api.decide('r1', 'approve', null).subscribe();

    expect(http.expectOne({ method: 'POST', url: `${BASE}/requests/r1/decisions` }).request.body).toEqual({ decision: 'approve', comment: null });
  });

  it('manages the delegations', () => {
    api.delegations().subscribe();
    http.expectOne({ method: 'GET', url: `${BASE}/approval-delegations` }).flush({ data: [] });

    api.createDelegation({ delegate_user_id: 'u2', valid_from: '2026-12-01', valid_to: '2026-12-15', reason: null }).subscribe();
    expect(http.expectOne({ method: 'POST', url: `${BASE}/approval-delegations` }).request.body).toEqual({
      delegate_user_id: 'u2',
      valid_from: '2026-12-01',
      valid_to: '2026-12-15',
      reason: null,
    });

    api.revokeDelegation('dl1').subscribe();
    http.expectOne({ method: 'DELETE', url: `${BASE}/approval-delegations/dl1` }).flush(null);
  });
});

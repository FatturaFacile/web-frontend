import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { IamApiService } from './iam-api.service';

describe('IamApiService impersonation', () => {
  let service: IamApiService;
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}/settings/users/u2/impersonate`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(IamApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the consent and the duration, and hands on only the expiry of the grant', () => {
    let grant: object | undefined;
    service
      .startImpersonation('u2', { consent_reference: 'TICKET-1', ttl_minutes: 15 })
      .subscribe((res) => (grant = res));

    const req = http.expectOne(`${url}?useCookies=true`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ consent_reference: 'TICKET-1', ttl_minutes: 15 });
    req.flush({
      success: true,
      message: '',
      data: { token: null, expires_at: '2026-01-01T10:15:00Z' },
    });
    expect(grant).toEqual({ expires_at: '2026-01-01T10:15:00Z' });
  });

  it('ends the impersonations of a member', () => {
    let closed = 0;
    service.endImpersonation('u2').subscribe((res) => (closed = res.data));

    const req = http.expectOne(url);
    expect(req.request.method).toBe('DELETE');
    req.flush({ success: true, message: '', data: 2 });
    expect(closed).toBe(2);
  });
});

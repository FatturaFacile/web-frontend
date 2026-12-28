import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SwissEbillApiService } from './swiss-ebill-api.service';

describe('SwissEbillApiService issuers', () => {
  const base = `${environment.apiBaseUrl}/swiss-ebill`;
  let service: SwissEbillApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SwissEbillApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('changes an issuer with only the filled fields', () => {
    service.updateIssuer('i1', { issuer_name: 'Branch' }).subscribe();
    const req = http.expectOne(`${base}/issuers/i1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ issuer_name: 'Branch' });
    req.flush({ data: {} });
  });

  it('issues a new webhook secret for an issuer', () => {
    service.rotateIssuerWebhookSecret('i1').subscribe();
    const req = http.expectOne(`${base}/issuers/i1/rotate-webhook-secret`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ data: {} });
  });
});

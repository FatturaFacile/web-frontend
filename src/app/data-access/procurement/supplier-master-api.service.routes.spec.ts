import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { describe, expect, it } from 'vitest';
import { ApiCase, apiCaseBuilders, describeApiCases } from '../../../testing/api-cases';
import { SupplierMasterApiService } from './supplier-master-api.service';

type Case = ApiCase<SupplierMasterApiService>;

const prefix = '/procurement/supplier-master';
const { get, post, put, remove } = apiCaseBuilders<SupplierMasterApiService>(prefix);

const body = {} as never;

/** An endpoint whose `{ data }` envelope is unwrapped by the service. */
const one = (request: Case): Case => ({ ...request, expected: { id: 'x' } });
/** A list endpoint that emits the rows only. */
const many = (request: Case): Case => ({
  ...request,
  reply: { data: [{ id: 'x' }] },
  expected: [{ id: 'x' }],
});

describeApiCases('SupplierMasterApiService routes', SupplierMasterApiService, [
  {
    ...get((s) => s.registry(), '/suppliers'),
    reply: { data: [{ id: 'x' }], meta: { total: 1 } },
  },
  one(get((s) => s.profile('s1'), '/suppliers/s1/profile')),
  one(put((s) => s.saveProfile('s1', body), '/suppliers/s1/profile')),
  one(post((s) => s.validateIdentifier('uid' as never, 'v'), '/validate-identifier')),
  one(post((s) => s.zefix({ uid: 'u' }), '/lookups/zefix', { uid: 'u' })),
  one(post((s) => s.vies({ country_code: 'IT', vat_number: '1' }), '/lookups/vies')),
  one(get((s) => s.certificationCatalog(), '/certification-types')),
  get((s) => s.certifications('s1'), '/suppliers/s1/certifications'),
  one(post((s) => s.addCertification('s1', body), '/suppliers/s1/certifications')),
  one(put((s) => s.updateCertification('c1', body), '/certifications/c1')),
  one(
    post((s) => s.verifyCertification('c1', 'verified' as never), '/certifications/c1/verify', {
      verification_status: 'verified',
    }),
  ),
  remove((s) => s.deleteCertification('c1'), '/certifications/c1'),
  one(get((s) => s.onboarding('s1'), '/suppliers/s1/onboarding')),
  one(post((s) => s.startOnboarding('s1'), '/suppliers/s1/onboarding', {})),
  one(put((s) => s.saveAnswers('o1', []), '/onboardings/o1/answers', { answers: [] })),
  one(post((s) => s.submitOnboarding('o1'), '/onboardings/o1/submit', {})),
  one(
    post((s) => s.decideOnboarding('o1', 'approve', null), '/onboardings/o1/decision', {
      decision: 'approve',
      notes: null,
    }),
  ),
  one(get((s) => s.rating('s1'), '/suppliers/s1/rating')),
  many(get((s) => s.ratingHistory('s1'), '/suppliers/s1/rating/history')),
  one(post((s) => s.recalculateRating('s1'), '/suppliers/s1/rating/recalculate', {})),
  {
    ...post((s) => s.recalculateAllRatings(), '/ratings/recalculate', {}),
    reply: { data: { rated: 3 } },
    expected: 3,
  },
  one(
    get((s) => s.stageEligibility('s1', 'issue'), '/suppliers/s1/po-eligibility', {
      stage: 'issue',
    }),
  ),
  many(get((s) => s.overrides('s1'), '/suppliers/s1/overrides')),
  one(post((s) => s.grantOverride('s1', body), '/suppliers/s1/overrides')),
  one(post((s) => s.revokeOverride('v1'), '/overrides/v1/revoke', {})),
  one(get((s) => s.settings(), '/settings')),
  one(put((s) => s.saveSettings(body), '/settings')),
]);

describe('SupplierMasterApiService combined calls', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [SupplierMasterApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(SupplierMasterApiService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  const url = (path: string): string => `${environment.apiBaseUrl}${prefix}${path}`;

  it('checks the purchase order eligibility at every stage', () => {
    const { service, http } = setup();
    let result: unknown;

    service.eligibility('s1').subscribe((value) => (result = value));
    const requests = http.match((r) => r.url === url('/suppliers/s1/po-eligibility'));
    for (const request of requests) {
      request.flush({ data: request.request.params.get('stage') });
    }

    expect(result).toEqual({
      create: 'create',
      approve: 'approve',
      issue: 'issue',
      payment: 'payment',
    });
    http.verify();
  });

  it('exports the registry as a file', () => {
    const { service, http } = setup();
    const blob = new Blob(['x']);
    let result: Blob | undefined;

    service.exportRegistry('csv' as never).subscribe((value) => (result = value));
    const request = http.expectOne((r) => r.url === url('/export'));
    request.flush(blob);

    expect(request.request.params.get('format')).toBe('csv');
    expect(result).toBe(blob);
    http.verify();
  });
});

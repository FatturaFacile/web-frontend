import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '@core/http/error-handling.context';
import { DEFAULT_RATING_PROFILE } from '@domain/supplier-portal/vendor-rating.models';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RatingDashboardPage, VendorRatingApiService } from './vendor-rating-api.service';

const base = `${environment.apiBaseUrl}/supplier-portal/vendor-rating`;

describe('VendorRatingApiService', () => {
  let api: VendorRatingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(VendorRatingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the filters of the dashboard and reads the rows together with the distribution', () => {
    let result: RatingDashboardPage | null = null;
    api.dashboard({ search: 'alfa', tier: 'BLOCKED', minScore: 10, maxScore: 60, sort: 'name', direction: 'asc', page: 3, perPage: 25 }).subscribe((value) => (result = value));

    const request = http.expectOne((req) => req.url === `${base}/dashboard`);
    expect(request.request.params.toString()).toContain('tier=BLOCKED');
    expect(request.request.params.get('min_score')).toBe('10');
    expect(request.request.params.get('max_score')).toBe('60');
    expect(request.request.params.get('sort')).toBe('name');
    expect(request.request.params.get('per_page')).toBe('25');
    request.flush({
      data: [],
      distribution: { A: 1, B: 0, C: 0, BLOCKED: 1, UNRATED: 1, total: 3 },
      meta: { current_page: 3, per_page: 25, total: 0, last_page: 3 },
    });

    const page = result as unknown as RatingDashboardPage;
    expect(page.distribution.total).toBe(3);
    expect(page.page.meta.currentPage).toBe(3);
  });

  it('reads the scorecard and the history of a supplier', () => {
    let name = '';
    api.scorecard('s-1').subscribe((card) => (name = card.supplier.name));
    http.expectOne(`${base}/suppliers/s-1`).flush({ data: { supplier: { id: 's-1', code: 'F1', name: 'Alfa', status: null, qualification_status: null }, current: null, trend: [], profile: null } });
    expect(name).toBe('Alfa');

    api.history('s-1', { trigger: 'MANUAL', from: '2028-01-01', to: '2028-02-01' }).subscribe();
    const history = http.expectOne((req) => req.url === `${base}/suppliers/s-1/snapshots`);
    expect(history.request.params.get('trigger')).toBe('MANUAL');
    expect(history.request.params.get('from')).toBe('2028-01-01');
    history.flush({ data: [] });
  });

  it('recalculates one supplier now and every supplier in the queue', () => {
    api.recalculate('s-1').subscribe();
    const one = http.expectOne(`${base}/suppliers/s-1/recalculate`);
    expect(one.request.method).toBe('POST');
    one.flush({ data: { id: 'snap-1', supplier_id: 's-1', period_from: null, period_to: null, trigger: 'MANUAL', total_score: null, tier: null, previous_score: null, previous_tier: null, score_delta: null, is_latest: true, kpis: [], profile: null, blocking_reasons: [], computed_at: null } });

    let queued = -1;
    api.recalculateAll().subscribe((count) => (queued = count));
    http.expectOne(`${base}/recalculate`).flush({ queued: 12 });
    expect(queued).toBe(12);
  });

  it('reads the profile and saves it with numeric weights, handling the 403 locally', () => {
    api.profile().subscribe();
    http.expectOne(`${base}/profile`).flush({ data: { id: 'p-1', weights: { delivery: '40.00', quality: '30.00', price: '15.00', compliance: '15.00' }, thresholds: { a: '85.00', b: '70.00', c: '50.00' }, window_months: 12, updated_by: null, updated_at: null } });

    api.saveProfile(DEFAULT_RATING_PROFILE).subscribe();
    const save = http.expectOne(`${base}/profile`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      weights: { delivery: 40, quality: 30, price: 15, compliance: 15 },
      thresholds: { a: 85, b: 70, c: 50 },
      window_months: 12,
    });
    expect(save.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toEqual([403]);
    save.flush({ data: { id: 'p-1', weights: { delivery: '40.00', quality: '30.00', price: '15.00', compliance: '15.00' }, thresholds: { a: '85.00', b: '70.00', c: '50.00' }, window_months: 12, updated_by: 'u-1', updated_at: null } });
  });
});

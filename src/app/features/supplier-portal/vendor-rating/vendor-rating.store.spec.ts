import { TestBed } from '@angular/core/testing';
import { VendorRatingApiService } from '@data-access/supplier-portal/vendor-rating-api.service';
import { DEFAULT_RATING_PROFILE, RatingProfile, Scorecard } from '@domain/supplier-portal/vendor-rating.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { pageOf, problemError } from '../../../../testing/supplier-portal';
import { VendorRatingStore } from './vendor-rating.store';

const profile: RatingProfile = { ...DEFAULT_RATING_PROFILE, id: 'p-1', updatedBy: null, updatedAt: null };

function setup(api: Partial<Record<keyof VendorRatingApiService, unknown>>) {
  TestBed.configureTestingModule({ providers: [VendorRatingStore, { provide: VendorRatingApiService, useValue: api }] });
  return TestBed.inject(VendorRatingStore);
}

describe('VendorRatingStore', () => {
  it('keeps the dashboard rows, their page and the distribution', () => {
    const distribution = { A: 1, B: 0, C: 0, BLOCKED: 1, UNRATED: 1, total: 3 };
    const dashboard = vi.fn(() => of({ page: pageOf([{ supplierId: 's-1' }, { supplierId: 's-2' }]), distribution }));
    const store = setup({ dashboard });

    store.loadDashboard({ tier: 'BLOCKED', page: 1 });

    expect(dashboard).toHaveBeenCalledWith({ tier: 'BLOCKED', page: 1 });
    expect(store.rows()).toHaveLength(2);
    expect(store.distribution()).toEqual(distribution);
    expect(store.rowsMeta().total).toBe(2);
    expect(store.loading()).toBe(false);
  });

  it('keeps the scorecard and the history of a supplier', () => {
    const card = { supplier: { id: 's-1' }, current: null, trend: [], profile: null } as unknown as Scorecard;
    const store = setup({ scorecard: vi.fn(() => of(card)), history: vi.fn(() => of(pageOf([{ id: 'snap-1' }]))) });

    store.loadScorecard('s-1');
    store.loadHistory('s-1', { perPage: 24 });

    expect(store.scorecard()).toBe(card);
    expect(store.history()).toHaveLength(1);
  });

  it('keeps the problem when the supplier is not in the active company', () => {
    const store = setup({ scorecard: vi.fn(() => throwError(() => problemError(404, { detail: 'Not found' }))) });

    store.loadScorecard('other');

    expect(store.scorecard()).toBeNull();
    expect(store.error()?.status).toBe(404);
  });

  it('answers true on a recalculation and the number of queued jobs on a recalculation of everyone', () => {
    const store = setup({ recalculate: vi.fn(() => of({ id: 'snap-1' })), recalculateAll: vi.fn(() => of(12)) });
    let ok = false;
    let queued: number | null = null;

    store.recalculate('s-1').subscribe((value) => (ok = value));
    store.recalculateAll().subscribe((value) => (queued = value));

    expect(ok).toBe(true);
    expect(queued).toBe(12);
    expect(store.saving()).toBe(false);
  });

  it('answers null when queueing fails', () => {
    const store = setup({ recalculateAll: vi.fn(() => throwError(() => problemError(403, {}))) });
    let queued: number | null = 5;

    store.recalculateAll().subscribe((value) => (queued = value));

    expect(queued).toBeNull();
    expect(store.error()?.status).toBe(403);
  });

  it('saves the profile and keeps the answer; a 422 keeps every business code', () => {
    const save = vi.fn().mockReturnValueOnce(of({ ...profile, windowMonths: 24 })).mockReturnValueOnce(
      throwError(() => problemError(422, { code: 'weights_must_sum_to_100', codes: ['weights_must_sum_to_100', 'window_out_of_range'] })),
    );
    const store = setup({ profile: vi.fn(() => of(profile)), saveProfile: save });
    store.loadProfile();
    expect(store.profile()?.windowMonths).toBe(12);

    let first = false;
    store.saveProfile({ ...DEFAULT_RATING_PROFILE, windowMonths: 24 }).subscribe((ok) => (first = ok));
    expect(first).toBe(true);
    expect(store.profile()?.windowMonths).toBe(24);

    let second = true;
    store.saveProfile(DEFAULT_RATING_PROFILE).subscribe((ok) => (second = ok));
    expect(second).toBe(false);
    expect(store.error()?.codes).toEqual(['weights_must_sum_to_100', 'window_out_of_range']);
    expect(store.profile()?.windowMonths).toBe(24);
  });
});

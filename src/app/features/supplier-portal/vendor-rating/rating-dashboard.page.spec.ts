import { TestBed } from '@angular/core/testing';
import { VendorRatingApiService } from '@data-access/supplier-portal/vendor-rating-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { RatingDashboardPageComponent } from './rating-dashboard.page';

const row = (patch: Record<string, unknown>) => ({
  supplierId: 's-1',
  supplierCode: 'F001',
  supplierName: 'Alfa Srl',
  tier: 'A',
  totalScore: 91.5,
  scoreDelta: 2.5,
  blockingIssues: 0,
  computedAt: '2028-03-01T10:00:00Z',
  ...patch,
});

const distribution = { A: 1, B: 0, C: 0, BLOCKED: 1, UNRATED: 0, total: 2 };

describe('RatingDashboardPageComponent', () => {
  const api = { dashboard: vi.fn(), recalculateAll: vi.fn() };
  const message = messageSpy();

  beforeEach(() => {
    vi.clearAllMocks();
    api.dashboard.mockReturnValue(of({ page: pageOf([row({}), row({ supplierId: 's-2', supplierName: 'Beta Sagl', tier: 'BLOCKED', totalScore: 30, scoreDelta: -4, blockingIssues: 2 })]), distribution }));
    api.recalculateAll.mockReturnValue(of(2));
    TestBed.configureTestingModule({ providers: [...screenProviders(message), { provide: VendorRatingApiService, useValue: api }, { provide: NzMessageService, useValue: message }] });
  });

  it('shows the tier distribution and a row per supplier with tier tag and scorecard link', async () => {
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="tier-card-A"] .count')?.textContent?.trim()).toBe('1');
    expect(root.querySelector('[data-testid="tier-card-BLOCKED"] .count')?.textContent?.trim()).toBe('1');
    const rows = bodyRows(root);
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-testid="tier-tag"]')?.textContent).toContain('VENDOR_RATING.TIER.A');
    expect(rows[1].querySelector('[data-testid="tier-tag"]')?.textContent).toContain('VENDOR_RATING.TIER.BLOCKED');
    expect(rows[1].querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/vendor-rating/s-2');
  });

  it('asks the first page with the default sort, and filters by the tier of the clicked card', async () => {
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);
    expect(api.dashboard).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, perPage: 25, sort: 'score', direction: 'desc', tier: null }));

    fixture.componentInstance.selectTier('BLOCKED');
    expect(api.dashboard).toHaveBeenLastCalledWith(expect.objectContaining({ tier: 'BLOCKED', page: 1 }));

    fixture.componentInstance.selectTier('BLOCKED');
    expect(api.dashboard).toHaveBeenLastCalledWith(expect.objectContaining({ tier: null }));
  });

  it('sorts names ascending and trims the search text', async () => {
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);

    fixture.componentInstance.form.patchValue({ sort: 'name', search: '  alfa ' });
    fixture.componentInstance.apply();

    expect(api.dashboard).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'name', direction: 'asc', search: 'alfa' }));
  });

  it('shows the empty state when no supplier was rated', async () => {
    api.dashboard.mockReturnValue(of({ page: pageOf([]), distribution: { ...distribution, A: 0, BLOCKED: 0, total: 0 } }));
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('VENDOR_RATING.DASHBOARD.EMPTY');
  });

  it('tells how many recalculations were queued', async () => {
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);

    fixture.componentInstance.recalculateAll();

    expect(api.recalculateAll).toHaveBeenCalledTimes(1);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('stays silent when the recalculation is refused and shows the problem instead', async () => {
    api.recalculateAll.mockReturnValue(throwError(() => problemError(403, { detail: 'Not allowed to recalculate' })));
    const fixture = TestBed.createComponent(RatingDashboardPageComponent);
    await settle(fixture);

    fixture.componentInstance.recalculateAll();
    await settle(fixture);

    expect(message.success).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="problem-alert"]')?.textContent).toContain('Not allowed to recalculate');
  });
});

import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { VendorRatingApiService } from '@data-access/supplier-portal/vendor-rating-api.service';
import { DEFAULT_RATING_PROFILE, Scorecard } from '@domain/supplier-portal/vendor-rating.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, pageOf, problemError, screenProviders } from '../../../../testing/supplier-portal';
import { SupplierScorecardPageComponent } from './supplier-scorecard.page';

const current = (patch: Record<string, unknown> = {}) => ({
  id: 'snap-1',
  supplierId: 's-1',
  periodFrom: '2027-04-01',
  periodTo: '2028-03-31',
  trigger: 'MANUAL',
  totalScore: 78.25,
  tier: 'B',
  previousScore: 80,
  previousTier: 'A',
  scoreDelta: -1.75,
  isLatest: true,
  kpis: [{ key: 'delivery', value: 80, weight: 40, effectiveWeight: 40, dataAvailable: true, sample: {} }],
  blockingReasons: [],
  computedAt: '2028-04-01T08:00:00Z',
  ...patch,
});

const card = (currentValue: unknown, trend: unknown[] = []): Scorecard =>
  ({
    supplier: { id: 's-1', code: 'F001', name: 'Alfa Srl', status: null, qualificationStatus: null },
    current: currentValue,
    trend,
    profile: DEFAULT_RATING_PROFILE,
  }) as unknown as Scorecard;

describe('SupplierScorecardPageComponent', () => {
  const api = { scorecard: vi.fn(), history: vi.fn(), recalculate: vi.fn() };
  const message = messageSpy();

  async function open(): Promise<{ root: HTMLElement; component: SupplierScorecardPageComponent }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/scorecard/s-1', SupplierScorecardPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { root: harness.routeNativeElement as HTMLElement, component };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    api.scorecard.mockReturnValue(of(card(current(), [{ snapshotId: 'snap-1', periodTo: '2028-03-31', computedAt: null, trigger: 'MANUAL', totalScore: 78.25, tier: 'B' }])));
    api.history.mockReturnValue(of(pageOf([{ id: 'snap-1', periodTo: '2028-03-31', trigger: 'MANUAL', totalScore: 78.25, tier: 'B', scoreDelta: -1.75 }])));
    api.recalculate.mockReturnValue(of({ id: 'snap-2' }));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'scorecard/:supplierId', component: SupplierScorecardPageComponent }]), { provide: VendorRatingApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  it('loads the scorecard and the last 24 snapshots of the supplier of the route', async () => {
    const { root } = await open();

    expect(api.scorecard).toHaveBeenCalledWith('s-1');
    expect(api.history).toHaveBeenCalledWith('s-1', { perPage: 24 });
    expect(root.textContent).toContain('F001 Alfa Srl');
    expect(root.querySelector('[data-testid="score-gauge"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="tier-tag"]')?.textContent).toContain('VENDOR_RATING.TIER.B');
    expect(root.querySelector('[data-testid="kpi-breakdown"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-testid="history-row"]')).toHaveLength(1);
    expect(root.querySelector('[data-testid="blocking-reasons"]')).toBeNull();
  });

  it('lists the blocking compliance issues of a blocked supplier', async () => {
    api.scorecard.mockReturnValue(of(card(current({ tier: 'BLOCKED', blockingReasons: [{ requirementId: 'r-1', code: 'DURC', reason: 'expired' }] }))));
    const { root } = await open();

    expect(root.querySelector('[data-testid="blocking-reasons"]')).not.toBeNull();
    expect(root.textContent).toContain('DURC: SUPPLIER_QUALIFICATION.REASON.expired');
  });

  it('tells that a supplier without a rating is not rated yet, and that there is no trend', async () => {
    api.scorecard.mockReturnValue(of(card(null)));
    const { root } = await open();

    expect(root.querySelector('[data-testid="not-rated"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="score-gauge"]')).toBeNull();
    expect(root.querySelector('[data-testid="trend-empty"]')).not.toBeNull();
  });

  it('recalculates, reloads the scorecard and tells the user', async () => {
    const { component } = await open();

    component.recalculate();

    expect(api.recalculate).toHaveBeenCalledWith('s-1');
    expect(api.scorecard).toHaveBeenCalledTimes(2);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('shows the problem when the supplier belongs to another company', async () => {
    api.scorecard.mockReturnValue(throwError(() => problemError(404, { detail: 'Not found' })));
    const { root } = await open();

    expect(root.querySelector('[data-testid="problem-alert"]')).not.toBeNull();
  });
});

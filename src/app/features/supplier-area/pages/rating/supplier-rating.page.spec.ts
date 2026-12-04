import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierRatingRepository } from '../../data-access/repositories/supplier-rating-billing.repositories';
import { VendorRating } from '../../domain/rating.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierRatingPageComponent } from './supplier-rating.page';

function rating(overrides: Partial<VendorRating> = {}): VendorRating {
  return {
    rated: true,
    tier: 'B',
    totalScore: 82.5,
    previousTier: 'A',
    scoreDelta: -3.5,
    periodFrom: '2030-01-01',
    periodTo: '2030-03-31',
    computedAt: '2030-04-01T08:00:00Z',
    thresholds: { a: 90, b: 75, c: 60 },
    kpis: [
      { key: 'delivery', value: 88, weight: 40, effectiveWeight: 40, dataAvailable: true, sample: { on_time: 9, total: 10 } },
      { key: 'price', value: null, weight: 20, effectiveWeight: null, dataAvailable: false, sample: {} },
    ],
    blockingReasons: [],
    hints: [{ code: 'low_otif', kpi: 'delivery', severity: 'medium', params: {}, message: 'Deliver on time' }],
    ...overrides,
  };
}

describe('SupplierRatingPageComponent', () => {
  let repository: { rating: ReturnType<typeof vi.fn> };

  async function setup(): Promise<ComponentFixture<SupplierRatingPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierRatingPageComponent],
      providers: [
        { provide: SupplierRatingRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierRatingPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    repository = { rating: vi.fn().mockReturnValue(of(rating())) };
  });

  it('shows the tier, the score and the change since the last period', async () => {
    const fixture = await setup();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('VENDOR_RATING.TIER.B.NAME');
    expect(text).toMatch(/82[.,]5/);
    expect(text).toMatch(/-3[.,]5/);
    expect(text).toContain('VENDOR_RATING.TIER.A.NAME');
  });

  it('shows a card per KPI and says when a KPI has no data', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.querySelectorAll('[data-kpi]')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('[data-kpi="price"]').textContent).toContain('VENDOR_RATING.KPI.NO_DATA');
    expect(fixture.nativeElement.querySelector('[data-kpi="delivery"]').textContent).toContain('VENDOR_RATING.SAMPLE.ON_TIME');
  });

  it('lists the improvement hints, using the server sentence when the dictionary has no text', async () => {
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('Deliver on time');
  });

  it('warns about the documents that block the supplier', async () => {
    repository.rating.mockReturnValue(
      of(rating({ blockingReasons: [{ requirementId: 'r1', code: 'DURC', reason: 'expired' }] })),
    );
    const fixture = await setup();
    const alert = fixture.nativeElement.querySelector('nz-alert[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('SUPPLIER_QUALIFICATION.REASON.expired');
  });

  it('says the supplier is not rated yet', async () => {
    repository.rating.mockReturnValue(of(rating({ rated: false, tier: null, totalScore: null, kpis: [], hints: [] })));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('VENDOR_RATING.PORTAL.NOT_RATED');
  });

  it('shows an error with a retry when the rating cannot be loaded', async () => {
    repository.rating.mockReturnValue(throwError(() => httpError(500)));
    const fixture = await setup();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
    repository.rating.mockReturnValue(of(rating()));
    (fixture.nativeElement.querySelector('button.retry') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('VENDOR_RATING.TIER.B.NAME');
  });
});

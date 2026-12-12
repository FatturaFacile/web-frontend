import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { PoEligibility, PoEvaluation, SupplierProfile } from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierCertificationsTabComponent } from './supplier-certifications-tab.component';
import { SupplierDetailPageComponent } from './supplier-detail-page.component';
import { SupplierOnboardingTabComponent } from './supplier-onboarding-tab.component';
import { SupplierProfileTabComponent } from './supplier-profile-tab.component';
import { SupplierRatingTabComponent } from './supplier-rating-tab.component';

const PROFILE = {
  supplier_id: 'sup-1',
  supplier_code: 'SUP-001',
  company_name: 'Alpha Mechanics GmbH',
  master_status: 'qualified',
  rating_score: 88,
  rating_tier: 'A',
  profile: { country_code: 'CH' },
  addresses: [],
  contacts: [],
} as unknown as SupplierProfile;

function evaluation(overrides: Partial<PoEvaluation>): PoEvaluation {
  return {
    supplier_id: 'sup-1',
    stage: 'issue',
    mode: 'block',
    eligible: true,
    issues: [],
    override: null,
    rating: { score: 88, tier: 'A' },
    ...overrides,
  };
}

function eligibility(issue: PoEvaluation): PoEligibility {
  const ok = evaluation({});
  return { create: ok, approve: ok, issue, payment: ok } as unknown as PoEligibility;
}

describe('SupplierDetailPageComponent', () => {
  let fixture: ComponentFixture<SupplierDetailPageComponent>;
  let api: {
    profile: ReturnType<typeof vi.fn>;
    eligibility: ReturnType<typeof vi.fn>;
  };

  function create(): void {
    TestBed.configureTestingModule({
      imports: [SupplierDetailPageComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: SupplierMasterApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: 'sup-1' })) } },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });
    // The tabs have their own specs; the page is tested with their elements left empty.
    TestBed.overrideComponent(SupplierDetailPageComponent, {
      remove: {
        imports: [
          SupplierProfileTabComponent,
          SupplierCertificationsTabComponent,
          SupplierOnboardingTabComponent,
          SupplierRatingTabComponent,
        ],
      },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });

    fixture = TestBed.createComponent(SupplierDetailPageComponent);
    fixture.detectChanges();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      profile: vi.fn().mockReturnValue(of(PROFILE)),
      eligibility: vi.fn().mockReturnValue(of(eligibility(evaluation({})))),
    };
  });

  it('loads the profile and the purchase order eligibility of the supplier in the route', () => {
    create();

    expect(api.profile).toHaveBeenCalledWith('sup-1');
    expect(api.eligibility).toHaveBeenCalledWith('sup-1');
  });

  it('shows the status, country and rating badges and the four tabs once the profile is loaded', () => {
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-testid="detail-badges"]')?.textContent).toContain('supplier_master.status.qualified');
    expect(element.querySelector('[data-testid="detail-badges"]')?.textContent).toContain('supplier_master.country.CH');
    expect(element.querySelector('[data-testid="detail-badges"]')?.textContent).toContain('88');
    expect(element.querySelector('[data-testid="detail-tabs"]')).not.toBeNull();
    expect(element.textContent).toContain('supplier_master.tab.certifications');
    expect(element.textContent).toContain('supplier_master.tab.rating');
    expect(element.textContent).toContain('Alpha Mechanics GmbH');
  });

  it('flags the supplier as blocked for purchase orders only when issuing is blocked', () => {
    create();
    expect(fixture.nativeElement.textContent).not.toContain('supplier_master.badge.poBlocked');
  });

  it('shows the purchase order block badge when an issue stops order issuing', () => {
    api.eligibility.mockReturnValue(
      of(
        eligibility(
          evaluation({
            eligible: false,
            issues: [{ code: 'certification_expired', severity: 'block' }],
          }),
        ),
      ),
    );
    create();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('supplier_master.badge.poBlocked');
  });

  it('shows the load error instead of the tabs when the profile cannot be loaded', () => {
    api.profile.mockReturnValue(throwError(() => ({ error: { message: 'Not found' } })));
    create();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('supplier_master.detail.loadError');
    expect(element.querySelector('[data-testid="detail-tabs"]')).toBeNull();
  });
});

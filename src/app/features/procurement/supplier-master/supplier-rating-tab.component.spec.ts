import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { PoEligibility, PoOverride, RatingCurrent, RatingSnapshot } from '@domain/procurement/supplier-master.models';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { SupplierDetailStore } from './supplier-detail.store';
import { SupplierRatingTabComponent } from './supplier-rating-tab.component';

interface RatingInternals {
  breakdown: () => { component: string; value: number | null; weight: number; contribution: string }[];
  recent: () => RatingSnapshot[];
  points: () => unknown[];
  selectedStages: { (): string[]; set: (value: string[]) => void };
  reason: { (): string; set: (value: string) => void };
  reasonTooShort: () => boolean;
  canGrant: () => boolean;
  beforeToday: (date: Date) => boolean;
  recalculate: () => void;
  grant: () => void;
  revoke: (override: PoOverride) => void;
  stateOf: (stage: string) => string;
}

const RATING = {
  rated: true,
  score: 82,
  tier: 'B',
  components: { otif: 90, quality: 80, price: 70, compliance: null },
  weights: { otif: 35, quality: 30, price: 20, compliance: 15 },
  sample: null,
  eligibility: {},
} as unknown as RatingCurrent;

const OK_STAGE = { supplier_id: 'sup-1', mode: 'warn', eligible: true, issues: [], override: null, rating: { score: 82, tier: 'B' } };
const ELIGIBILITY = {
  create: { ...OK_STAGE, stage: 'create' },
  approve: { ...OK_STAGE, stage: 'approve' },
  issue: { ...OK_STAGE, stage: 'issue' },
  payment: { ...OK_STAGE, stage: 'payment' },
} as unknown as PoEligibility;

function snapshot(index: number): RatingSnapshot {
  return {
    id: `snap-${index}`,
    calculated_at: `2026-0${(index % 9) + 1}-01T00:00:00Z`,
    trigger: 'scheduled',
    score: 60 + index,
    tier: 'B',
    components: { otif: 80, quality: 80, price: 80, compliance: 80 },
    weights: null,
    sample: null,
  } as RatingSnapshot;
}

describe('SupplierRatingTabComponent', () => {
  let fixture: ComponentFixture<SupplierRatingTabComponent>;
  let tab: RatingInternals;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      rating: vi.fn().mockReturnValue(of(RATING)),
      ratingHistory: vi.fn().mockReturnValue(of(Array.from({ length: 10 }, (_, i) => snapshot(i)))),
      eligibility: vi.fn().mockReturnValue(of(ELIGIBILITY)),
      overrides: vi.fn().mockReturnValue(of([])),
      profile: vi.fn().mockReturnValue(of({})),
      recalculateRating: vi.fn().mockReturnValue(of({ rated: 1 })),
      grantOverride: vi.fn().mockReturnValue(of({ id: 'ovr-1' })),
      revokeOverride: vi.fn().mockReturnValue(of({ id: 'ovr-1' })),
    };
    message = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [SupplierRatingTabComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        SupplierDetailStore,
        { provide: SupplierMasterApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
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

    TestBed.inject(SupplierDetailStore).select('sup-1');
    fixture = TestBed.createComponent(SupplierRatingTabComponent);
    fixture.detectChanges();
    tab = fixture.componentInstance as unknown as RatingInternals;
  });

  it('loads the rating, its history, the eligibility and the overrides of the supplier', () => {
    expect(api['rating']).toHaveBeenCalledWith('sup-1');
    expect(api['ratingHistory']).toHaveBeenCalledWith('sup-1');
    expect(api['eligibility']).toHaveBeenCalledWith('sup-1');
    expect(api['overrides']).toHaveBeenCalledWith('sup-1');
  });

  it('breaks the score down into weighted contributions and shows a dash for a missing component', () => {
    const rows = tab.breakdown();

    expect(rows.map((row) => row.component)).toEqual(['otif', 'quality', 'price', 'compliance']);
    expect(rows[0]).toMatchObject({ value: 90, weight: 35, contribution: '31.5' });
    expect(rows[1].contribution).toBe('24.0');
    expect(rows[3]).toMatchObject({ value: null, contribution: '—' });
  });

  it('lists the eight most recent snapshots newest first', () => {
    expect(tab.recent()).toHaveLength(8);
    expect(tab.recent()[0].id).toBe('snap-9');
    expect(tab.points().length).toBe(10);
  });

  it('only allows granting an override with a stage and a reason of at least ten characters', () => {
    expect(tab.canGrant()).toBe(false);

    tab.selectedStages.set(['issue']);
    tab.reason.set('short');
    expect(tab.reasonTooShort()).toBe(true);
    expect(tab.canGrant()).toBe(false);

    tab.reason.set('Strategic supplier, audit scheduled');
    expect(tab.reasonTooShort()).toBe(false);
    expect(tab.canGrant()).toBe(true);
  });

  it('grants an override, resets the form and refreshes the supplier', () => {
    tab.selectedStages.set(['issue', 'payment']);
    tab.reason.set('  Strategic supplier, audit scheduled  ');

    tab.grant();

    expect(api['grantOverride']).toHaveBeenCalledWith('sup-1', {
      actions: ['issue', 'payment'],
      reason: 'Strategic supplier, audit scheduled',
      valid_until: null,
    });
    expect(message.success).toHaveBeenCalledWith('supplier_master.override.granted');
    expect(tab.selectedStages()).toEqual([]);
    expect(tab.reason()).toBe('');
    expect(api['profile']).toHaveBeenCalledWith('sup-1');
  });

  it('does not call the API when the override form is incomplete', () => {
    tab.grant();

    expect(api['grantOverride']).not.toHaveBeenCalled();
  });

  it('revokes an override and recalculates the rating on request', () => {
    tab.revoke({ id: 'ovr-1' } as PoOverride);
    expect(api['revokeOverride']).toHaveBeenCalledWith('ovr-1');
    expect(message.success).toHaveBeenCalledWith('supplier_master.override.revokedDone');

    tab.recalculate();
    expect(api['recalculateRating']).toHaveBeenCalledWith('sup-1');
    expect(message.success).toHaveBeenCalledWith('supplier_master.rating.recalculated');
  });

  it('reads the eligibility state of each stage and disables past dates for the expiry', () => {
    expect(tab.stateOf('issue')).toBe('ok');

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);

    expect(tab.beforeToday(yesterday)).toBe(true);
    expect(tab.beforeToday(tomorrow)).toBe(false);
  });
});

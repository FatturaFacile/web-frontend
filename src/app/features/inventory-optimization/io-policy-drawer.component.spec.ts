import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, IO_QUADRANTS, IoPolicies, IoPolicy, IoServiceLevels } from '@core';
import { IoPolicyDrawerComponent } from './io-policy-drawer.component';
import { InventoryOptimizationStore } from './io.store';

const levels = IO_QUADRANTS.reduce(
  (all, quadrant) => ({ ...all, [quadrant]: 95 }),
  {} as IoServiceLevels,
);

function policy(overrides: Partial<IoPolicy> = {}): IoPolicy {
  return {
    id: 'p1',
    warehouse_id: null,
    abc_criterion: 'revenue',
    abc_a_pct: 80,
    abc_b_pct: 15,
    abc_c_pct: 5,
    lookback_months: 12,
    xyz_x_max_cv: 0.5,
    xyz_y_max_cv: 1,
    intermittent_zero_ratio: 0.4,
    croston_alpha: 0.1,
    service_levels: levels,
    excess_stock_days: 180,
    ordering_cost: 40,
    holding_cost_rate_pct: 20,
    review_period_days: 7,
    default_lead_time_days: 14,
    is_active: true,
    ...overrides,
  };
}

interface DrawerInternals {
  draft(): Record<string, unknown> | null;
  scope(): string;
  errors(): string[];
  patchNumber(field: string, value: number | null): void;
  patchLevel(quadrant: string, value: number | null): void;
  selectScope(scope: string): void;
  save(): Promise<void>;
}

describe('IoPolicyDrawerComponent', () => {
  let fixture: ComponentFixture<IoPolicyDrawerComponent>;
  const policies: IoPolicies = {
    default: policy(),
    warehouses: [policy({ id: 'p2', warehouse_id: 'w1', abc_a_pct: 70, abc_b_pct: 20, abc_c_pct: 10 })],
  };
  const store = {
    policies: signal<IoPolicies | null>(policies),
    warehouses: signal([{ id: 'w1', label: 'Lugano' }]),
    warehouseId: signal<string | null>(null),
    busy: signal(false),
    savePolicy: vi.fn(),
  };

  const drawer = (): DrawerInternals => fixture.componentInstance as unknown as DrawerInternals;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const openDrawer = async (): Promise<void> => {
    fixture.componentRef.setInput('open', true);
    await settle();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    store.warehouseId.set(null);
    store.savePolicy.mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [IoPolicyDrawerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: InventoryOptimizationStore, useValue: store },
        {
          provide: I18nService,
          useValue: {
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(IoPolicyDrawerComponent);
    await settle();
  });

  it('starts from the default policy of the company when it opens', async () => {
    await openDrawer();

    expect(drawer().scope()).toBe('');
    expect(drawer().draft()).toMatchObject({ abc_a_pct: 80, warehouse_id: null });
    expect(document.body.querySelector('[data-test="policy-save"]')).not.toBeNull();
    expect(document.body.querySelectorAll('nz-input-number').length).toBeGreaterThanOrEqual(18);
  });

  it('starts from the policy of the selected warehouse', async () => {
    store.warehouseId.set('w1');
    await openDrawer();

    expect(drawer().scope()).toBe('w1');
    expect(drawer().draft()).toMatchObject({ abc_a_pct: 70, warehouse_id: 'w1' });
  });

  it('falls back to the default for a warehouse without its own policy', async () => {
    await openDrawer();

    drawer().selectScope('w9');

    expect(drawer().draft()).toMatchObject({ abc_a_pct: 80, warehouse_id: 'w9' });
  });

  it('blocks the save while the ABC shares do not add up to 100', async () => {
    await openDrawer();

    drawer().patchNumber('abc_a_pct', 90);
    await settle();

    expect(drawer().errors()).toContain('MEIO.UI.policy.abcSum');
    expect(
      (document.body.querySelector('[data-test="policy-save"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(document.body.querySelector('[data-test="policy-error"]')).not.toBeNull();

    await drawer().save();
    expect(store.savePolicy).not.toHaveBeenCalled();
  });

  it('rejects a service level outside the allowed range', async () => {
    await openDrawer();

    drawer().patchLevel('AX', 100);

    expect(drawer().errors()).toContain('MEIO.UI.policy.range');
  });

  it('saves the edited policy and closes the drawer', async () => {
    await openDrawer();
    drawer().patchNumber('lookback_months', 24);

    await drawer().save();
    await settle();

    expect(store.savePolicy).toHaveBeenCalledWith(
      expect.objectContaining({ lookback_months: 24, warehouse_id: null }),
    );
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('keeps the drawer open when the API refuses the policy', async () => {
    store.savePolicy.mockResolvedValue(false);
    await openDrawer();

    await drawer().save();

    expect(fixture.componentInstance.open()).toBe(true);
  });
});

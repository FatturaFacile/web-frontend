import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  I18nService,
  IO_QUADRANTS,
  IoAnalytics,
  IoServiceLevels,
  IoSimulation,
} from '@core';
import { IoCapitalComponent } from './io-capital.component';
import { InventoryOptimizationStore } from './io.store';

const levels = IO_QUADRANTS.reduce(
  (all, quadrant) => ({ ...all, [quadrant]: 95 }),
  {} as IoServiceLevels,
);

const analytics: IoAnalytics = {
  currency: 'CHF',
  immobilized_capital: 12000,
  inventory_turnover_ratio: 4.2,
  days_sales_of_inventory: 87,
  cogs_annual: 50000,
  average_inventory_value: 11900,
  slob: {
    total_value: 800,
    share_pct: 6.7,
    dead_stock_z_value: 300,
    buckets: [
      { key: '90', min_days: 90, value: 500, item_count: 3 },
      { key: '180', min_days: 180, value: 300, item_count: 1 },
    ],
  },
  safety_stock_value: 1000,
};

function simulationOf(delta: number): IoSimulation {
  return {
    currency: 'CHF',
    current: { safety_stock_value: 1000, average_inventory_value: 9000 },
    projected: { safety_stock_value: 1000 + delta, average_inventory_value: 9000 + delta },
    delta_working_capital: delta,
    quadrants: [
      {
        quadrant: 'AX',
        current_service_level_pct: 95,
        new_service_level_pct: 99,
        current_safety_stock_value: 400,
        projected_safety_stock_value: 400 + delta,
        delta,
      },
    ],
  };
}

function fakeStore() {
  return {
    analytics: signal<IoAnalytics | null>(analytics),
    analyticsLoading: signal(false),
    simulationLevels: signal<IoServiceLevels | null>(levels),
    simulation: signal<IoSimulation | null>(simulationOf(500)),
    simulating: signal(false),
    simulationChanged: signal(true),
    busy: signal(false),
    setServiceLevel: vi.fn(),
    resetSimulation: vi.fn(),
    applySimulation: vi.fn(),
  };
}

describe('IoCapitalComponent', () => {
  let store: ReturnType<typeof fakeStore>;
  let fixture: ComponentFixture<IoCapitalComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (test: string): string =>
    root().querySelector(`[data-test="${test}"]`)?.textContent ?? '';
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    store = fakeStore();
    await TestBed.configureTestingModule({
      imports: [IoCapitalComponent],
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
    fixture = TestBed.createComponent(IoCapitalComponent);
    await settle();
  });

  it('shows the capital KPIs with their currency', () => {
    expect(text('kpi-capital')).toContain('CHF');
    expect(text('kpi-itr')).toContain('4.20');
    expect(text('kpi-slob')).toContain('800');
    expect(text('kpi-safety')).toContain('1,000');
  });

  it('draws one row per slow-moving bucket plus the dead stock row', () => {
    const rows = root().querySelectorAll('nz-table')[0].querySelectorAll('tbody tr');

    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('MEIO.V.slob_90');
    expect(rows[2].textContent).toContain('MEIO.UI.capital.deadStockZ');
  });

  it('shows an empty message without analytics', async () => {
    store.analytics.set(null);
    await settle();

    expect(root().querySelector('[data-test="kpi-capital"]')).toBeNull();
    expect(root().textContent).toContain('MEIO.UI.common.empty');
  });

  it('has a slider for each quadrant', () => {
    expect(root().querySelectorAll('nz-slider')).toHaveLength(9);
    expect(root().querySelector('[data-test="slider-AX"]')).not.toBeNull();
  });

  it('shows a cost increase with a plus sign and a saving with a minus sign', async () => {
    expect(text('sim-delta')).toContain('+500');
    expect(root().querySelector('.io-delta--up')).not.toBeNull();

    store.simulation.set(simulationOf(-300));
    await settle();

    expect(text('sim-delta')).toContain('-300');
    expect(root().querySelector('.io-delta--down')).not.toBeNull();
  });

  it('resets the sliders', () => {
    (root().querySelector('[data-test="sim-reset"]') as HTMLButtonElement).click();

    expect(store.resetSimulation).toHaveBeenCalledTimes(1);
  });

  it('disables apply while the store is busy', async () => {
    expect((root().querySelector('[data-test="sim-apply"]') as HTMLButtonElement).disabled).toBe(
      false,
    );

    store.busy.set(true);
    await settle();

    expect((root().querySelector('[data-test="sim-apply"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('explains that the sliders match the policy', async () => {
    store.simulationChanged.set(false);
    store.simulation.set(null);
    await settle();

    expect(root().querySelector('[data-test="sim-nochange"]')).not.toBeNull();
  });
});

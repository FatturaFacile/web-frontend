import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, IO_QUADRANTS, IoMatrix, IoServiceLevels, IoSimulation } from '@core';
import { IoCapitalComponent } from './io-capital.component';
import { IoMatrixComponent } from './io-matrix.component';
import { InventoryOptimizationStore } from './io.store';

const levels = IO_QUADRANTS.reduce(
  (all, quadrant) => ({ ...all, [quadrant]: 95 }),
  {} as IoServiceLevels,
);

const matrix: IoMatrix = {
  period_year: 2026,
  period_month: 12,
  calculated_at: '2026-12-01T03:00:00Z',
  totals: { items: 7, stock_value: 5000, intermittent_count: 1 },
  quadrants: IO_QUADRANTS.map((quadrant) => ({
    quadrant,
    abc_class: quadrant[0],
    xyz_class: quadrant[1],
    item_count: quadrant === 'AX' ? 4 : 0,
    stock_value: quadrant === 'AX' ? 4000 : 0,
    share_pct: quadrant === 'AX' ? 80 : 0,
    service_level_pct: 99,
    z_score: 2.33,
    intermittent_count: quadrant === 'AZ' ? 1 : 0,
  })),
};

const simulation: IoSimulation = {
  currency: 'CHF',
  current: { safety_stock_value: 1000, average_inventory_value: 9000 },
  projected: { safety_stock_value: 1500, average_inventory_value: 9500 },
  delta_working_capital: 500,
  quadrants: [],
};

function fakeStore() {
  return {
    matrix: signal<IoMatrix | null>(matrix),
    matrixLoading: signal(false),
    quadrant: signal<string | null>(null),
    matrixItems: signal([]),
    matrixItemsMeta: signal({ current_page: 1, last_page: 1, per_page: 25, total: 0 }),
    matrixItemsLoading: signal(false),
    openQuadrant: vi.fn(),
    analytics: signal({
      currency: 'CHF',
      immobilized_capital: 12000,
      inventory_turnover_ratio: 4.2,
      days_sales_of_inventory: 87,
      cogs_annual: 50000,
      average_inventory_value: 11900,
      slob: { total_value: 800, share_pct: 6.7, dead_stock_z_value: 300, buckets: [] },
      safety_stock_value: 1000,
    }),
    analyticsLoading: signal(false),
    simulationLevels: signal<IoServiceLevels | null>(levels),
    simulation: signal<IoSimulation | null>(simulation),
    simulating: signal(false),
    simulationChanged: signal(true),
    busy: signal(false),
    setServiceLevel: vi.fn(),
    resetSimulation: vi.fn(),
    applySimulation: vi.fn(),
  };
}

describe('inventory optimization components', () => {
  let store: ReturnType<typeof fakeStore>;

  beforeEach(() => {
    store = fakeStore();
    TestBed.configureTestingModule({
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
    });
  });

  it('shows the nine quadrants with their counts and opens one on click', () => {
    const fixture = TestBed.createComponent(IoMatrixComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('button.io-cell')).toHaveLength(9);
    const cell = root.querySelector('[data-test="cell-AX"]') as HTMLButtonElement;
    expect(cell.textContent).toContain('MEIO.V.AX');
    expect(root.querySelector('[data-test="croston-AZ"]')).not.toBeNull();
    expect(root.querySelector('[data-test="croston-AX"]')).toBeNull();

    cell.click();
    expect(store.openQuadrant).toHaveBeenCalledWith('AX');
  });

  it('shows the capital KPIs, the signed cash impact and applies the simulation', () => {
    const fixture = TestBed.createComponent(IoCapitalComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="kpi-capital"]')?.textContent).toContain('CHF');
    expect(root.querySelectorAll('nz-slider')).toHaveLength(9);
    expect(root.querySelector('[data-test="sim-delta"]')?.textContent).toContain('+500');
    expect((root.querySelector('[data-test="sim-apply"]') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('disables apply and reset while the sliders match the policy', () => {
    store.simulationChanged.set(false);
    store.simulation.set(null);
    const fixture = TestBed.createComponent(IoCapitalComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect((root.querySelector('[data-test="sim-apply"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((root.querySelector('[data-test="sim-reset"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(root.querySelector('[data-test="sim-nochange"]')).not.toBeNull();
  });
});

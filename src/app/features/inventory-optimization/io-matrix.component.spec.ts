import { ANIMATION_MODULE_TYPE, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, IO_QUADRANTS, IoClassification, IoMatrix } from '@core';
import { IoMatrixComponent } from './io-matrix.component';
import { InventoryOptimizationStore } from './io.store';

function matrixOf(overrides: Partial<IoMatrix> = {}): IoMatrix {
  return {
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
    ...overrides,
  };
}

function item(id: string, overrides: Partial<IoClassification> = {}): IoClassification {
  return {
    id,
    stock_item_id: `item-${id}`,
    sku: `SKU-${id}`,
    name: `Item ${id}`,
    warehouse_id: null,
    warehouse_name: null,
    abc_class: 'A',
    xyz_class: 'X',
    combined_quadrant: 'AX',
    metric_value: 1200,
    cumulative_share_pct: 35.5,
    mean_demand: 10,
    std_dev_demand: 2,
    coefficient_of_variation: 0.2,
    is_intermittent_croston: false,
    croston_demand_rate: null,
    target_service_level_pct: 99,
    z_score: 2.33,
    stock_value: 800,
    ...overrides,
  };
}

function fakeStore() {
  return {
    matrix: signal<IoMatrix | null>(matrixOf()),
    matrixLoading: signal(false),
    quadrant: signal<string | null>(null),
    matrixItems: signal<IoClassification[]>([]),
    matrixItemsMeta: signal({ current_page: 1, last_page: 1, per_page: 25, total: 0 }),
    matrixItemsLoading: signal(false),
    openQuadrant: vi.fn(),
  };
}

describe('IoMatrixComponent', () => {
  let store: ReturnType<typeof fakeStore>;
  let fixture: ComponentFixture<IoMatrixComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    store = fakeStore();
    await TestBed.configureTestingModule({
      imports: [IoMatrixComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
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
    fixture = TestBed.createComponent(IoMatrixComponent);
    await settle();
  });

  it('draws the nine quadrants and the totals', () => {
    expect(root().querySelectorAll('button.io-cell')).toHaveLength(9);
    expect(root().querySelector('[data-test="matrix-totals"]')?.textContent).toContain(
      'MEIO.UI.matrix.totals',
    );
    expect(root().querySelector('[data-test="matrix-empty"]')).toBeNull();
  });

  it('marks the quadrants with intermittent demand only', () => {
    expect(root().querySelector('[data-test="croston-AZ"]')).not.toBeNull();
    expect(root().querySelector('[data-test="croston-AX"]')).toBeNull();
  });

  it('opens a quadrant when its cell is clicked', () => {
    (root().querySelector('[data-test="cell-BY"]') as HTMLButtonElement).click();

    expect(store.openQuadrant).toHaveBeenCalledWith('BY');
  });

  it('highlights the open quadrant', async () => {
    store.quadrant.set('AX');
    await settle();

    expect(
      (root().querySelector('[data-test="cell-AX"]') as HTMLElement).classList.contains(
        'io-cell--active',
      ),
    ).toBe(true);
    expect(
      (root().querySelector('[data-test="cell-AY"]') as HTMLElement).classList.contains(
        'io-cell--active',
      ),
    ).toBe(false);
  });

  it('tells that nothing was calculated yet', async () => {
    store.matrix.set(
      matrixOf({ calculated_at: null, totals: { items: 0, stock_value: 0, intermittent_count: 0 } }),
    );
    await settle();

    expect(root().querySelector('[data-test="matrix-empty"]')).not.toBeNull();
  });

  it('lists the items of the open quadrant with the Croston tag', async () => {
    store.matrixItems.set([
      item('1'),
      item('2', { is_intermittent_croston: true, croston_demand_rate: 0.75 }),
    ]);
    store.quadrant.set('AX');
    await settle();

    const rows = document.body.querySelectorAll('nz-drawer tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row]), .ant-drawer tbody tr:not([nz-table-measure-row]):not([nz-table-fixed-row])');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('SKU-1');
    expect(rows[0].textContent).not.toContain('MEIO.UI.matrix.croston');
    expect(rows[1].textContent).toContain('MEIO.UI.matrix.croston');
    expect(rows[1].textContent).toContain('0.75');
  });

  it('searches inside the quadrant when enter is pressed', async () => {
    store.quadrant.set('AX');
    await settle();

    const search = document.body.querySelector('[data-test="matrix-search"]') as HTMLInputElement;
    search.value = 'SKU-9';
    search.dispatchEvent(new Event('input'));
    search.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));

    expect(store.openQuadrant).toHaveBeenCalledWith('AX', { search: 'SKU-9' });
  });
});

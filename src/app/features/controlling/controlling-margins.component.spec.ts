import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingMarginsComponent } from './controlling-margins.component';

interface Row {
  key: string;
  label: string;
  abc_class: string;
  metrics: { quantity: string; net_revenue: string; direct_cogs: string; margin: string; margin_percent: string };
}

interface Internals {
  groupBy: { (): string };
  colDimension: { set: (value: string) => void };
  drill: () => { dimension: string; value: string; label: string }[];
  sort: () => { field: string; direction: string };
  loading: () => boolean;
  summary: () => unknown;
  rows: () => Row[];
  canDrill: () => boolean;
  kpis: () => { key: string; value: number; percent: boolean; delta: number | null; good: boolean }[];
  bubbles: () => { key: string; quadrant: string; x: number; y: number }[];
  zeroLine: () => number;
  paretoBars: () => { key: string; abc: string; h: number }[];
  paretoLine: () => string;
  switchDimension: (dimension: string) => void;
  drillInto: (row: Row) => void;
  trimDrill: (index: number) => void;
  resetDrill: () => void;
  sortBy: (field: string) => void;
  clamp: (value: number) => number;
  color: (quadrant: string) => string;
  cell: (row: string, col: string) => number | null;
  heat: (row: string, col: string) => string;
}

const row = (key: string, revenue: string, percent: string): Row => ({
  key,
  label: key.toUpperCase(),
  abc_class: 'A',
  metrics: { quantity: '1', net_revenue: revenue, direct_cogs: '0', margin: String((Number(revenue) * Number(percent)) / 100), margin_percent: percent },
});

const summary = {
  totals: {
    net_revenue: '1000',
    direct_cogs: '600',
    allocated_overheads: '100',
    gross_margin: '400',
    gross_margin_percent: '40',
    commercial_margin: '300',
    full_industrial_margin: '200',
    credit_note_incidence_percent: '2.5',
  },
  deltas: {
    net_revenue: { delta: '50', delta_percent: '5' },
    direct_cogs: { delta: '30', delta_percent: '3' },
    gross_margin_percent: { delta: '1.5', delta_percent: '0' },
  },
};

describe('ControllingMarginsComponent', () => {
  const api = {
    getMarginSummary: vi.fn(),
    exploreMargins: vi.fn(),
    getMarginPareto: vi.fn(),
    getMarginMatrix: vi.fn(),
  };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const explore = {
    data: [row('big-good', '1000', '40'), row('big-weak', '900', '5'), row('small', '100', '30'), row('loss', '300', '-10')],
    totals: { margin_percent: '20' },
    next_dimensions: ['product_family', 'customer'],
  };

  const create = (): Internals => {
    const fixture = TestBed.createComponent(ControllingMarginsComponent);
    fixture.detectChanges();
    TestBed.tick();
    vi.advanceTimersByTime(200);
    return fixture.componentInstance as unknown as Internals;
  };

  const settle = (): void => {
    TestBed.tick();
    vi.advanceTimersByTime(200);
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.getMarginSummary.mockReturnValue(of({ data: summary }));
    api.exploreMargins.mockReturnValue(of(explore));
    api.getMarginPareto.mockReturnValue(
      of({
        data: {
          class_counts: { A: 1, B: 1, C: 2 },
          curve: [
            { key: 'a', label: 'A', abc_class: 'A', net_revenue: '1000', cumulative_share: '50' },
            { key: 'b', label: 'B', abc_class: 'B', net_revenue: '500', cumulative_share: '100' },
          ],
        },
      }),
    );
    api.getMarginMatrix.mockReturnValue(
      of({
        data: {
          columns: [{ key: 'ch', label: 'CH' }],
          rows: [{ key: 'r1', label: 'R1' }],
          cells: [
            { row: 'r1', col: 'ch', value: '50' },
            { row: 'r2', col: 'ch', value: '-100' },
          ],
        },
      }),
    );
    await TestBed.configureTestingModule({
      providers: [provideNzIcons(icons), { provide: ControllingApiService, useValue: api }, { provide: TranslateService, useValue: translate }],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the summary, the explorer, the Pareto and the matrix once the filters settle', () => {
    const component = create();

    expect(api.getMarginSummary).toHaveBeenCalledTimes(1);
    expect(api.exploreMargins).toHaveBeenCalledWith(
      expect.objectContaining({ group_by: 'product_family', per_page: 500, sort: 'net_revenue', direction: 'desc', drill_path: [] }),
    );
    expect(api.getMarginMatrix).toHaveBeenCalledWith(expect.objectContaining({ row_dimension: 'product_family', col_dimension: 'geography' }));
    expect(component.rows()).toHaveLength(4);
    expect(component.loading()).toBe(false);
  });

  it('keeps the previous data and stops loading when a call fails', () => {
    const component = create();
    api.getMarginPareto.mockReturnValue(throwError(() => new Error('down')));

    TestBed.inject(ControllingFilters).tier.set('commercial');
    settle();

    expect(component.loading()).toBe(false);
    expect(component.rows()).toHaveLength(4);
  });

  it('turns the totals into eight KPIs, with deltas read as percent for amounts and points for ratios', () => {
    const kpis = create().kpis();

    expect(kpis.map((kpi) => kpi.key)).toEqual([
      'net_revenue',
      'direct_cogs',
      'allocated_overheads',
      'gross_margin',
      'gross_margin_percent',
      'commercial_margin',
      'full_industrial_margin',
      'credit_note_incidence',
    ]);
    expect(kpis[0]).toMatchObject({ value: 1000, percent: false, delta: 5, good: true });
    expect(kpis[1]).toMatchObject({ delta: 3, good: false });
    expect(kpis[4]).toMatchObject({ percent: true, delta: 1.5, good: true });
    expect(kpis[7]).toMatchObject({ percent: true, delta: null, good: true });
  });

  it('classifies the bubbles into the four quadrants and scales them inside the chart', () => {
    const bubbles = create().bubbles();
    const quadrant = (key: string) => bubbles.find((bubble) => bubble.key === key)?.quadrant;

    expect(quadrant('big-good')).toBe('stars');
    expect(quadrant('big-weak')).toBe('volume_traps');
    expect(quadrant('small')).toBe('cash_cows');
    expect(quadrant('loss')).toBe('loss_makers');
    expect(bubbles.every((bubble) => bubble.x >= 50 && bubble.x <= 580)).toBe(true);
  });

  it('draws the zero line between the axis and the top of the chart when there are losses', () => {
    const component = create();

    expect(component.zeroLine()).toBeCloseTo(236, 6);
  });

  it('draws one Pareto bar per class entry and a cumulative line through their tops', () => {
    const component = create();

    expect(component.paretoBars().map((bar) => [bar.key, bar.abc])).toEqual([
      ['a', 'A'],
      ['b', 'B'],
    ]);
    expect(component.paretoBars()[0].h).toBeCloseTo(260, 6);
    expect(component.paretoBars()[1].h).toBeCloseTo(130, 6);
    expect(component.paretoLine().split(' ')).toHaveLength(2);
  });

  it('drills into a row, moves to the next dimension and asks again with the drill path', () => {
    const component = create();

    component.drillInto(row('big-good', '1000', '40'));
    settle();

    expect(component.drill()).toEqual([{ dimension: 'product_family', value: 'big-good', label: 'BIG-GOOD' }]);
    expect(component.groupBy()).toBe('customer');
    expect(api.exploreMargins).toHaveBeenLastCalledWith(
      expect.objectContaining({ group_by: 'customer', drill_path: [{ dimension: 'product_family', value: 'big-good' }] }),
    );
  });

  it('stops offering drill-down after four levels', () => {
    const component = create();

    for (let level = 0; level < 4; level++) {
      component.drillInto(row(`k${level}`, '10', '10'));
    }

    expect(component.drill()).toHaveLength(4);
    expect(component.canDrill()).toBe(false);
  });

  it('trims the drill path back to a step, restoring its dimension, and resets it entirely', () => {
    const component = create();
    component.drillInto(row('one', '10', '10'));
    component.drillInto(row('two', '10', '10'));

    component.trimDrill(1);
    expect(component.drill()).toHaveLength(1);

    component.trimDrill(0);
    expect(component.drill()).toEqual([]);
    expect(component.groupBy()).toBe('product_family');

    component.drillInto(row('three', '10', '10'));
    component.resetDrill();
    expect(component.drill()).toEqual([]);
  });

  it('switches the dimension and the matrix column dimension and queries again', () => {
    const component = create();
    api.exploreMargins.mockClear();

    component.switchDimension('customer');
    component.colDimension.set('product_family');
    settle();

    expect(component.groupBy()).toBe('customer');
    expect(api.getMarginMatrix).toHaveBeenLastCalledWith(expect.objectContaining({ row_dimension: 'customer', col_dimension: 'product_family' }));
  });

  it('sorts descending first and flips the direction on a second click of the same column', () => {
    const component = create();

    component.sortBy('margin');
    expect(component.sort()).toEqual({ field: 'margin', direction: 'desc' });

    component.sortBy('margin');
    expect(component.sort()).toEqual({ field: 'margin', direction: 'asc' });

    component.sortBy('quantity');
    expect(component.sort()).toEqual({ field: 'quantity', direction: 'desc' });
  });

  it('keeps the margin bar between 0 and 100 and names the quadrant colours', () => {
    const component = create();

    expect(component.clamp(-3)).toBe(0);
    expect(component.clamp(55)).toBe(55);
    expect(component.clamp(140)).toBe(100);
    expect(component.color('stars')).toBe('#52c41a');
    expect(component.color('loss_makers')).toBe('#cf1322');
  });

  it('reads matrix cells and shades them green for gains and red for losses, strongest at the largest value', () => {
    const component = create();

    expect(component.cell('r1', 'ch')).toBe(50);
    expect(component.cell('missing', 'ch')).toBeNull();
    expect(component.heat('missing', 'ch')).toBe('transparent');
    expect(component.heat('r1', 'ch')).toBe('rgba(82, 196, 26, 0.5)');
    expect(component.heat('r2', 'ch')).toBe('rgba(207, 19, 34, 0.85)');
  });
});

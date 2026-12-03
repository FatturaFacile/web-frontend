import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingWorkingCapitalComponent } from './controlling-working-capital.component';

interface Card {
  key: string;
  value: number;
  money: boolean;
  delta: number | null;
  good: boolean;
}

interface Internals {
  kpis: () => unknown;
  cards: () => Card[];
  daySeries: () => { key: string; color: string; points: string }[];
  turnoverLine: () => string;
  ccnBars: () => { key: string; x: number; w: number; invH: number; invY: number; arH: number; arY: number; apH: number; apY: number }[];
}

const snapshot = (date: string, overrides: Record<string, string> = {}) => ({
  snapshot_date: date,
  dso: '40',
  dpo: '30',
  dio: '20',
  inventory: '100',
  accounts_receivable: '50',
  accounts_payable: '25',
  inventory_turnover: '4',
  ...overrides,
});

const kpis = (overrides: Record<string, unknown> = {}) => ({
  current: { dso: '40', dpo: '30', dio: '20', ccc: '30', ccn: '125000', inventory_turnover: '4', overdue_receivables_percent: '12.5' },
  deltas: { dso: '-2', dpo: '1', ccn: '5000', inventory_turnover: '-0.5' },
  formulas: { dso: 'AR / revenue * days' },
  countback_dso: '38',
  history: [snapshot('2027-01-31'), snapshot('2027-02-28', { dso: '60', inventory: '200' })],
  ...overrides,
});

describe('ControllingWorkingCapitalComponent', () => {
  const api = { getFinancialKpis: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const create = async (): Promise<Internals> => {
    const fixture = TestBed.createComponent(ControllingWorkingCapitalComponent);
    fixture.detectChanges();
    TestBed.tick();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Internals;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getFinancialKpis.mockReturnValue(of({ data: kpis() }));
    await TestBed.configureTestingModule({
      providers: [
        { provide: ControllingApiService, useValue: api },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('reads twelve months of ratios up to the end of the period', async () => {
    const component = await create();

    expect(api.getFinancialKpis).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).dateTo(), 12);
    expect(component.kpis()).not.toBeNull();
  });

  it('reads the ratios again when the period end changes', async () => {
    const component = await create();
    api.getFinancialKpis.mockClear();

    TestBed.inject(ControllingFilters).setRange('2027-01-01', '2027-06-30');
    TestBed.tick();

    expect(api.getFinancialKpis).toHaveBeenCalledWith('2027-06-30', 12);
    expect(component.kpis()).not.toBeNull();
  });

  it('builds four cards and judges the movement: lower DSO and CCN are good, higher DPO is good', async () => {
    const component = await create();
    const [dso, dpo, ccn, turnover] = component.cards();

    expect(component.cards().map((card) => card.key)).toEqual(['dso', 'dpo', 'ccn', 'inventory_turnover']);
    expect(dso).toMatchObject({ value: 40, money: false, delta: -2, good: true });
    expect(dpo).toMatchObject({ delta: 1, good: true });
    expect(ccn).toMatchObject({ value: 125000, money: true, delta: 5000, good: false });
    expect(turnover).toMatchObject({ delta: -0.5, good: false });
  });

  it('treats a card without a delta as neutral', async () => {
    api.getFinancialKpis.mockReturnValue(of({ data: kpis({ deltas: null }) }));

    const cards = (await create()).cards();

    expect(cards.every((card) => card.delta === null && card.good)).toBe(true);
  });

  it('has no cards and no empty-state data when there is no snapshot', async () => {
    api.getFinancialKpis.mockReturnValue(of({ data: kpis({ current: null }) }));

    const component = await create();

    expect(component.cards()).toEqual([]);
  });

  it('drops everything when the ratios cannot be read', async () => {
    api.getFinancialKpis.mockReturnValue(throwError(() => new Error('down')));

    const component = await create();

    expect(component.kpis()).toBeNull();
    expect(component.cards()).toEqual([]);
  });

  it('draws one polyline per ratio with a point for every month, scaled to the highest value', async () => {
    const component = await create();
    const series = component.daySeries();

    expect(series.map((entry) => entry.key)).toEqual(['DSO', 'DPO', 'DIO']);
    for (const entry of series) {
      expect(entry.points.split(' ')).toHaveLength(2);
    }
    const dso = series[0].points.split(' ').map((point) => Number(point.split(',')[1]));
    expect(dso[1]).toBeLessThan(dso[0]);
    expect(dso[1]).toBe(20);
  });

  it('draws the turnover line and the stacked CCN bars from the history', async () => {
    const component = await create();

    expect(component.turnoverLine().split(' ')).toHaveLength(2);
    const bars = component.ccnBars();
    expect(bars.map((bar) => bar.key)).toEqual(['2027-01-31', '2027-02-28']);
    expect(bars[1].invH).toBeGreaterThan(bars[0].invH);
    expect(bars[1].arY).toBeCloseTo(bars[1].invY - bars[1].arH, 6);
    expect(bars[0].w).toBeGreaterThanOrEqual(2);
  });

  it('draws nothing when the history is empty', async () => {
    api.getFinancialKpis.mockReturnValue(of({ data: kpis({ history: [] }) }));

    const component = await create();

    expect(component.ccnBars()).toEqual([]);
    expect(component.turnoverLine()).toBe('');
    expect(component.daySeries().every((entry) => entry.points === '')).toBe(true);
  });
});

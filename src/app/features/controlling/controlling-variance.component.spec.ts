import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingVarianceComponent } from './controlling-variance.component';

interface Bar {
  step: { key: string };
  x: number;
  y: number;
  h: number;
  color: string;
}

interface Internals {
  budgets: () => unknown[];
  budgetId: { (): string | null; set: (value: string | null) => void };
  forecastId: { set: (value: string | null) => void };
  groupBy: { set: (value: string) => void };
  mode: { set: (value: string) => void };
  rows: () => unknown[];
  bars: () => Bar[];
  steps: { set: (value: unknown[]) => void };
}

const plan = (id: string, planType: string, status: string) => ({ id, code: id, name: id, plan_type: planType, status });

describe('ControllingVarianceComponent', () => {
  const api = { getBudgets: vi.fn(), getVariance: vi.fn(), getWaterfall: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const create = async (): Promise<Internals> => {
    const fixture = TestBed.createComponent(ControllingVarianceComponent);
    fixture.detectChanges();
    TestBed.tick();
    await fixture.whenStable();
    return fixture.componentInstance as unknown as Internals;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getBudgets.mockReturnValue(of({ data: [plan('draft', 'annual_budget', 'draft'), plan('ok', 'annual_budget', 'approved'), plan('rf', 'rolling_forecast', 'draft')] }));
    api.getVariance.mockReturnValue(of({ data: [{ key: 'a' }, { key: 'b' }] }));
    api.getWaterfall.mockReturnValue(of({ data: { steps: [] } }));
    await TestBed.configureTestingModule({ providers: [provideNzIcons(icons), { provide: ControllingApiService, useValue: api }, { provide: TranslateService, useValue: translate }] }).compileComponents();
  });

  it('picks the approved annual budget first when the plans load', async () => {
    const component = await create();

    expect(api.getBudgets).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).fiscalYear());
    expect(component.budgets()).toHaveLength(3);
    expect(component.budgetId()).toBe('ok');
  });

  it('falls back to any annual budget, and to no budget when there is none', async () => {
    api.getBudgets.mockReturnValue(of({ data: [plan('draft', 'annual_budget', 'draft'), plan('rf', 'rolling_forecast', 'draft')] }));
    expect((await create()).budgetId()).toBe('draft');

    TestBed.resetTestingModule();
    api.getBudgets.mockReturnValue(of({ data: [plan('rf', 'rolling_forecast', 'draft')] }));
    await TestBed.configureTestingModule({ providers: [provideNzIcons(icons), { provide: ControllingApiService, useValue: api }, { provide: TranslateService, useValue: translate }] }).compileComponents();
    expect((await create()).budgetId()).toBeNull();
  });

  it('loads the variance and the bridge of the chosen budget with the period filters', async () => {
    const component = await create();

    expect(api.getVariance).toHaveBeenCalledWith({
      budget_id: 'ok',
      forecast_id: undefined,
      period_mode: 'ytd',
      month: TestBed.inject(ControllingFilters).lastMonth(),
      group_by: 'nature',
    });
    expect(api.getWaterfall).toHaveBeenCalledWith({
      budget_id: 'ok',
      forecast_id: undefined,
      period_mode: 'ytd',
      month: TestBed.inject(ControllingFilters).lastMonth(),
    });
    expect(component.rows()).toHaveLength(2);
  });

  it('asks again when the grouping, the mode or the forecast changes', async () => {
    const component = await create();
    api.getVariance.mockClear();

    component.groupBy.set('customer');
    component.mode.set('monthly');
    component.forecastId.set('rf');
    TestBed.tick();

    expect(api.getVariance).toHaveBeenLastCalledWith(expect.objectContaining({ group_by: 'customer', period_mode: 'monthly', forecast_id: 'rf' }));
  });

  it('shows no rows and no bars until a budget is chosen, and empties them when it is cleared', async () => {
    const component = await create();
    component.budgetId.set(null);
    TestBed.tick();

    expect(component.rows()).toEqual([]);
    expect(component.bars()).toEqual([]);
  });

  it('empties the report when the API fails', async () => {
    api.getVariance.mockReturnValue(throwError(() => new Error('down')));

    const component = await create();

    expect(component.rows()).toEqual([]);
    expect(component.bars()).toEqual([]);
  });

  it('draws the bridge: totals from the baseline, deltas floating, favourable in green and adverse in red', async () => {
    const component = await create();

    component.steps.set([
      { key: 'budget', type: 'total', value: '100', label: 'Budget', favorable: true },
      { key: 'volume', type: 'delta', value: '50', label: 'Volume', favorable: true },
      { key: 'price', type: 'delta', value: '-30', label: 'Price', favorable: false },
      { key: 'actual', type: 'total', value: '120', label: 'Actual', favorable: true },
    ]);
    const bars = component.bars();

    expect(bars.map((bar) => bar.step.key)).toEqual(['budget', 'volume', 'price', 'actual']);
    expect(bars.map((bar) => bar.x)).toEqual([20, 115, 210, 305]);
    expect(bars.map((bar) => bar.color)).toEqual(['#1677ff', '#52c41a', '#cf1322', '#1677ff']);
    expect(bars[1].y).toBeLessThan(bars[0].y);
    expect(bars[2].y).toBeCloseTo(bars[1].y, 4);
    expect(bars.every((bar) => bar.h >= 2)).toBe(true);
  });

  it('keeps a minimum bar height for a zero step', async () => {
    const component = await create();

    component.steps.set([{ key: 'zero', type: 'delta', value: '0', label: 'Zero', favorable: true }]);

    expect(component.bars()[0].h).toBe(2);
  });
});

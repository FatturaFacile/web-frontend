import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingFilters } from './controlling-filters.service';
import { ControllingBudgetsComponent } from './controlling-budgets.component';

interface Line {
  id: string;
  nature_type: string;
  [month: string]: string;
}

interface Plan {
  id: string;
  code: string;
  status: string;
  plan_type: string;
  cutoff_month: number | null;
  lines: Line[];
}

interface Internals {
  plans: () => Plan[];
  plan: () => Plan | null;
  dirty: () => Map<string, Record<string, string>>;
  editable: () => boolean;
  code: string;
  name: string;
  uplift: number;
  adjustPercent: number;
  isLocked: (month: number) => boolean;
  cellValue: (line: Line, month: number) => number;
  total: (line: Line) => number;
  edit: (line: Line, month: number, value: number | string) => void;
  distributeEqually: () => void;
  applySeasonality: () => void;
  adjust: () => void;
  save: () => void;
  open: (id: string) => void;
  create: () => void;
  seed: () => void;
  clone: (plan: Plan) => void;
  rolling: (plan: Plan) => void;
  transition: (plan: Plan, action: 'submit' | 'approve' | 'lock') => void;
  editing: { (): Plan | null; set: (plan: Plan | null) => void };
  saveHeader: (body: Record<string, unknown>) => unknown;
  onHeaderSaved: () => void;
  remove: (plan: Plan) => void;
}

const months = Array.from({ length: 12 }, (_, i) => `month_${String(i + 1).padStart(2, '0')}`);

function line(id: string, perMonth = '100'): Line {
  return { id, nature_type: 'opex', ...Object.fromEntries(months.map((key) => [key, perMonth])) };
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return { id: 'p1', code: 'B27', status: 'draft', plan_type: 'annual_budget', cutoff_month: null, lines: [line('l1')], ...overrides };
}

describe('ControllingBudgetsComponent', () => {
  const api = {
    getBudgets: vi.fn(),
    getBudget: vi.fn(),
    saveBudgetLines: vi.fn(),
    createBudget: vi.fn(),
    seedBudget: vi.fn(),
    cloneBudget: vi.fn(),
    generateRollingForecast: vi.fn(),
    transitionBudget: vi.fn(),
    updateBudget: vi.fn(),
    deleteBudget: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const create = (): Internals => {
    const fixture = TestBed.createComponent(ControllingBudgetsComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Internals;
  };

  const withOpenPlan = (current: Plan): Internals => {
    api.getBudget.mockReturnValue(of({ data: current }));
    const component = create();
    component.open(current.id);
    return component;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getBudgets.mockReturnValue(of({ data: [plan()] }));
    await TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: ControllingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('lists the plans of the fiscal year on init', () => {
    const component = create();

    expect(api.getBudgets).toHaveBeenCalledWith(TestBed.inject(ControllingFilters).fiscalYear());
    expect(component.plans()).toHaveLength(1);
    expect(component.plan()).toBeNull();
  });

  it('saves the header of the plan being edited and reloads the open plan', () => {
    const component = withOpenPlan(plan());
    api.updateBudget.mockReturnValue(of({ data: plan() }));
    component.editing.set(plan());

    component.saveHeader({ name: 'Budget 2027' });
    expect(api.updateBudget).toHaveBeenCalledWith('p1', { name: 'Budget 2027' });

    component.onHeaderSaved();
    expect(component.editing()).toBeNull();
    expect(api.getBudgets).toHaveBeenCalledTimes(2);
    expect(api.getBudget).toHaveBeenCalledTimes(2);
  });

  it('deletes a plan and closes it, or reports the refusal', () => {
    const component = withOpenPlan(plan());
    api.deleteBudget.mockReturnValueOnce(throwError(() => ({ error: { message: 'No' } })));
    component.remove(plan());
    expect(message.error).toHaveBeenCalledWith('No');
    expect(component.plan()).not.toBeNull();

    api.deleteBudget.mockReturnValue(of(null));
    component.remove(plan());
    expect(component.plan()).toBeNull();
    expect(api.getBudgets).toHaveBeenCalledTimes(2);
  });

  it('opens a plan, clears the pending edits and allows editing only drafts', () => {
    const component = withOpenPlan(plan());
    component.edit(component.plan()!.lines[0], 1, 150);
    expect(component.dirty().size).toBe(1);

    component.open('p1');
    expect(component.dirty().size).toBe(0);
    expect(component.editable()).toBe(true);

    api.getBudget.mockReturnValue(of({ data: plan({ status: 'approved' }) }));
    component.open('p1');
    expect(component.editable()).toBe(false);
  });

  it('shows the edited value of a cell and totals the year from the edits and the stored months', () => {
    const component = withOpenPlan(plan());
    const first = component.plan()!.lines[0];

    expect(component.total(first)).toBe(1200);

    component.edit(first, 3, '200.50');

    expect(component.cellValue(first, 3)).toBe(200.5);
    expect(component.cellValue(first, 4)).toBe(100);
    expect(component.total(first)).toBeCloseTo(1300.5, 4);
  });

  it('locks the months already closed on a rolling forecast, and none on a budget', () => {
    const forecast = withOpenPlan(plan({ plan_type: 'rolling_forecast', cutoff_month: 3 }));

    expect(forecast.isLocked(3)).toBe(true);
    expect(forecast.isLocked(4)).toBe(false);

    api.getBudget.mockReturnValue(of({ data: plan() }));
    forecast.open('p1');
    expect(forecast.isLocked(1)).toBe(false);
  });

  it('spreads the annual total equally over the open months only', () => {
    const component = withOpenPlan(plan({ plan_type: 'rolling_forecast', cutoff_month: 2 }));
    const first = component.plan()!.lines[0];

    component.distributeEqually();

    expect(component.cellValue(first, 1)).toBe(100);
    expect(component.cellValue(first, 2)).toBe(100);
    expect(component.cellValue(first, 3)).toBe(100);
    expect(component.total(first)).toBeCloseTo(1200, 3);
  });

  it('raises every open month by a percentage and leaves the locked ones alone', () => {
    const component = withOpenPlan(plan({ plan_type: 'rolling_forecast', cutoff_month: 1 }));
    const first = component.plan()!.lines[0];
    component.adjustPercent = 10;

    component.adjust();

    expect(component.cellValue(first, 1)).toBe(100);
    expect(component.cellValue(first, 2)).toBeCloseTo(110, 4);
    expect(component.cellValue(first, 12)).toBeCloseTo(110, 4);
  });

  it('saves only the edited lines, then refreshes the plan and the list', () => {
    const saved = plan({ lines: [line('l1', '120')] });
    api.saveBudgetLines.mockReturnValue(of({ data: saved }));
    const component = withOpenPlan(plan());
    component.edit(component.plan()!.lines[0], 2, 120);

    component.save();

    expect(api.saveBudgetLines).toHaveBeenCalledWith('p1', [{ id: 'l1', month_02: '120' }]);
    expect(component.dirty().size).toBe(0);
    expect(component.plan()).toEqual(saved);
    expect(message.success).toHaveBeenCalledWith('CONTROLLING.SAVED');
    expect(api.getBudgets).toHaveBeenCalledTimes(2);
  });

  it('does nothing when saving or applying seasonality without an open plan', () => {
    const component = create();

    component.save();
    component.applySeasonality();

    expect(api.saveBudgetLines).not.toHaveBeenCalled();
  });

  it('shows the first validation message when saving is refused and keeps the edits', () => {
    api.saveBudgetLines.mockReturnValue(throwError(() => ({ error: { errors: { lines: ['Plan is locked'] } } })));
    const component = withOpenPlan(plan());
    component.edit(component.plan()!.lines[0], 2, 120);

    component.save();

    expect(message.error).toHaveBeenCalledWith('Plan is locked');
    expect(component.dirty().size).toBe(1);
  });

  it('applies the prior-year seasonality to the annual totals of every line', () => {
    api.saveBudgetLines.mockReturnValue(of({ data: plan() }));
    const component = withOpenPlan(plan());

    component.applySeasonality();

    expect(api.saveBudgetLines).toHaveBeenCalledWith('p1', [
      { id: 'l1', annual_total: '1200.0000', distribution_driver: 'prior_year_seasonality' },
    ]);
  });

  it('creates a plan for the fiscal year, clears the form and opens the new plan', () => {
    api.createBudget.mockReturnValue(of({ data: plan({ id: 'p2' }) }));
    api.getBudget.mockReturnValue(of({ data: plan({ id: 'p2' }) }));
    const component = create();
    component.code = 'B28';
    component.name = 'Budget 28';

    component.create();

    expect(api.createBudget).toHaveBeenCalledWith({ code: 'B28', name: 'Budget 28', fiscal_year: TestBed.inject(ControllingFilters).fiscalYear() });
    expect(component.code).toBe('');
    expect(component.name).toBe('');
    expect(api.getBudget).toHaveBeenCalledWith('p2');
    expect(component.plan()?.id).toBe('p2');
  });

  it('seeds from the prior year with the uplift as a number', () => {
    api.seedBudget.mockReturnValue(of({ data: plan({ id: 'p3' }) }));
    api.getBudget.mockReturnValue(of({ data: plan({ id: 'p3' }) }));
    const component = create();
    component.code = 'B29';
    component.name = 'Seeded';
    component.uplift = '3' as unknown as number;

    component.seed();

    expect(api.seedBudget).toHaveBeenCalledWith(expect.objectContaining({ code: 'B29', uplift_percent: 3 }));
  });

  it('clones a plan and generates a rolling forecast from the last month of the period', () => {
    api.cloneBudget.mockReturnValue(of({ data: plan({ id: 'p4' }) }));
    api.generateRollingForecast.mockReturnValue(of({ data: plan({ id: 'p5' }) }));
    api.getBudget.mockReturnValue(of({ data: plan({ id: 'p4' }) }));
    const component = create();
    component.code = 'CL';
    component.name = 'Clone';

    component.clone(plan());
    expect(api.cloneBudget).toHaveBeenCalledWith('p1', { code: 'CL', name: 'Clone', uplift_percent: 0 });

    component.rolling(plan());
    expect(api.generateRollingForecast).toHaveBeenCalledWith('p1', TestBed.inject(ControllingFilters).lastMonth());
  });

  it('reports a refused creation with the generic message when the refusal has no text', () => {
    api.createBudget.mockReturnValue(throwError(() => new Error('boom')));

    create().create();

    expect(message.error).toHaveBeenCalledWith('CONTROLLING.ACTION_FAILED');
  });

  it('moves a plan through the workflow and reloads it when it is the open one', () => {
    api.transitionBudget.mockReturnValue(of({}));
    const component = withOpenPlan(plan());
    api.getBudget.mockClear();

    component.transition(plan(), 'submit');

    expect(api.transitionBudget).toHaveBeenCalledWith('p1', 'submit');
    expect(api.getBudgets).toHaveBeenCalledTimes(2);
    expect(api.getBudget).toHaveBeenCalledWith('p1');
  });

  it('does not reopen another plan after a transition and reports a refusal', () => {
    api.transitionBudget.mockReturnValueOnce(of({})).mockReturnValueOnce(throwError(() => ({ error: { message: 'Not allowed' } })));
    const component = withOpenPlan(plan());
    api.getBudget.mockClear();

    component.transition(plan({ id: 'other' }), 'approve');
    expect(api.getBudget).not.toHaveBeenCalled();

    component.transition(plan(), 'lock');
    expect(message.error).toHaveBeenCalledWith('Not allowed');
  });
});

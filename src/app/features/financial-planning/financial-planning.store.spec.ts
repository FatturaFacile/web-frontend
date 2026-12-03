import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinancialPlanningApiService, SfpSimulation } from '@core';
import { COMPARE, META, PLAN, PLAN_SUMMARY, scenario, SIMULATION } from './financial-planning.fixtures';
import { FinancialPlanningStore, SIMULATION_DEBOUNCE_MS } from './financial-planning.store';

const envelope = <T>(data: T) => of({ success: true, message: 'ok', data });

describe('FinancialPlanningStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof FinancialPlanningStore>;

  const flush = async (ms = 0): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      getMeta: vi.fn(() => envelope(META)),
      listPlans: vi.fn(() => of({ success: true, message: 'ok', data: [PLAN_SUMMARY], meta: { current_page: 1, per_page: 100, total: 1, last_page: 1 } })),
      getPlan: vi.fn(() => envelope(PLAN)),
      simulate: vi.fn(() => envelope(SIMULATION)),
      compare: vi.fn(() => envelope(COMPARE)),
      createScenario: vi.fn(() => envelope(scenario('custom', 'sc-new', { dso: 50 }, 'Cost cut'))),
      deleteScenario: vi.fn(() => envelope(null)),
      updateScenario: vi.fn((_plan: string, id: string) => envelope(scenario('base', id, { volume_growth_pct: 9, dso: 60 }))),
      replaceItems: vi.fn(() => envelope(PLAN)),
      monteCarlo: vi.fn(() => envelope({ plan: SIMULATION.plan, scenario: SIMULATION.scenario, monte_carlo: { iterations: 100, seed: 3, months: [], ending_cash: { p10: 1, p50: 2, p90: 3 }, min_dscr: null, probability_liquidity_shortfall: 0.1, probability_dscr_below_one: 0 } })),
      export: vi.fn(() => of(new Blob(['x']))),
    };
    TestBed.configureTestingModule({ providers: [FinancialPlanningStore, { provide: FinancialPlanningApiService, useValue: api }] });
    store = TestBed.inject(FinancialPlanningStore);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function loaded(): Promise<void> {
    await store.init();
    await flush();
  }

  it('loads the meta and the plans, selects the first plan and its base scenario, then simulates', async () => {
    await loaded();
    expect(store.meta()?.horizon_months.default).toBe(36);
    expect(store.plan()?.id).toBe('plan-1');
    expect(store.scenarioId()).toBe('sc-base');
    expect(store.draft()).toEqual({ volume_growth_pct: 3, dso: 60 });
    expect(api['simulate']).toHaveBeenCalledWith('plan-1', 'sc-base', { drivers: { volume_growth_pct: 3, dso: 60 }, persist: false, with_sensitivity: true });
    expect(store.simulation()?.overall).toBe('amber');
    expect(store.simulating()).toBe(false);
    expect(store.balanced()).toBe(true);
  });

  it('debounces the driver changes into one live simulation of the latest draft', async () => {
    await loaded();
    api['simulate'].mockClear();

    store.setDriver('dso', 70);
    store.setDriver('dso', 80);
    store.setDriver('volume_growth_pct', 5);
    expect(store.simulating()).toBe(true);
    expect(store.dirty()).toBe(true);

    await flush(SIMULATION_DEBOUNCE_MS - 1);
    expect(api['simulate']).not.toHaveBeenCalled();

    await flush(1);
    expect(api['simulate']).toHaveBeenCalledTimes(1);
    expect(api['simulate']).toHaveBeenCalledWith('plan-1', 'sc-base', { drivers: { volume_growth_pct: 5, dso: 80 }, persist: false, with_sensitivity: true });
    expect(store.simulating()).toBe(false);
  });

  it('cancels the stale request when a newer one starts', async () => {
    await loaded();
    const first = new Subject<{ success: boolean; message: string; data: SfpSimulation }>();
    api['simulate'].mockReset();
    api['simulate'].mockReturnValueOnce(first).mockReturnValueOnce(envelope({ ...SIMULATION, overall: 'red' }));

    store.setDriver('dso', 70);
    await flush(SIMULATION_DEBOUNCE_MS);
    store.setDriver('dso', 90);
    await flush(SIMULATION_DEBOUNCE_MS);
    first.next({ success: true, message: 'late', data: { ...SIMULATION, overall: 'green' } });
    await flush();

    expect(store.simulation()?.overall).toBe('red');
    expect(first.observed).toBe(false);
  });

  it('turns the sensitivity off and simulates again without it', async () => {
    await loaded();
    api['simulate'].mockClear();
    store.setWithSensitivity(false);
    await flush();
    expect(api['simulate']).toHaveBeenCalledWith('plan-1', 'sc-base', expect.objectContaining({ with_sensitivity: false }));
  });

  it('resets the draft to the saved drivers', async () => {
    await loaded();
    store.setDriver('dso', 99);
    await flush(SIMULATION_DEBOUNCE_MS);
    store.resetDraft();
    await flush();
    expect(store.draft()).toEqual({ volume_growth_pct: 3, dso: 60 });
    expect(store.dirty()).toBe(false);
  });

  it('switches the scenario and loads its drivers', async () => {
    await loaded();
    store.selectScenario('sc-stress');
    await flush();
    expect(store.scenarioId()).toBe('sc-stress');
    expect(store.draft()).toEqual({ volume_growth_pct: -8, dso: 90 });
  });

  it('saves the draft in the scenario, then saves the statements with persist', async () => {
    await loaded();
    api['simulate'].mockClear();
    store.setDriver('volume_growth_pct', 9);
    expect(await store.saveScenario()).toBe(true);
    expect(api['updateScenario']).toHaveBeenCalledWith('plan-1', 'sc-base', { drivers: { volume_growth_pct: 9, dso: 60 } });
    expect(api['simulate']).toHaveBeenCalledWith('plan-1', 'sc-base', { drivers: { volume_growth_pct: 9, dso: 60 }, persist: true, with_sensitivity: true });
    expect(store.scenario()?.drivers['volume_growth_pct']).toBe(9);
    expect(store.saving()).toBe(false);
  });

  it('compares all the scenarios of the plan', async () => {
    await loaded();
    await store.setCompareMode(true);
    expect(store.compareMode()).toBe(true);
    expect(api['compare']).toHaveBeenCalledWith('plan-1', ['sc-base', 'sc-opt', 'sc-stress']);
    expect(store.comparison()?.scenarios).toHaveLength(2);
  });

  it('simulates a second scenario for the variance view', async () => {
    await loaded();
    api['simulate'].mockClear();
    await store.setVarianceScenario('sc-stress');
    expect(api['simulate']).toHaveBeenCalledWith('plan-1', 'sc-stress', { persist: false, with_sensitivity: false });
    expect(store.varianceSimulation()).not.toBeNull();
    await store.setVarianceScenario(null);
    expect(store.varianceSimulation()).toBeNull();
  });

  it('creates a custom scenario from a copy and selects it', async () => {
    await loaded();
    expect(await store.createScenario('Cost cut', 'sc-base')).toBe(true);
    expect(api['createScenario']).toHaveBeenCalledWith('plan-1', { name: 'Cost cut', copy_from: 'sc-base' });
    await flush();
    expect(store.scenarios()).toHaveLength(4);
    expect(store.scenarioId()).toBe('sc-new');
    expect(store.draft()).toEqual({ dso: 50 });
  });

  it('deletes the selected custom scenario and falls back to the base case', async () => {
    await loaded();
    await store.createScenario('Cost cut', 'sc-base');
    await flush();
    expect(await store.deleteScenario('sc-new')).toBe(true);
    expect(api['deleteScenario']).toHaveBeenCalledWith('plan-1', 'sc-new');
    expect(store.scenarios().map((entry) => entry.id)).not.toContain('sc-new');
    expect(store.scenarioId()).toBe('sc-base');
  });

  it('keeps the scenario and shows the dictionary key when the delete is refused', async () => {
    await loaded();
    api['deleteScenario'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'preset_not_deletable' } })));
    expect(await store.deleteScenario('sc-stress')).toBe(false);
    expect(store.error()).toBe('sfp.error.preset_not_deletable');
    expect(store.scenarios()).toHaveLength(3);
    expect(store.saving()).toBe(false);
  });

  it('falls back to the generic error key', async () => {
    await loaded();
    api['simulate'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    store.setDriver('dso', 71);
    await flush(SIMULATION_DEBOUNCE_MS);
    expect(store.error()).toBe('sfp.error.generic');
    expect(store.simulating()).toBe(false);
  });

  it('replaces the plan rows and simulates again', async () => {
    await loaded();
    api['simulate'].mockClear();
    expect(await store.saveItems('debts', [{ name: 'Loan' }])).toBe(true);
    expect(api['replaceItems']).toHaveBeenCalledWith('plan-1', 'debts', [{ name: 'Loan' }]);
    await flush();
    expect(api['simulate']).toHaveBeenCalledTimes(1);
  });

  it('runs the Monte Carlo on the draft drivers', async () => {
    await loaded();
    await store.runMonteCarlo({ iterations: 100, seed: 3 });
    expect(api['monteCarlo']).toHaveBeenCalledWith('plan-1', 'sc-base', { iterations: 100, seed: 3, drivers: { volume_growth_pct: 3, dso: 60 } });
    expect(store.monteCarlo()?.probability_liquidity_shortfall).toBe(0.1);
  });

  it('exports the selected scenario and names the file', async () => {
    await loaded();
    const file = await store.exportFile('pdf', (key) => key);
    expect(api['export']).toHaveBeenCalledWith('plan-1', 'sc-base', 'pdf');
    expect(file?.fileName).toBe('financial-plan-plan-2027-sfp-scenario-base.pdf');
  });
});

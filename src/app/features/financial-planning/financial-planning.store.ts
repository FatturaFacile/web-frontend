import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { catchError, EMPTY, firstValueFrom, from, pipe, switchMap, tap, timer } from 'rxjs';
import {
  FinancialPlanningApiService,
  SfpCompare,
  SfpExportKind,
  SfpItemsKind,
  SfpMeta,
  SfpMonteCarlo,
  SfpMonteCarloPayload,
  SfpOpeningPayload,
  SfpPlan,
  SfpPlanPayload,
  SfpPlanSummary,
  SfpRevenueMix,
  SfpScenario,
  SfpSimulation,
} from '@core';
import { driversDiffer, errorKeyOfFailure, exportFileName, isBalanced, scenarioLabelKey } from './financial-planning.util';

/** Delay between the last change of a driver and the live simulation. */
export const SIMULATION_DEBOUNCE_MS = 350;

export interface FinancialPlanningState {
  meta: SfpMeta | null;
  plans: SfpPlanSummary[];
  plan: SfpPlan | null;
  scenarioId: string | null;
  /** Drivers being edited: the saved values of the scenario plus the unsaved changes. */
  draft: Record<string, number>;
  withSensitivity: boolean;
  simulation: SfpSimulation | null;
  simulating: boolean;
  compareMode: boolean;
  comparison: SfpCompare | null;
  varianceScenarioId: string | null;
  varianceSimulation: SfpSimulation | null;
  monteCarlo: SfpMonteCarlo | null;
  loading: boolean;
  saving: boolean;
  exporting: boolean;
  /** Dictionary key of the last failure. */
  error: string | null;
}

const initialState: FinancialPlanningState = {
  meta: null,
  plans: [],
  plan: null,
  scenarioId: null,
  draft: {},
  withSensitivity: true,
  simulation: null,
  simulating: false,
  compareMode: false,
  comparison: null,
  varianceScenarioId: null,
  varianceSimulation: null,
  monteCarlo: null,
  loading: false,
  saving: false,
  exporting: false,
  error: null,
};

/** Plans, scenarios, the driver draft with its live simulation, the comparison and the Monte Carlo fan of the financial planning module. */
export const FinancialPlanningStore = signalStore(
  withState(initialState),
  withComputed((store) => {
    const scenario = computed<SfpScenario | null>(() => store.plan()?.scenarios.find((entry) => entry.id === store.scenarioId()) ?? null);

    return {
      scenario,
      scenarios: computed<SfpScenario[]>(() => store.plan()?.scenarios ?? []),
      dirty: computed(() => {
        const saved = scenario();

        return saved !== null && driversDiffer(store.draft(), saved.drivers);
      }),
      balanced: computed(() => {
        const simulation = store.simulation();

        return simulation === null ? null : isBalanced(simulation.months);
      }),
    };
  }),
  withMethods((store, api = inject(FinancialPlanningApiService)) => {
    const fail = (error: unknown): Promise<void> =>
      errorKeyOfFailure(error).then((key) => {
        patchState(store, { error: key, loading: false, saving: false, simulating: false, exporting: false });
      });

    const simulationRequest = (persist: boolean) => {
      const plan = store.plan();
      const scenarioId = store.scenarioId();
      if (plan === null || scenarioId === null) {
        return null;
      }

      return api.simulate(plan.id, scenarioId, { drivers: store.draft(), persist, with_sensitivity: store.withSensitivity() });
    };

    /** Delayed live simulation: a newer request replaces (and cancels) the pending or in-flight one. */
    const live = rxMethod<number>(
      pipe(
        switchMap((delay) =>
          timer(delay).pipe(
            switchMap(() => {
              const request = simulationRequest(false);
              if (request === null) {
                patchState(store, { simulating: false });

                return EMPTY;
              }

              return request.pipe(
                tap((response) => patchState(store, { simulation: response.data, simulating: false, error: null })),
                catchError((error: unknown) => from(fail(error)).pipe(switchMap(() => EMPTY))),
              );
            }),
          ),
        ),
      ),
    );

    const schedule = (delay: number): void => {
      patchState(store, { simulating: true });
      live(delay);
    };

    const loadVariance = async (): Promise<void> => {
      const plan = store.plan();
      const other = store.varianceScenarioId();
      if (plan === null || other === null) {
        patchState(store, { varianceSimulation: null });

        return;
      }
      try {
        const response = await firstValueFrom(api.simulate(plan.id, other, { persist: false, with_sensitivity: false }));
        if (store.varianceScenarioId() === other) {
          patchState(store, { varianceSimulation: response.data });
        }
      } catch (error) {
        await fail(error);
      }
    };

    const loadComparison = async (): Promise<void> => {
      const plan = store.plan();
      if (plan === null || plan.scenarios.length === 0) {
        return;
      }
      try {
        const response = await firstValueFrom(api.compare(plan.id, plan.scenarios.map((entry) => entry.id)));
        patchState(store, { comparison: response.data });
      } catch (error) {
        await fail(error);
      }
    };

    /** Refreshes what depends on the stored plan after a write. */
    const refreshDerived = async (): Promise<void> => {
      schedule(0);
      if (store.comparison() !== null) {
        await loadComparison();
      }
      if (store.varianceScenarioId() !== null) {
        await loadVariance();
      }
    };

    const selectScenario = (scenarioId: string | null): void => {
      const scenario = store.plan()?.scenarios.find((entry) => entry.id === scenarioId) ?? null;
      patchState(store, { scenarioId: scenario?.id ?? null, draft: { ...(scenario?.drivers ?? {}) }, monteCarlo: null, simulation: null });
      if (scenario !== null) {
        schedule(0);
      }
    };

    const applyPlan = (plan: SfpPlan, preferredScenarioId: string | null = null): void => {
      const keep = preferredScenarioId ?? store.scenarioId();
      const chosen = plan.scenarios.find((entry) => entry.id === keep) ?? plan.scenarios.find((entry) => entry.kind === 'base') ?? plan.scenarios[0];
      patchState(store, { plan, comparison: null, varianceScenarioId: null, varianceSimulation: null });
      selectScenario(chosen?.id ?? null);
    };

    const refreshPlans = async (): Promise<void> => {
      const page = await firstValueFrom(api.listPlans());
      patchState(store, { plans: page.data });
    };

    /** Runs a write; a failure sets the error key and answers false. */
    const write = async (action: () => Promise<void>): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await action();
        patchState(store, { saving: false });

        return true;
      } catch (error) {
        await fail(error);

        return false;
      }
    };

    const selectPlan = async (id: string): Promise<void> => {
      patchState(store, { loading: true, error: null, simulation: null, comparison: null });
      try {
        const response = await firstValueFrom(api.getPlan(id));
        patchState(store, { loading: false });
        applyPlan(response.data, null);
      } catch (error) {
        await fail(error);
      }
    };

    return {
      async init(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const [meta, plans] = await Promise.all([firstValueFrom(api.getMeta()), firstValueFrom(api.listPlans())]);
          patchState(store, { meta: meta.data, plans: plans.data, loading: false });
          if (plans.data.length > 0 && store.plan() === null) {
            await selectPlan(plans.data[0].id);
          }
        } catch (error) {
          await fail(error);
        }
      },
      selectPlan,
      selectScenario,
      /** Edits one driver of the draft and starts the debounced live simulation. */
      setDriver(key: string, value: number): void {
        patchState(store, { draft: { ...store.draft(), [key]: value }, monteCarlo: null });
        schedule(SIMULATION_DEBOUNCE_MS);
      },
      resetDraft(): void {
        patchState(store, { draft: { ...(store.scenario()?.drivers ?? {}) }, monteCarlo: null });
        schedule(0);
      },
      setWithSensitivity(on: boolean): void {
        patchState(store, { withSensitivity: on });
        schedule(0);
      },
      simulateNow(): void {
        schedule(0);
      },
      /** Stores the draft in the scenario and saves the statements of the simulation. */
      saveScenario(): Promise<boolean> {
        const plan = store.plan();
        const scenario = store.scenario();
        if (plan === null || scenario === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          const updated = await firstValueFrom(api.updateScenario(plan.id, scenario.id, { drivers: store.draft() }));
          patchState(store, { plan: { ...plan, scenarios: plan.scenarios.map((entry) => (entry.id === scenario.id ? updated.data : entry)) } });
          const request = simulationRequest(true);
          if (request !== null) {
            patchState(store, { simulation: (await firstValueFrom(request)).data });
          }
          if (store.comparison() !== null) {
            await loadComparison();
          }
        });
      },
      saveRevenueMix(mix: SfpRevenueMix[]): Promise<boolean> {
        const plan = store.plan();
        const scenario = store.scenario();
        if (plan === null || scenario === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          const updated = await firstValueFrom(api.updateScenario(plan.id, scenario.id, { revenue_mix: mix }));
          patchState(store, { plan: { ...plan, scenarios: plan.scenarios.map((entry) => (entry.id === scenario.id ? updated.data : entry)) } });
          await refreshDerived();
        });
      },
      createScenario(name: string, copyFrom: string | null): Promise<boolean> {
        const plan = store.plan();
        if (plan === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          const created = await firstValueFrom(api.createScenario(plan.id, { name, copy_from: copyFrom }));
          const next = { ...plan, scenarios: [...plan.scenarios, created.data] };
          patchState(store, { plan: next, comparison: null });
          selectScenario(created.data.id);
        });
      },
      deleteScenario(scenarioId: string): Promise<boolean> {
        const plan = store.plan();
        if (plan === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          await firstValueFrom(api.deleteScenario(plan.id, scenarioId));
          const scenarios = plan.scenarios.filter((entry) => entry.id !== scenarioId);
          patchState(store, { plan: { ...plan, scenarios }, comparison: null, varianceScenarioId: store.varianceScenarioId() === scenarioId ? null : store.varianceScenarioId() });
          if (store.scenarioId() === scenarioId) {
            selectScenario((scenarios.find((entry) => entry.kind === 'base') ?? scenarios[0])?.id ?? null);
          }
        });
      },
      createPlan(payload: SfpPlanPayload): Promise<boolean> {
        return write(async () => {
          const created = await firstValueFrom(api.createPlan(payload));
          await refreshPlans();
          const full = await firstValueFrom(api.getPlan(created.data.id));
          applyPlan(full.data, null);
        });
      },
      deletePlan(id: string): Promise<boolean> {
        return write(async () => {
          await firstValueFrom(api.deletePlan(id));
          await refreshPlans();
          if (store.plan()?.id === id) {
            patchState(store, { plan: null, scenarioId: null, simulation: null, comparison: null, draft: {} });
            const first = store.plans()[0];
            if (first !== undefined) {
              await selectPlan(first.id);
            }
          }
        });
      },
      setOpening(payload: SfpOpeningPayload): Promise<boolean> {
        const plan = store.plan();
        if (plan === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          const updated = await firstValueFrom(api.setOpening(plan.id, payload));
          patchState(store, { plan: updated.data });
          await refreshDerived();
        });
      },
      /** Replaces the headcount, capex, debt or covenant rows, then simulates again. */
      saveItems(kind: SfpItemsKind, rows: readonly unknown[]): Promise<boolean> {
        const plan = store.plan();
        if (plan === null) {
          return Promise.resolve(false);
        }

        return write(async () => {
          const updated = await firstValueFrom(api.replaceItems(plan.id, kind, rows));
          patchState(store, { plan: updated.data });
          await refreshDerived();
        });
      },
      setCompareMode(on: boolean): Promise<void> {
        patchState(store, { compareMode: on });

        return on ? loadComparison() : Promise.resolve();
      },
      loadComparison,
      async setVarianceScenario(id: string | null): Promise<void> {
        patchState(store, { varianceScenarioId: id, varianceSimulation: null });
        await loadVariance();
      },
      async runMonteCarlo(options: SfpMonteCarloPayload): Promise<void> {
        const plan = store.plan();
        const scenarioId = store.scenarioId();
        if (plan === null || scenarioId === null) {
          return;
        }
        patchState(store, { simulating: true, error: null });
        try {
          const response = await firstValueFrom(api.monteCarlo(plan.id, scenarioId, { ...options, drivers: store.draft() }));
          patchState(store, { monteCarlo: response.data.monte_carlo, simulating: false });
        } catch (error) {
          await fail(error);
        }
      },
      /** Downloads the board pack or the bank model of the selected scenario. */
      async exportFile(kind: SfpExportKind, translate: (key: string) => string): Promise<{ blob: Blob; fileName: string } | null> {
        const plan = store.plan();
        const scenario = store.scenario();
        if (plan === null || scenario === null) {
          return null;
        }
        patchState(store, { exporting: true, error: null });
        try {
          const blob = await firstValueFrom(api.export(plan.id, scenario.id, kind));
          patchState(store, { exporting: false });
          const label = scenario.kind === 'custom' && scenario.name ? scenario.name : translate(scenarioLabelKey(scenario));

          return { blob, fileName: exportFileName(plan.name, label, kind === 'excel' ? 'xlsx' : 'pdf') };
        } catch (error) {
          await fail(error);

          return null;
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

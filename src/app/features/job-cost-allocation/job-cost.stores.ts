import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  JobCostAllocationApiService,
  JobCostJob,
  JobCostLookups,
  JobCostPageMeta,
  JobCostPool,
  JobCostPoolPayload,
  JobCostPreview,
  JobCostPreviewPool,
  JobCostRun,
  JobCostStatement,
  JobCostStatementFilters,
  JobCostStatementRow,
  JobCostWeightsResult,
  JobCostWipFormat,
  JobCostWipValuation,
} from '@core';
import {
  basesPayload,
  isManualDriver,
  isValidBase,
  JobCostProblem,
  normaliseWeights,
  problemOf,
  signOf,
  warningKey,
  WeightBaseInput,
  weightInputsOf,
} from './job-cost.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface JobCostOutcome<T = null> {
  ok: boolean;
  problem: JobCostProblem | null;
  value: T | null;
}

async function attempt<T>(work: () => Promise<T>): Promise<JobCostOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

/** Code of the pool entry that carries the indirect labour in the preview. */
export const INDIRECT_LABOR_CODE = 'INDIRECT_LABOR';

// --- Pools and lookups ---

export interface JobCostPoolsState {
  items: JobCostPool[];
  lookups: JobCostLookups | null;
  loading: boolean;
  saving: boolean;
  error: JobCostProblem | null;
}

/** Cost pools with their allocation keys, plus the lookups (cost centres, keys, tiers) of the configurator. */
export const JobCostPoolsStore = signalStore(
  withState<JobCostPoolsState>({
    items: [],
    lookups: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    industrial: computed(() =>
      store.items().filter((pool) => pool.cost_tier === 'industrial_overhead'),
    ),
    administrative: computed(() =>
      store.items().filter((pool) => pool.cost_tier === 'general_admin'),
    ),
  })),
  withMethods((store, api = inject(JobCostAllocationApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [pools, lookups] = await Promise.all([
          firstValueFrom(api.listPools({ per_page: 100 })),
          firstValueFrom(api.getLookups()),
        ]);
        patchState(store, { items: pools.data, lookups: lookups.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (
      payload: Partial<JobCostPoolPayload>,
      id: string | null,
    ): Promise<JobCostOutcome<JobCostPool>> => {
      patchState(store, { saving: true });
      return attempt(async () => {
        const saved = (await firstValueFrom(api.savePool(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }).then((outcome) => {
        patchState(store, { saving: false });
        return outcome;
      });
    },
    remove: (id: string): Promise<JobCostOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deletePool(id));
        patchState(store, { items: store.items().filter((pool) => pool.id !== id) });
        return null;
      }),
  })),
);

// --- Manual driver weights ---

export interface JobCostWeightsState {
  pool: JobCostPool | null;
  year: number;
  month: number;
  jobs: JobCostJob[];
  inputs: WeightBaseInput[];
  loading: boolean;
  saving: boolean;
  saved: boolean;
  error: JobCostProblem | null;
}

const INITIAL_WEIGHTS: JobCostWeightsState = {
  pool: null,
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  jobs: [],
  inputs: [],
  loading: false,
  saving: false,
  saved: false,
  error: null,
};

/** Period scoped bases of a manual allocation key: the live normalised percentages are computed on the client, the API stores them on save. */
export const JobCostWeightsStore = signalStore(
  withState<JobCostWeightsState>(INITIAL_WEIGHTS),
  withComputed((store) => ({
    /** Largest remainder normalisation of the typed bases: exactly 100 when at least one base is positive. */
    normalised: computed<JobCostWeightsResult>(() => normaliseWeights(store.inputs())),
    manual: computed(() => isManualDriver(store.pool()?.driver_type)),
  })),
  withComputed((store) => ({
    weightOf: computed(
      () => new Map(store.normalised().weights.map((w) => [w.project_id, w.weight_percentage])),
    ),
    valid: computed(
      () =>
        store.normalised().is_normalised &&
        store.inputs().every((input) => isValidBase(input.raw_base_value)),
    ),
  })),
  withComputed((store) => ({
    canSave: computed(
      () => store.pool() !== null && store.valid() && !store.saving() && !store.loading(),
    ),
  })),
  withMethods((store, api = inject(JobCostAllocationApiService)) => {
    const loadPeriod = async (pool: JobCostPool, year: number, month: number): Promise<void> => {
      patchState(store, { year, month, loading: true, saved: false, error: null });
      try {
        const [jobs, weights] = await Promise.all([
          firstValueFrom(api.listJobs(year, month)),
          firstValueFrom(api.listDriverWeights(pool.id, year, month)),
        ]);
        patchState(store, {
          jobs: jobs.data,
          inputs: weightInputsOf(
            jobs.data.map((job) => job.id),
            weights.data,
          ),
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      open: async (pool: JobCostPool, year: number, month: number): Promise<void> => {
        patchState(store, { ...INITIAL_WEIGHTS, pool });
        await loadPeriod(pool, year, month);
      },
      setPeriod: async (year: number, month: number): Promise<void> => {
        const pool = store.pool();
        if (pool !== null) {
          await loadPeriod(pool, year, month);
        }
      },
      setBase: (projectId: string, raw: string): void =>
        patchState(store, {
          saved: false,
          inputs: store
            .inputs()
            .map((input) =>
              input.project_id === projectId ? { ...input, raw_base_value: raw } : input,
            ),
        }),
      save: async (): Promise<JobCostOutcome<JobCostWeightsResult>> => {
        const pool = store.pool();
        if (pool === null || !store.valid()) {
          return { ok: false, problem: null, value: null };
        }
        patchState(store, { saving: true, error: null });
        const outcome = await attempt(
          async () =>
            (
              await firstValueFrom(
                api.saveDriverWeights(
                  pool.id,
                  store.year(),
                  store.month(),
                  basesPayload(store.inputs()),
                ),
              )
            ).data,
        );
        patchState(store, {
          saving: false,
          saved: outcome.ok,
          error: outcome.problem,
        });
        return outcome;
      },
      reset: (): void => patchState(store, INITIAL_WEIGHTS),
    };
  }),
);

// --- Simulation workbench ---

export interface JobCostSimulationState {
  year: number;
  month: number;
  runs: JobCostRun[];
  meta: JobCostPageMeta | null;
  current: JobCostRun | null;
  loadingRuns: boolean;
  loadingRun: boolean;
  simulating: boolean;
  consolidating: boolean;
  reversing: boolean;
  error: JobCostProblem | null;
}

export const INITIAL_SIMULATION: JobCostSimulationState = {
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  runs: [],
  meta: null,
  current: null,
  loadingRuns: false,
  loadingRun: false,
  simulating: false,
  consolidating: false,
  reversing: false,
  error: null,
};

/** Row of the pool x job matrix. */
export interface JobCostMatrixRow {
  pool: JobCostPreviewPool;
  indirectLabor: boolean;
  /** Dictionary keys of the warnings of the pool. */
  warningKeys: string[];
}

/** Run lifecycle of the what-if workbench: simulate (draft), consolidate (immutable postings) and reverse (opposite postings with a reason). */
export const JobCostSimulationStore = signalStore(
  withState<JobCostSimulationState>(INITIAL_SIMULATION),
  withComputed((store) => ({
    status: computed(() => store.current()?.status ?? null),
    preview: computed<JobCostPreview | null>(() => store.current()?.preview ?? null),
    busy: computed(
      () =>
        store.simulating() ||
        store.consolidating() ||
        store.reversing() ||
        store.loadingRun() ||
        store.loadingRuns(),
    ),
  })),
  withComputed((store) => ({
    isDraft: computed(() => store.status() === 'draft_simulation'),
    isConsolidated: computed(() => store.status() === 'consolidated'),
    isReversed: computed(() => store.status() === 'reversed'),
    matrix: computed<JobCostMatrixRow[]>(() =>
      (store.preview()?.pools ?? []).map((pool) => ({
        pool,
        indirectLabor: pool.pool_id === null || pool.code === INDIRECT_LABOR_CODE,
        warningKeys: pool.warnings.map(warningKey),
      })),
    ),
    warningKeys: computed(() => (store.preview()?.warnings ?? []).map(warningKey)),
    reconciliation: computed(() => store.preview()?.reconciliation ?? []),
    overbookedCount: computed(
      () =>
        (store.preview()?.reconciliation ?? []).filter((line) => signOf(line.overbooked_hours) > 0)
          .length,
    ),
  })),
  withComputed((store) => ({
    canConsolidate: computed(() => store.isDraft() && !store.busy()),
    canReverse: computed(() => store.isConsolidated() && !store.busy()),
    indirectLaborPool: computed(
      () => store.matrix().find((row) => row.indirectLabor)?.pool ?? null,
    ),
  })),
  withMethods((store, api = inject(JobCostAllocationApiService)) => ({
    setPeriod: (year: number, month: number): void => patchState(store, { year, month }),
    loadRuns: async (): Promise<void> => {
      patchState(store, { loadingRuns: true, error: null });
      try {
        const page = await firstValueFrom(api.listRuns({ per_page: 24 }));
        patchState(store, { runs: page.data, meta: page.meta ?? null, loadingRuns: false });
      } catch (error) {
        patchState(store, { loadingRuns: false, error: problemOf(error) });
      }
    },
    /** Opens a run of the history with its preview. */
    select: async (runId: string): Promise<void> => {
      patchState(store, { loadingRun: true, error: null });
      try {
        const run = (await firstValueFrom(api.getRun(runId))).data;
        patchState(store, {
          current: run,
          year: run.period_year,
          month: run.period_month,
          loadingRun: false,
        });
      } catch (error) {
        patchState(store, { loadingRun: false, error: problemOf(error) });
      }
    },
    /** "Run What-If Simulation": creates a draft run of the period and shows its preview; nothing is posted. */
    simulate: async (notes: string | null = null): Promise<JobCostOutcome<JobCostRun>> => {
      patchState(store, { simulating: true, error: null });
      const outcome = await attempt(
        async () =>
          (await firstValueFrom(api.simulate({ year: store.year(), month: store.month(), notes })))
            .data,
      );
      patchState(store, {
        simulating: false,
        current: outcome.value ?? store.current(),
        runs: outcome.value !== null ? upsert(store.runs(), outcome.value) : store.runs(),
        error: outcome.problem,
      });
      return outcome;
    },
    /** Consolidates the draft: the postings become immutable. */
    consolidate: async (): Promise<JobCostOutcome<JobCostRun>> => {
      const run = store.current();
      if (run === null || run.status !== 'draft_simulation') {
        return { ok: false, problem: null, value: null };
      }
      patchState(store, { consolidating: true, error: null });
      const outcome = await attempt(
        async () => (await firstValueFrom(api.consolidate(run.id))).data,
      );
      patchState(store, {
        consolidating: false,
        current: outcome.value
          ? { ...outcome.value, preview: outcome.value.preview ?? run.preview }
          : store.current(),
        runs: outcome.value ? upsert(store.runs(), outcome.value) : store.runs(),
        error: outcome.problem,
      });
      return outcome;
    },
    /** Reverses a consolidated run with opposite postings; the reason is mandatory. */
    reverse: async (reason: string): Promise<JobCostOutcome<JobCostRun>> => {
      const run = store.current();
      if (run === null || run.status !== 'consolidated' || reason.trim().length < 3) {
        return { ok: false, problem: null, value: null };
      }
      patchState(store, { reversing: true, error: null });
      const outcome = await attempt(
        async () => (await firstValueFrom(api.reverse(run.id, reason.trim()))).data,
      );
      patchState(store, {
        reversing: false,
        current: outcome.value
          ? { ...outcome.value, preview: outcome.value.preview ?? run.preview }
          : store.current(),
        runs: outcome.value ? upsert(store.runs(), outcome.value) : store.runs(),
        error: outcome.problem,
      });
      return outcome;
    },
    clearError: (): void => patchState(store, { error: null }),
    reset: (): void => patchState(store, INITIAL_SIMULATION),
  })),
);

// --- Three level job income statement ---

export interface JobCostStatementState {
  statement: JobCostStatement | null;
  filters: JobCostStatementFilters;
  /** Job orders seen in the loaded statements: the options of the job order filter. */
  knownJobs: JobCostStatementRow[];
  wipYear: number;
  wip: JobCostWipValuation | null;
  loading: boolean;
  exporting: boolean;
  error: JobCostProblem | null;
}

export const INITIAL_STATEMENT: JobCostStatementState = {
  statement: null,
  filters: {},
  knownJobs: [],
  wipYear: new Date().getFullYear(),
  wip: null,
  loading: false,
  exporting: false,
  error: null,
};

/** Standard against actual statement of the consolidated months, by job order, and the year-end WIP valuation export. */
export const JobCostStatementStore = signalStore(
  withState<JobCostStatementState>(INITIAL_STATEMENT),
  withComputed((store) => ({
    rows: computed(() => store.statement()?.rows ?? []),
    totals: computed(() => store.statement()?.totals ?? null),
    statuses: computed(() =>
      [
        ...new Set(
          store
            .knownJobs()
            .map((job) => job.status)
            .filter((status): status is string => status !== null && status !== ''),
        ),
      ].sort(),
    ),
  })),
  withMethods((store, api = inject(JobCostAllocationApiService)) => ({
    load: async (filters: JobCostStatementFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const statement = (await firstValueFrom(api.getStatement(filters))).data;
        const known = new Map(store.knownJobs().map((job) => [job.project_id, job]));
        for (const row of statement.rows) {
          known.set(row.project_id, row);
        }
        patchState(store, {
          statement,
          knownJobs: [...known.values()].sort((a, b) =>
            a.project_number.localeCompare(b.project_number),
          ),
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    setWipYear: (wipYear: number): void => patchState(store, { wipYear, wip: null }),
    loadWip: async (): Promise<void> => {
      patchState(store, { exporting: true, error: null });
      try {
        patchState(store, {
          wip: (await firstValueFrom(api.getWipValuation(store.wipYear()))).data,
          exporting: false,
        });
      } catch (error) {
        patchState(store, { exporting: false, error: problemOf(error) });
      }
    },
    /** One click export of the year-end WIP valuation (OIC 23 / Swiss GAAP FER 22) as csv, xlsx or json. */
    exportWip: async (format: JobCostWipFormat): Promise<JobCostOutcome<Blob>> => {
      patchState(store, { exporting: true });
      const outcome = await attempt(() =>
        firstValueFrom(api.exportWipValuation(store.wipYear(), format)),
      );
      patchState(store, { exporting: false, error: outcome.problem });
      return outcome;
    },
  })),
);

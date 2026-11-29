import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  SvyCatalog,
  SvyDashboard,
  SvyDrilldown,
  SvyMapping,
  SvyMappingFilters,
  SvyMappingPayload,
  SvyObligation,
  SvyObligationFilters,
  SvyObligationPayload,
  SvyPageMeta,
  SvyReceiptPayload,
  SvyRun,
  SvySeedCalendarPayload,
  SvySeedCalendarResult,
  StatisticalSurveysApiService,
} from '@core';
import { downloadBlob } from '@shared';
import {
  attempt,
  failureOf,
  fieldLabelKeys,
  findField,
  groupPlausibility,
  isExportBlocked,
  SVY_OK,
  SvyOutcome,
} from './statistical-surveys.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

/** Downloads the official file of a run; the outcome carries the refusal (422 on a failed plausibility). */
export async function downloadRunFile(
  api: Pick<StatisticalSurveysApiService, 'exportRun'>,
  runId: string,
): Promise<SvyOutcome> {
  try {
    const file = await firstValueFrom(api.exportRun(runId));
    downloadBlob(file.blob, file.filename);
    return SVY_OK;
  } catch (error) {
    return failureOf(error);
  }
}

// --- Catalog ---

export interface SvyCatalogState {
  catalog: SvyCatalog | null;
  loaded: boolean;
}

/** Surveys, authorities and export formats of the catalog, loaded once for the selects of every screen. */
export const SvyCatalogStore = signalStore(
  { providedIn: 'root' },
  withState<SvyCatalogState>({ catalog: null, loaded: false }),
  withComputed((store) => ({
    surveys: computed(() => store.catalog()?.surveys ?? []),
  })),
  withMethods((store, api = inject(StatisticalSurveysApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        patchState(store, { catalog: await firstValueFrom(api.getCatalog()), loaded: true });
      } catch {
        patchState(store, { catalog: null, loaded: false });
      }
    },
  })),
);

// --- Obligations dashboard ---

export interface SvyObligationsState {
  items: SvyObligation[];
  meta: SvyPageMeta | null;
  dashboard: SvyDashboard | null;
  filters: SvyObligationFilters;
  loading: boolean;
  error: SvyOutcome | null;
}

export const DEFAULT_PAGE_SIZE = 25;

export const SvyObligationsStore = signalStore(
  withState<SvyObligationsState>({
    items: [],
    meta: null,
    dashboard: null,
    filters: { per_page: DEFAULT_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(StatisticalSurveysApiService)) => {
    const loadDashboard = async (): Promise<void> => {
      try {
        const year = store.filters().reference_year ?? new Date().getFullYear();
        patchState(store, { dashboard: await firstValueFrom(api.getDashboard(year)) });
      } catch {
        patchState(store, { dashboard: null });
      }
    };

    const loadList = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listObligations(store.filters()));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    /** The list and the KPI cards reflect the same data: every write reads both again. */
    const reload = async (): Promise<void> => {
      await Promise.all([loadList(), loadDashboard()]);
    };

    return {
      /** Applies filters (the page goes back to 1 unless the change is the page itself) and reads the list and the KPIs. */
      load: async (next: SvyObligationFilters = {}): Promise<void> => {
        const page = 'page' in next ? next.page : 1;
        patchState(store, { filters: { ...store.filters(), ...next, page } });
        await reload();
      },
      create: (payload: SvyObligationPayload): Promise<SvyOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.createObligation(payload));
          await reload();
        }),
      update: (id: string, payload: Partial<SvyObligationPayload>): Promise<SvyOutcome> =>
        attempt(async () => {
          const saved = await firstValueFrom(api.updateObligation(id, payload));
          patchState(store, { items: upsert(store.items(), saved) });
          await loadDashboard();
        }),
      remove: (id: string): Promise<SvyOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteObligation(id));
          await reload();
        }),
      /** Generates the annual calendar; the answer says how many obligations were created and how many already existed. */
      seedCalendar: async (
        payload: SvySeedCalendarPayload,
      ): Promise<SvyOutcome & { result: SvySeedCalendarResult | null }> => {
        try {
          const result = await firstValueFrom(api.seedCalendar(payload));
          await reload();
          return { ...SVY_OK, result };
        } catch (error) {
          return { ...failureOf(error), result: null };
        }
      },
      /** Compiles the questionnaire; the answer carries the id of the run so the screen can open the cockpit. */
      compile: async (id: string): Promise<SvyOutcome & { runId: string | null }> => {
        try {
          const created = await firstValueFrom(api.compile(id));
          await reload();
          return { ...SVY_OK, runId: created.id };
        } catch (error) {
          return { ...failureOf(error), runId: null };
        }
      },
      download: (runId: string): Promise<SvyOutcome> => downloadRunFile(api, runId),
      refresh: reload,
    };
  }),
);

// --- Run: questionnaire and plausibility cockpit ---

export interface SvyRunState {
  run: SvyRun | null;
  loading: boolean;
  saving: boolean;
  error: SvyOutcome | null;
}

export const SvyRunStore = signalStore(
  withState<SvyRunState>({ run: null, loading: false, saving: false, error: null }),
  withComputed((store) => ({
    sections: computed(() => store.run()?.sections ?? []),
    groups: computed(() => groupPlausibility(store.run()?.plausibility_results)),
    exportBlocked: computed(() => {
      const run = store.run();
      return run === null ? false : isExportBlocked(run);
    }),
    fieldLabels: computed(() => fieldLabelKeys(store.run())),
  })),
  withMethods((store, api = inject(StatisticalSurveysApiService)) => {
    /** The writes answer with the run (sections and re-run plausibility included); the list answers keep the sections already shown. */
    const accept = (updated: SvyRun): void => {
      const current = store.run();
      patchState(store, {
        run: { ...updated, sections: updated.sections ?? current?.sections },
      });
    };

    return {
      field: (fieldId: string | null) => findField(store.run(), fieldId),
      load: async (runId: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, { run: await firstValueFrom(api.getRun(runId)), loading: false });
        } catch (error) {
          patchState(store, { run: null, loading: false, error: failureOf(error) });
        }
      },
      /** Sets the manual override of a field; the reason is mandatory and the plausibility checks run again. */
      saveOverride: async (fieldId: string, value: number, reason: string): Promise<SvyOutcome> => {
        const run = store.run();
        if (run === null) {
          return { ok: false, code: null, message: null };
        }
        patchState(store, { saving: true });
        const outcome = await attempt(async () =>
          accept(
            await firstValueFrom(
              api.overrideField(run.id, fieldId, {
                manual_override_value: value,
                override_reason: reason.trim(),
              }),
            ),
          ),
        );
        patchState(store, { saving: false });
        return outcome;
      },
      clearOverride: async (fieldId: string): Promise<SvyOutcome> => {
        const run = store.run();
        if (run === null) {
          return { ok: false, code: null, message: null };
        }
        patchState(store, { saving: true });
        const outcome = await attempt(async () =>
          accept(
            await firstValueFrom(
              api.overrideField(run.id, fieldId, {
                manual_override_value: null,
                override_reason: null,
              }),
            ),
          ),
        );
        patchState(store, { saving: false });
        return outcome;
      },
      submitReceipt: async (payload: SvyReceiptPayload): Promise<SvyOutcome> => {
        const run = store.run();
        if (run === null) {
          return { ok: false, code: null, message: null };
        }
        patchState(store, { saving: true });
        const outcome = await attempt(async () =>
          accept(await firstValueFrom(api.submitReceipt(run.id, payload))),
        );
        patchState(store, { saving: false });
        return outcome;
      },
      download: (): Promise<SvyOutcome> => {
        const run = store.run();
        return run === null
          ? Promise.resolve({ ok: false, code: null, message: null })
          : downloadRunFile(api, run.id);
      },
    };
  }),
);

// --- Drill-down of a field ---

export interface SvyDrilldownState {
  runId: string | null;
  fieldId: string | null;
  data: SvyDrilldown | null;
  meta: SvyPageMeta | null;
  loading: boolean;
  error: SvyOutcome | null;
}

export const DRILLDOWN_PAGE_SIZE = 25;

export const SvyDrilldownStore = signalStore(
  withState<SvyDrilldownState>({
    runId: null,
    fieldId: null,
    data: null,
    meta: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(StatisticalSurveysApiService)) => {
    let ticket = 0;

    const fetchPage = async (runId: string, fieldId: string, page: number): Promise<void> => {
      const mine = ++ticket;
      patchState(store, { runId, fieldId, loading: true, error: null });
      try {
        const answer = await firstValueFrom(
          api.getDrilldown(runId, fieldId, page, DRILLDOWN_PAGE_SIZE),
        );
        // A slower answer of a field the user already left must not replace the current one.
        if (mine === ticket) {
          patchState(store, { data: answer.drilldown, meta: answer.meta, loading: false });
        }
      } catch (error) {
        if (mine === ticket) {
          patchState(store, { data: null, meta: null, loading: false, error: failureOf(error) });
        }
      }
    };

    return {
      open: (runId: string, fieldId: string, page = 1): Promise<void> => {
        if (store.fieldId() !== fieldId) {
          patchState(store, { data: null, meta: null });
        }
        return fetchPage(runId, fieldId, page);
      },
      goTo: async (page: number): Promise<void> => {
        const runId = store.runId();
        const fieldId = store.fieldId();
        if (runId !== null && fieldId !== null) {
          await fetchPage(runId, fieldId, page);
        }
      },
      /** Reads the current page again (the override changed the field and its lineage summary). */
      reload: async (): Promise<void> => {
        const runId = store.runId();
        const fieldId = store.fieldId();
        if (runId !== null && fieldId !== null) {
          await fetchPage(runId, fieldId, store.meta()?.current_page ?? 1);
        }
      },
      clear: (): void => {
        ticket++;
        patchState(store, {
          runId: null,
          fieldId: null,
          data: null,
          meta: null,
          loading: false,
          error: null,
        });
      },
    };
  }),
);

// --- Mapping rules ---

export interface SvyMappingsState {
  items: SvyMapping[];
  meta: SvyPageMeta | null;
  filters: SvyMappingFilters;
  loading: boolean;
  error: SvyOutcome | null;
}

export const SvyMappingsStore = signalStore(
  withState<SvyMappingsState>({
    items: [],
    meta: null,
    filters: { per_page: DEFAULT_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(StatisticalSurveysApiService)) => {
    const read = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listMappings(store.filters()));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load: async (next: SvyMappingFilters = {}): Promise<void> => {
        const page = 'page' in next ? next.page : 1;
        patchState(store, { filters: { ...store.filters(), ...next, page } });
        await read();
      },
      create: (payload: SvyMappingPayload): Promise<SvyOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.createMapping(payload));
          await read();
        }),
      update: (id: string, payload: SvyMappingPayload): Promise<SvyOutcome> =>
        attempt(async () => {
          patchState(store, {
            items: upsert(store.items(), await firstValueFrom(api.updateMapping(id, payload))),
          });
        }),
      remove: (id: string): Promise<SvyOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteMapping(id));
          await read();
        }),
    };
  }),
);

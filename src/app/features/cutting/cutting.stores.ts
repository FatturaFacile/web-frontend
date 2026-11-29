import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CuttingApiService,
  CutDefectZone,
  CutDemandPayload,
  CutDictionary,
  CutExportFormat,
  CutImportSource,
  CutJob,
  CutJobFilters,
  CutJobPayload,
  CutLabel,
  CutPageMeta,
  CutPatternResult,
  CutProfileFilters,
  CutRemnantFilters,
  CutRemnantLot,
  CutRemnantPayload,
  CutStockProfile,
  CutStockProfilePayload,
} from '@core';
import { downloadBlob } from '@shared';
import {
  allocatedPieces,
  attempt,
  canExecute,
  CUT_OK,
  CutOutcome,
  failureOf,
  isJobEditable,
  kpisOf,
  totalPieces,
} from './cutting.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

/** The file name of an export: the job code with the extension of the format. */
export function exportFileName(jobCode: string, format: CutExportFormat): string {
  const extension = { csv: 'csv', xml: 'xml', dxf: 'dxf', gcode: 'nc', labels: 'pdf' }[format];
  return format === 'labels' ? `${jobCode}-labels.${extension}` : `${jobCode}.${extension}`;
}

// --- Lookups ---

export interface CutLookupState {
  dictionary: CutDictionary | null;
  profiles: CutStockProfile[];
  loaded: boolean;
}

/** Catalogs of the dictionary and the stock profiles of the selects, loaded once. */
export const CuttingLookupStore = signalStore(
  { providedIn: 'root' },
  withState<CutLookupState>({ dictionary: null, profiles: [], loaded: false }),
  withComputed((store) => ({
    catalogs: computed(() => store.dictionary()?.catalogs ?? null),
    materials: computed(() =>
      [...new Set(store.profiles().map((profile) => profile.material))].sort(),
    ),
  })),
  withMethods((store, api = inject(CuttingApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [dictionary, profiles] = await Promise.all([
          firstValueFrom(api.getDictionary()),
          firstValueFrom(api.listProfiles({ per_page: 100 })),
        ]);
        patchState(store, { dictionary: dictionary.data, profiles: profiles.data, loaded: true });
      } catch {
        patchState(store, { dictionary: null, profiles: [], loaded: false });
      }
    },
  })),
);

// --- Jobs list ---

export interface CutJobsState {
  items: CutJob[];
  meta: CutPageMeta | null;
  loading: boolean;
  error: CutOutcome | null;
}

export const CuttingJobsStore = signalStore(
  withState<CutJobsState>({ items: [], meta: null, loading: false, error: null }),
  withMethods((store, api = inject(CuttingApiService)) => ({
    load: async (filters: CutJobFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listJobs({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    /** Creates a job; the answer carries its id so the screen can open the workspace. */
    create: async (payload: CutJobPayload): Promise<CutOutcome & { id: string | null }> => {
      try {
        const saved = (await firstValueFrom(api.saveJob(payload))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return { ...CUT_OK, id: saved.id };
      } catch (error) {
        return { ...failureOf(error), id: null };
      }
    },
    cancel: (id: string): Promise<CutOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.cancelJob(id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<CutOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteJob(id));
        patchState(store, { items: store.items().filter((job) => job.id !== id) });
      }),
  })),
);

// --- Workspace of one job ---

export interface CutWorkspaceState {
  job: CutJob | null;
  loading: boolean;
  solving: boolean;
  error: CutOutcome | null;
}

export const CuttingWorkspaceStore = signalStore(
  withState<CutWorkspaceState>({ job: null, loading: false, solving: false, error: null }),
  withComputed((store) => ({
    items: computed(() => store.job()?.demand_items ?? []),
    patterns: computed(() => store.job()?.patterns ?? []),
    kpis: computed(() => {
      const job = store.job();
      return job ? kpisOf(job) : null;
    }),
    editable: computed(() => {
      const job = store.job();
      return job !== null && isJobEditable(job);
    }),
    executable: computed(() => {
      const job = store.job();
      return job !== null && canExecute(job);
    }),
    pieceCount: computed(() => totalPieces(store.job()?.demand_items ?? [])),
    allocatedCount: computed(() => allocatedPieces(store.job()?.demand_items ?? [])),
  })),
  withMethods((store, api = inject(CuttingApiService)) => {
    const reload = async (id: string): Promise<void> => {
      patchState(store, { job: (await firstValueFrom(api.getJob(id))).data });
    };
    const id = (): string => store.job()?.id ?? '';

    return {
      open: async (jobId: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, {
            job: (await firstValueFrom(api.getJob(jobId))).data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { job: null, loading: false, error: failureOf(error) });
        }
      },
      refresh: (): Promise<void> => reload(id()),
      saveSettings: (payload: CutJobPayload): Promise<CutOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveJob(payload, id()));
          await reload(id());
        }),
      addItems: (items: CutDemandPayload[]): Promise<CutOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.addItems(id(), items));
          await reload(id());
        }),
      importSources: (sources: CutImportSource[]): Promise<CutOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.importSources(id(), sources));
          await reload(id());
        }),
      updateItem: (itemId: string, payload: Partial<CutDemandPayload>): Promise<CutOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.updateItem(id(), itemId, payload));
          await reload(id());
        }),
      removeItem: (itemId: string): Promise<CutOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteItem(id(), itemId));
          await reload(id());
        }),
      /** Runs the solver; a simulation (quote what-if) locks no stock. */
      solve: async (options: { simulate?: boolean; seed?: number } = {}): Promise<CutOutcome> => {
        patchState(store, { solving: true });
        try {
          patchState(store, {
            job: (await firstValueFrom(api.solve(id(), options))).data,
            solving: false,
          });
          return CUT_OK;
        } catch (error) {
          patchState(store, { solving: false });
          return failureOf(error);
        }
      },
      cancel: (): Promise<CutOutcome> =>
        attempt(async () => {
          patchState(store, { job: (await firstValueFrom(api.cancelJob(id()))).data });
        }),
      /** One cut of the machine program: the labels of the pieces it releases come back. */
      confirmStep: async (
        patternId: string,
        step: number,
      ): Promise<CutOutcome & { labels: CutLabel[] }> => {
        try {
          const result = (await firstValueFrom(api.confirmStep(id(), patternId, step))).data;
          await reload(id());
          return { ...CUT_OK, labels: result.labels };
        } catch (error) {
          return { ...failureOf(error), labels: [] };
        }
      },
      /** The whole pattern: stock deducted, reusable remnants registered in the WMS. */
      confirmPattern: async (
        patternId: string,
        location: string | null,
      ): Promise<CutOutcome & { result: CutPatternResult | null }> => {
        try {
          const result = (await firstValueFrom(api.confirmPattern(id(), patternId, { location })))
            .data;
          await reload(id());
          return { ...CUT_OK, result };
        } catch (error) {
          return { ...failureOf(error), result: null };
        }
      },
      /** Downloads a CNC / shop-floor file of the job. */
      download: (format: CutExportFormat): Promise<CutOutcome> =>
        attempt(async () => {
          const blob = await firstValueFrom(api.exportJob(id(), format));
          downloadBlob(blob, exportFileName(store.job()?.job_code ?? id(), format));
        }),
      close: (): void => patchState(store, { job: null, error: null }),
    };
  }),
);

// --- WMS remnants ---

export interface CutRemnantsState {
  items: CutRemnantLot[];
  meta: CutPageMeta | null;
  filters: CutRemnantFilters;
  loading: boolean;
  error: CutOutcome | null;
}

export const CuttingRemnantsStore = signalStore(
  withState<CutRemnantsState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withComputed((store) => ({
    available: computed(() => store.items().filter((lot) => lot.status === 'Available')),
    totalValue: computed(() =>
      store
        .items()
        .filter((lot) => lot.status === 'Available' || lot.status === 'Reserved')
        .reduce((sum, lot) => sum + lot.unit_cost, 0),
    ),
  })),
  withMethods((store, api = inject(CuttingApiService)) => ({
    load: async (filters: CutRemnantFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listRemnants({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    save: (payload: CutRemnantPayload, id: string | null = null): Promise<CutOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveRemnant(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    saveDefects: (id: string, zones: CutDefectZone[]): Promise<CutOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveDefectZones(id, zones))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<CutOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteRemnant(id));
        patchState(store, { items: store.items().filter((lot) => lot.id !== id) });
      }),
  })),
);

// --- Stock profiles ---

export interface CutStockState {
  items: CutStockProfile[];
  meta: CutPageMeta | null;
  loading: boolean;
  error: CutOutcome | null;
}

export const CuttingStockStore = signalStore(
  withState<CutStockState>({ items: [], meta: null, loading: false, error: null }),
  withMethods((store, api = inject(CuttingApiService)) => ({
    load: async (filters: CutProfileFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listProfiles({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    save: (payload: CutStockProfilePayload, id: string | null = null): Promise<CutOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveProfile(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<CutOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteProfile(id));
        patchState(store, { items: store.items().filter((profile) => profile.id !== id) });
      }),
  })),
);

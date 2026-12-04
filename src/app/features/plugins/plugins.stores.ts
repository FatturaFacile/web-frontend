import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  PlgCatalogFilters,
  PlgCatalogPlugin,
  PlgExecution,
  PlgInstallPayload,
  PlgInstalledPlugin,
  PlgPageMeta,
  PlgSettings,
  PlgSlotPlugin,
  PlgUpgradePayload,
  PluginsApiService,
} from '@core';
import { attempt, failureOf, PlgOutcome } from './plugins.util';

// --- Catalog ---

export interface PlgCatalogState {
  items: PlgCatalogPlugin[];
  meta: PlgPageMeta | null;
  filters: PlgCatalogFilters;
  loading: boolean;
  error: PlgOutcome | null;
}

export const DEFAULT_CATALOG_FILTERS: PlgCatalogFilters = {
  category: null,
  search: null,
  verified: null,
  installed: null,
  page: 1,
  per_page: 9,
};

/** The marketplace catalog with its filters (category, search term, verification and installation status) and its page. */
export const PluginsCatalogStore = signalStore(
  withState<PlgCatalogState>({
    items: [],
    meta: null,
    filters: DEFAULT_CATALOG_FILTERS,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    total: computed(() => store.meta()?.total ?? 0),
    page: computed(() => store.filters().page ?? 1),
    pageSize: computed(() => store.filters().per_page ?? DEFAULT_CATALOG_FILTERS.per_page ?? 9),
  })),
  withMethods((store, api = inject(PluginsApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getCatalog(store.filters()));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Changes some filters and goes back to the first page, unless the change is the page itself. */
      setFilters: async (changes: Partial<PlgCatalogFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page: 1, ...changes } });
        await load();
      },
      /** The row of the catalog after an installation, an upgrade or a withdrawal changed its state. */
      refreshItem: async (pluginId: string): Promise<void> => {
        try {
          const response = await firstValueFrom(api.getCatalogPlugin(pluginId));
          patchState(store, {
            items: store
              .items()
              .map((item) => (item.plugin_id === pluginId ? response.data : item)),
          });
        } catch {
          // The list is reloaded by the caller when the row can no longer be read.
        }
      },
    };
  }),
);

// --- Installed plugins ---

export interface PlgInstalledState {
  items: PlgInstalledPlugin[];
  loading: boolean;
  /** Id of the installation a write is running for. */
  busyId: string | null;
  error: PlgOutcome | null;
}

/** The plugins installed by the company and the actions on them. Every write answers its outcome instead of throwing. */
export const InstalledPluginsStore = signalStore(
  withState<PlgInstalledState>({ items: [], loading: false, busyId: null, error: null }),
  withComputed((store) => ({
    updatesAvailable: computed(() => store.items().filter((item) => item.update_available).length),
  })),
  withMethods((store, api = inject(PluginsApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getInstalled());
        patchState(store, { items: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    /** Runs a write on one installation and replaces its row with the answer. */
    const write = (
      id: string,
      call: () => Promise<{ data: PlgInstalledPlugin }>,
    ): Promise<PlgOutcome> => {
      patchState(store, { busyId: id });

      return attempt(async () => {
        const response = await call();
        patchState(store, {
          items: store.items().map((item) => (item.id === id ? response.data : item)),
        });
      }).finally(() => patchState(store, { busyId: null }));
    };

    return {
      load,
      install: async (payload: PlgInstallPayload): Promise<PlgOutcome> => {
        patchState(store, { busyId: payload.plugin_id });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.install(payload));
          await load();
        });
        patchState(store, { busyId: null });

        return outcome;
      },
      upgrade: (id: string, payload: PlgUpgradePayload): Promise<PlgOutcome> =>
        write(id, () => firstValueFrom(api.upgrade(id, payload))),
      configure: (id: string, settings: PlgSettings): Promise<PlgOutcome> =>
        write(id, () => firstValueFrom(api.configure(id, settings))),
      setEnabled: (id: string, enabled: boolean): Promise<PlgOutcome> =>
        write(id, () => firstValueFrom(api.setEnabled(id, enabled))),
      resetCircuitBreaker: (id: string): Promise<PlgOutcome> =>
        write(id, () => firstValueFrom(api.resetCircuitBreaker(id))),
    };
  }),
);

// --- Execution audit ---

export interface PlgLogState {
  items: PlgExecution[];
  meta: PlgPageMeta | null;
  pluginId: string | null;
  /** `null` shows every execution, `true` the successful ones, `false` the failed ones. */
  success: boolean | null;
  page: number;
  loading: boolean;
  error: PlgOutcome | null;
}

/** The paginated execution audit of one plugin, filtered by outcome. */
export const PluginExecutionLogStore = signalStore(
  withState<PlgLogState>({
    items: [],
    meta: null,
    pluginId: null,
    success: null,
    page: 1,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(PluginsApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.getExecutions({
            plugin_id: store.pluginId(),
            success: store.success(),
            page: store.page(),
            per_page: 10,
          }),
        );
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      open: async (pluginId: string): Promise<void> => {
        patchState(store, { pluginId, success: null, page: 1, items: [], meta: null });
        await load();
      },
      setSuccess: async (success: boolean | null): Promise<void> => {
        patchState(store, { success, page: 1 });
        await load();
      },
      setPage: async (page: number): Promise<void> => {
        patchState(store, { page });
        await load();
      },
    };
  }),
);

// --- UI slot ---

export interface PlgSlotState {
  plugins: PlgSlotPlugin[];
  loading: boolean;
  failed: boolean;
}

/** The widgets the installed plugins render in one UI slot. A failure to read the slot never breaks the page around it. */
export const PluginSlotStore = signalStore(
  withState<PlgSlotState>({ plugins: [], loading: false, failed: false }),
  withMethods((store, api = inject(PluginsApiService)) => ({
    load: async (slot: string): Promise<void> => {
      patchState(store, { loading: true, failed: false });
      try {
        const response = await firstValueFrom(api.getSlot(slot));
        patchState(store, { plugins: response.data.plugins, loading: false });
      } catch {
        patchState(store, { plugins: [], loading: false, failed: true });
      }
    },
  })),
);

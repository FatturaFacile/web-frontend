import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdminApiService,
  InventoryApiService,
  PoolWellnessApiService,
  PwAsset,
  PwAssetPayload,
  PwCampaignPayload,
  PwCampaignPreview,
  PwCampaignResult,
  PwChemistryLog,
  PwContract,
  PwContractFilters,
  PwContractPayload,
  PwDashboard,
  PwDictionary,
  PwDosingRule,
  PwDosingRulePayload,
  PwEvaluatePayload,
  PwEvaluation,
  PwIngestPayload,
  PwInstallation,
  PwInstallationFilters,
  PwInstallationPayload,
  PwLogPayload,
  PwPageMeta,
  PwPendingBillingGroup,
  PwRegisterData,
  PwRegisterEntryPayload,
  PwRegisterFilters,
  PwVisit,
  PwVisitCompletePayload,
  PwVisitCompleteResult,
  PwVisitFilters,
  PwVisitReport,
  PwVisitUpdatePayload,
  PwWeeklyRoute,
} from '@core';
import {
  attempt,
  failureOf,
  PW_OK,
  PwOutcome,
  shiftWeek,
  todayIso,
  weekStartOf,
} from './pool-wellness.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

/** An option of a select that picks a user or a warehouse. */
export interface PwOption {
  id: string;
  name: string;
}

export interface PwLookupState {
  dictionary: PwDictionary | null;
  installations: PwInstallation[];
  technicians: PwOption[];
  vanWarehouses: PwOption[];
  loaded: boolean;
}

/** Catalogs of the dictionary (parameters, standards, chemicals, checklists) and the installations of the selects, loaded once. */
export const PoolWellnessLookupStore = signalStore(
  { providedIn: 'root' },
  withState<PwLookupState>({
    dictionary: null,
    installations: [],
    technicians: [],
    vanWarehouses: [],
    loaded: false,
  }),
  withComputed((store) => ({
    catalogs: computed(() => store.dictionary()?.catalogs ?? null),
    parameters: computed(() => store.dictionary()?.catalogs.parameters ?? []),
    standards: computed(() => store.dictionary()?.catalogs.standards ?? {}),
    chemicals: computed(() => store.dictionary()?.catalogs.chemicals ?? []),
    checklists: computed(() => store.dictionary()?.catalogs.checklists ?? {}),
    activeInstallations: computed(() =>
      store.installations().filter((installation) => installation.is_active),
    ),
  })),
  withMethods(
    (
      store,
      api = inject(PoolWellnessApiService),
      admin = inject(AdminApiService),
      inventory = inject(InventoryApiService),
    ) => ({
      load: async (force = false): Promise<void> => {
        if (store.loaded() && !force) {
          return;
        }
        try {
          const [dictionary, installations] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(api.listInstallations({ per_page: 100 })),
          ]);
          patchState(store, {
            dictionary: dictionary.data,
            installations: installations.data,
            loaded: true,
          });
        } catch {
          patchState(store, { dictionary: null, installations: [], loaded: false });
          return;
        }
        // The technicians (users) and the van warehouses are optional helpers of the forms: a refusal leaves the selects empty.
        const [users, warehouses] = await Promise.allSettled([
          firstValueFrom(admin.listUsers({ per_page: 100 })),
          firstValueFrom(inventory.getWarehouses({ type: 'van', is_active: true })),
        ]);
        patchState(store, {
          technicians:
            users.status === 'fulfilled'
              ? users.value.data
                  .filter((user) => user.is_active)
                  .map((user) => ({ id: user.id, name: user.name }))
              : [],
          vanWarehouses:
            warehouses.status === 'fulfilled'
              ? warehouses.value.data.map((warehouse) => ({
                  id: warehouse.id,
                  name: warehouse.name,
                }))
              : [],
        });
      },
      refreshInstallations: async (): Promise<void> => {
        try {
          const installations = await firstValueFrom(api.listInstallations({ per_page: 100 }));
          patchState(store, { installations: installations.data });
        } catch {
          patchState(store, { installations: [] });
        }
      },
    }),
  ),
);

// --- Dashboard, campaigns and weekly route ---

export interface PwDashboardState {
  dashboard: PwDashboard | null;
  weekStart: string;
  route: PwWeeklyRoute | null;
  preview: PwCampaignPreview | null;
  previewing: boolean;
  previewError: PwOutcome | null;
  result: PwCampaignResult | null;
  loading: boolean;
  routeLoading: boolean;
  error: PwOutcome | null;
}

export const PoolWellnessDashboardStore = signalStore(
  withState<PwDashboardState>({
    dashboard: null,
    weekStart: weekStartOf(todayIso()),
    route: null,
    preview: null,
    previewing: false,
    previewError: null,
    result: null,
    loading: false,
    routeLoading: false,
    error: null,
  }),
  withMethods((store, api = inject(PoolWellnessApiService)) => {
    const loadRoute = async (weekStart: string): Promise<void> => {
      patchState(store, { weekStart, routeLoading: true });
      try {
        const route = (await firstValueFrom(api.getWeeklyRoute(weekStart))).data;
        patchState(store, { route, routeLoading: false });
      } catch (error) {
        patchState(store, { route: null, routeLoading: false, error: failureOf(error) });
      }
    };

    return {
      load: async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const dashboard = (await firstValueFrom(api.getDashboard())).data;
          patchState(store, { dashboard, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
        await loadRoute(store.weekStart());
      },
      loadRoute,
      /** Moves the board to the week that is `delta` weeks away. */
      shiftWeek: (delta: number): Promise<void> => loadRoute(shiftWeek(store.weekStart(), delta)),
      /** Asks the API which visits the campaign would create and which installations it would skip, before anything is saved. */
      previewCampaign: async (payload: PwCampaignPayload): Promise<void> => {
        patchState(store, { previewing: true, previewError: null, result: null });
        try {
          const preview = (await firstValueFrom(api.previewCampaign(payload))).data;
          patchState(store, { preview, previewing: false });
        } catch (error) {
          patchState(store, { preview: null, previewing: false, previewError: failureOf(error) });
        }
      },
      /** Creates the visits; the dashboard and the route board are read again so they show them. */
      createCampaign: async (payload: PwCampaignPayload): Promise<PwOutcome> => {
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.createCampaign(payload))).data;
          patchState(store, { result, preview: null });
        });
        if (outcome.ok) {
          try {
            patchState(store, { dashboard: (await firstValueFrom(api.getDashboard())).data });
          } catch {
            // The campaign is saved; the figures are refreshed on the next load.
          }
          await loadRoute(store.weekStart());
        }
        return outcome;
      },
      clearCampaign: (): void =>
        patchState(store, { preview: null, previewing: false, previewError: null, result: null }),
    };
  }),
);

// --- Installations ---

export interface PwInstallationsState {
  items: PwInstallation[];
  meta: PwPageMeta | null;
  detail: PwInstallation | null;
  assets: PwAsset[];
  logs: PwChemistryLog[];
  contracts: PwContract[];
  loading: boolean;
  error: PwOutcome | null;
}

export const PoolWellnessInstallationsStore = signalStore(
  withState<PwInstallationsState>({
    items: [],
    meta: null,
    detail: null,
    assets: [],
    logs: [],
    contracts: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(PoolWellnessApiService)) => ({
    load: async (filters: PwInstallationFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listInstallations({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    /** Opens the detail view: the installation with its technical room, its chemistry history and its contracts. */
    open: async (id: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [detail, assets, logs, contracts] = await Promise.all([
          firstValueFrom(api.getInstallation(id)),
          firstValueFrom(api.listAssets(id)),
          firstValueFrom(api.listLogs({ installation_id: id, per_page: 20 })),
          firstValueFrom(api.listContracts({ installation_id: id })),
        ]);
        patchState(store, {
          detail: detail.data,
          assets: assets.data,
          logs: logs.data,
          contracts: contracts.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { detail: null, loading: false, error: failureOf(error) });
      }
    },
    close: (): void =>
      patchState(store, { detail: null, assets: [], logs: [], contracts: [], error: null }),
    /** Creates an installation; the answer carries its id so the screen can open the detail view. */
    create: async (payload: PwInstallationPayload): Promise<PwOutcome & { id: string | null }> => {
      try {
        const saved = (await firstValueFrom(api.saveInstallation(payload))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return { ...PW_OK, id: saved.id };
      } catch (error) {
        return { ...failureOf(error), id: null };
      }
    },
    save: (payload: PwInstallationPayload, id: string): Promise<PwOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveInstallation(payload, id))).data;
        patchState(store, { detail: saved, items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<PwOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteInstallation(id));
        patchState(store, { items: store.items().filter((item) => item.id !== id) });
      }),
    saveAsset: (
      installationId: string,
      payload: PwAssetPayload,
      assetId: string | null = null,
    ): Promise<PwOutcome> =>
      attempt(async () => {
        const asset = (
          await firstValueFrom(
            assetId === null
              ? api.createAsset(installationId, payload)
              : api.updateAsset(assetId, payload),
          )
        ).data;
        patchState(store, { assets: upsert(store.assets(), asset) });
      }),
    removeAsset: (id: string): Promise<PwOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteAsset(id));
        patchState(store, { assets: store.assets().filter((asset) => asset.id !== id) });
      }),
  })),
);

// --- Chemistry calculator ---

export interface PwCalculatorState {
  evaluation: PwEvaluation | null;
  evaluating: boolean;
  evaluateError: PwOutcome | null;
  saving: boolean;
  lastLog: PwChemistryLog | null;
}

export const PoolWellnessCalculatorStore = signalStore(
  withState<PwCalculatorState>({
    evaluation: null,
    evaluating: false,
    evaluateError: null,
    saving: false,
    lastLog: null,
  }),
  withMethods((store, api = inject(PoolWellnessApiService)) => {
    /** Only the answer of the latest request is kept: a slow answer to an older reading never overwrites a newer one. */
    let latest = 0;

    return {
      evaluate: async (payload: PwEvaluatePayload): Promise<void> => {
        latest += 1;
        const ticket = latest;
        patchState(store, { evaluating: true, evaluateError: null });
        try {
          const evaluation = (await firstValueFrom(api.evaluate(payload))).data;
          if (ticket === latest) {
            patchState(store, { evaluation, evaluating: false });
          }
        } catch (error) {
          if (ticket === latest) {
            patchState(store, {
              evaluation: null,
              evaluating: false,
              evaluateError: failureOf(error),
            });
          }
        }
      },
      clear: (): void => {
        latest += 1;
        patchState(store, { evaluation: null, evaluating: false, evaluateError: null });
      },
      /** Logs the reading in the register of the installation (the one-click action of the calculator). */
      saveLog: async (payload: PwLogPayload): Promise<PwOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          const log = (await firstValueFrom(api.saveLog(payload))).data;
          patchState(store, { lastLog: log });
        });
        patchState(store, { saving: false });
        return outcome;
      },
      /** Imports the JSON of a photometer or a controller; the API parses the vendor format and logs the readings. */
      ingest: async (payload: PwIngestPayload): Promise<PwOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          const log = (await firstValueFrom(api.ingest(payload))).data;
          patchState(store, { lastLog: log });
        });
        patchState(store, { saving: false });
        return outcome;
      },
      clearLog: (): void => patchState(store, { lastLog: null }),
    };
  }),
);

// --- Contracts and dosing rules ---

export interface PwContractsState {
  contracts: PwContract[];
  rules: PwDosingRule[];
  loading: boolean;
  error: PwOutcome | null;
}

export const PoolWellnessContractsStore = signalStore(
  withState<PwContractsState>({ contracts: [], rules: [], loading: false, error: null }),
  withMethods((store, api = inject(PoolWellnessApiService)) => ({
    load: async (filters: PwContractFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const contracts = (await firstValueFrom(api.listContracts(filters))).data;
        patchState(store, { contracts, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    save: (payload: PwContractPayload, id: string | null = null): Promise<PwOutcome> =>
      attempt(async () => {
        const contract = (await firstValueFrom(api.saveContract(payload, id))).data;
        patchState(store, { contracts: upsert(store.contracts(), contract) });
      }),
    loadRules: async (): Promise<void> => {
      try {
        patchState(store, { rules: (await firstValueFrom(api.listDosingRules())).data });
      } catch (error) {
        patchState(store, { rules: [], error: failureOf(error) });
      }
    },
    /** A tenant rule overrides the global one of the same target: the list is read again so both show their state. */
    saveRule: (payload: PwDosingRulePayload, id: string | null = null): Promise<PwOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.saveDosingRule(payload, id));
        patchState(store, { rules: (await firstValueFrom(api.listDosingRules())).data });
      }),
  })),
);

// --- Visits, execution, report and billing ---

export interface PwVisitsState {
  visits: PwVisit[];
  meta: PwPageMeta | null;
  billing: PwPendingBillingGroup[];
  result: PwVisitCompleteResult | null;
  report: PwVisitReport | null;
  reportLoading: boolean;
  loading: boolean;
  error: PwOutcome | null;
}

export const PoolWellnessVisitsStore = signalStore(
  withState<PwVisitsState>({
    visits: [],
    meta: null,
    billing: [],
    result: null,
    report: null,
    reportLoading: false,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(PoolWellnessApiService)) => ({
    load: async (filters: PwVisitFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listVisits({ per_page: 25, ...filters }));
        patchState(store, { visits: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    loadBilling: async (): Promise<void> => {
      try {
        patchState(store, { billing: (await firstValueFrom(api.getPendingBillingLines())).data });
      } catch (error) {
        patchState(store, { billing: [], error: failureOf(error) });
      }
    },
    /** Reschedules, reassigns or cancels a visit. */
    update: (id: string, payload: PwVisitUpdatePayload): Promise<PwOutcome> =>
      attempt(async () => {
        const visit = (await firstValueFrom(api.updateVisit(id, payload))).data;
        patchState(store, { visits: upsert(store.visits(), visit) });
      }),
    /** Completes a visit: the answer carries the lines to bill and the stock movements of the van, and the pending billing is read again. */
    complete: (id: string, payload: PwVisitCompletePayload): Promise<PwOutcome> =>
      attempt(async () => {
        const result = (await firstValueFrom(api.completeVisit(id, payload))).data;
        patchState(store, { result, visits: upsert(store.visits(), result.visit) });
        try {
          patchState(store, { billing: (await firstValueFrom(api.getPendingBillingLines())).data });
        } catch {
          // The visit is completed; the billing list is read again when its tab opens.
        }
      }),
    clearResult: (): void => patchState(store, { result: null }),
    loadReport: async (id: string): Promise<void> => {
      patchState(store, { reportLoading: true });
      try {
        patchState(store, {
          report: (await firstValueFrom(api.getVisitReport(id))).data,
          reportLoading: false,
        });
      } catch (error) {
        patchState(store, { report: null, reportLoading: false, error: failureOf(error) });
      }
    },
    closeReport: (): void => patchState(store, { report: null, reportLoading: false }),
  })),
);

// --- Self-control register ---

export interface PwRegisterState {
  data: PwRegisterData | null;
  meta: PwPageMeta | null;
  loading: boolean;
  error: PwOutcome | null;
}

export const PoolWellnessRegisterStore = signalStore(
  withState<PwRegisterState>({ data: null, meta: null, loading: false, error: null }),
  withComputed((store) => ({
    entries: computed(() => store.data()?.entries ?? []),
    summary: computed(() => store.data()?.summary ?? null),
  })),
  withMethods((store, api = inject(PoolWellnessApiService)) => ({
    load: async (filters: PwRegisterFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.getRegister({ per_page: 25, ...filters }));
        patchState(store, { data: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    /** Adds a backwash, make-up water, sanitization or inspection entry; the caller reads the register again with its filters. */
    addEntry: (payload: PwRegisterEntryPayload): Promise<PwOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.addRegisterEntry(payload));
      }),
  })),
);

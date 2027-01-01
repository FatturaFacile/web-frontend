import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  RtiAdjustPayload,
  RtiApiService,
  RtiBalance,
  RtiBalanceFilters,
  RtiBilling,
  RtiBillingFilters,
  RtiBillingPreview,
  RtiBillingRunPayload,
  RtiCompleteCyclePayload,
  RtiContainerType,
  RtiContainerTypeFilters,
  RtiContainerTypePayload,
  RtiCounterpartyType,
  RtiCycle,
  RtiDashboard,
  RtiDepositBalance,
  RtiDepositEntry,
  RtiDepositFilters,
  RtiDispatchPayload,
  RtiGeneratePayload,
  RtiGenerateResult,
  RtiLostPayload,
  RtiMovement,
  RtiMovementFilters,
  RtiOpenCyclePayload,
  RtiPageMeta,
  RtiPickup,
  RtiPickupFilters,
  RtiPickupPayload,
  RtiResolvedTerms,
  RtiResolveFilters,
  RtiReturnPayload,
  RtiRule,
  RtiRuleFilters,
  RtiRulePayload,
  RtiSanitationFilters,
  RtiScanResult,
  RtiSchedulePayload,
  RtiStatement,
  RtiStatementSendResult,
  RtiTimeline,
  RtiTransferPayload,
  RtiUnit,
  RtiUnitFilters,
  RtiUnitPayload,
} from '@core';
import { RtiDirectory } from './rti-directory';
import { problemOf, RtiProblem } from './rti.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface RtiOutcome<T = null> {
  ok: boolean;
  problem: RtiProblem | null;
  value: T | null;
}

async function attempt<T>(work: () => Promise<T>): Promise<RtiOutcome<T>> {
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

// --- Dashboard ---

export interface RtiDashboardState {
  dashboard: RtiDashboard | null;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiDashboardStore = signalStore(
  withState<RtiDashboardState>({ dashboard: null, loading: false, error: null }),
  withMethods((store, api = inject(RtiApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          dashboard: (await firstValueFrom(api.getDashboard())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

// --- Container types and rules ---

export interface RtiCatalogState {
  types: RtiContainerType[];
  typesMeta: RtiPageMeta | null;
  typeFilters: RtiContainerTypeFilters;
  rules: RtiRule[];
  rulesMeta: RtiPageMeta | null;
  ruleFilters: RtiRuleFilters;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiCatalogStore = signalStore(
  withState<RtiCatalogState>({
    types: [],
    typesMeta: null,
    typeFilters: {},
    rules: [],
    rulesMeta: null,
    ruleFilters: {},
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => ({
    loadTypes: async (filters: RtiContainerTypeFilters = store.typeFilters()): Promise<void> => {
      patchState(store, { typeFilters: filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listTypes({ per_page: 25, ...filters }));
        patchState(store, { types: page.data, typesMeta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    saveType: (
      payload: RtiContainerTypePayload,
      id: string | null,
    ): Promise<RtiOutcome<RtiContainerType>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveType(payload, id))).data;
        patchState(store, { types: upsert(store.types(), saved) });
        return saved;
      }),
    removeType: (id: string): Promise<RtiOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteType(id));
        patchState(store, { types: store.types().filter((type) => type.id !== id) });
        return null;
      }),
    loadRules: async (filters: RtiRuleFilters = store.ruleFilters()): Promise<void> => {
      patchState(store, { ruleFilters: filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listRules({ per_page: 50, ...filters }));
        patchState(store, {
          rules: await directory.rules(page.data),
          rulesMeta: page.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    saveRule: (payload: RtiRulePayload, id: string | null): Promise<RtiOutcome<RtiRule>> =>
      attempt(async () => {
        const [saved] = await directory.rules([
          (await firstValueFrom(api.saveRule(payload, id))).data,
        ]);
        patchState(store, { rules: upsert(store.rules(), saved) });
        return saved;
      }),
    removeRule: (id: string): Promise<RtiOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteRule(id));
        patchState(store, { rules: store.rules().filter((rule) => rule.id !== id) });
        return null;
      }),
    resolve: (filters: RtiResolveFilters): Promise<RtiOutcome<RtiResolvedTerms>> =>
      attempt(async () => (await firstValueFrom(api.resolveTerms(filters))).data),
  })),
);

// --- Units ---

export interface RtiUnitsState {
  items: RtiUnit[];
  meta: RtiPageMeta | null;
  filters: RtiUnitFilters;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiUnitsStore = signalStore(
  withState<RtiUnitsState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => ({
    load: async (filters: RtiUnitFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listUnits({ per_page: 25, ...filters }));
        patchState(store, {
          items: await directory.units(page.data),
          meta: page.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (payload: RtiUnitPayload, id: string | null): Promise<RtiOutcome<RtiUnit>> =>
      attempt(async () => {
        const [saved] = await directory.units([
          (await firstValueFrom(api.saveUnit(payload, id))).data,
        ]);
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }),
    remove: (id: string): Promise<RtiOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteUnit(id));
        patchState(store, { items: store.items().filter((unit) => unit.id !== id) });
        return null;
      }),
    generate: (payload: RtiGeneratePayload): Promise<RtiOutcome<RtiGenerateResult>> =>
      attempt(async () => {
        const result = (await firstValueFrom(api.generateUnits(payload))).data;
        patchState(store, { items: [...(await directory.units(result.units)), ...store.items()] });
        return result;
      }),
    timeline: (id: string): Promise<RtiOutcome<RtiTimeline>> =>
      attempt(async () => {
        const timeline = (await firstValueFrom(api.getTimeline(id))).data;
        const [unit] = await directory.units([timeline.unit]);
        return { ...timeline, unit };
      }),
    scan: (code: string): Promise<RtiOutcome<RtiScanResult>> =>
      attempt(async () => (await firstValueFrom(api.scanUnit(code))).data),
  })),
);

// --- Custody ledger ---

export interface RtiCustodyState {
  items: RtiMovement[];
  meta: RtiPageMeta | null;
  filters: RtiMovementFilters;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiCustodyStore = signalStore(
  withState<RtiCustodyState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => {
    const prepend = async (posted: RtiMovement[]): Promise<RtiMovement[]> => {
      const movements = await directory.movements(posted);
      patchState(store, { items: [...movements, ...store.items()] });
      return movements;
    };

    return {
      load: async (filters: RtiMovementFilters = store.filters()): Promise<void> => {
        patchState(store, { filters, loading: true, error: null });
        try {
          const page = await firstValueFrom(api.listMovements({ per_page: 25, ...filters }));
          patchState(store, {
            items: await directory.movements(page.data),
            meta: page.meta ?? null,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      dispatch: (payload: RtiDispatchPayload): Promise<RtiOutcome<RtiMovement[]>> =>
        attempt(async () => prepend((await firstValueFrom(api.dispatch(payload))).data)),
      receive: (payload: RtiReturnPayload): Promise<RtiOutcome<RtiMovement[]>> =>
        attempt(async () => prepend((await firstValueFrom(api.registerReturn(payload))).data)),
      transfer: (payload: RtiTransferPayload): Promise<RtiOutcome<RtiMovement[]>> =>
        attempt(async () => prepend((await firstValueFrom(api.transfer(payload))).data)),
      adjust: (payload: RtiAdjustPayload): Promise<RtiOutcome<RtiMovement[]>> =>
        attempt(async () => prepend((await firstValueFrom(api.adjust(payload))).data)),
      scan: (code: string): Promise<RtiOutcome<RtiScanResult>> =>
        attempt(async () => (await firstValueFrom(api.scanUnit(code))).data),
      declareLost: (payload: RtiLostPayload): Promise<RtiOutcome<RtiBilling[]>> =>
        attempt(async () => (await firstValueFrom(api.declareLost(payload))).data),
    };
  }),
);

// --- Balances, statements and pickup requests ---

export interface RtiBalancesState {
  balances: RtiBalance[];
  meta: RtiPageMeta | null;
  filters: RtiBalanceFilters;
  pickups: RtiPickup[];
  pickupsMeta: RtiPageMeta | null;
  pickupFilters: RtiPickupFilters;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiBalancesStore = signalStore(
  withState<RtiBalancesState>({
    balances: [],
    meta: null,
    filters: {},
    pickups: [],
    pickupsMeta: null,
    pickupFilters: { open_only: true },
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => ({
    loadBalances: async (filters: RtiBalanceFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listBalances({ per_page: 25, ...filters }));
        patchState(store, {
          balances: await directory.balances(page.data),
          meta: page.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    statement: (type: RtiCounterpartyType, id: string): Promise<RtiOutcome<RtiStatement>> =>
      attempt(async () => (await firstValueFrom(api.getStatement(type, id))).data),
    sendStatement: (
      type: RtiCounterpartyType,
      id: string,
    ): Promise<RtiOutcome<RtiStatementSendResult>> =>
      attempt(async () => (await firstValueFrom(api.sendStatement(type, id))).data),
    downloadStatement: (type: RtiCounterpartyType, id: string): Promise<RtiOutcome<Blob>> =>
      attempt(() => firstValueFrom(api.downloadStatement(type, id))),
    loadPickups: async (filters: RtiPickupFilters = store.pickupFilters()): Promise<void> => {
      patchState(store, { pickupFilters: filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listPickups({ per_page: 25, ...filters }));
        patchState(store, { pickups: page.data, pickupsMeta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    createPickup: (payload: RtiPickupPayload): Promise<RtiOutcome<RtiPickup>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.createPickup(payload))).data;
        patchState(store, { pickups: upsert(store.pickups(), saved) });
        return saved;
      }),
    schedulePickup: (id: string, payload: RtiSchedulePayload): Promise<RtiOutcome<RtiPickup>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.schedulePickup(id, payload))).data;
        patchState(store, { pickups: upsert(store.pickups(), saved) });
        return saved;
      }),
    completePickup: (id: string): Promise<RtiOutcome<RtiPickup>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.completePickup(id))).data;
        patchState(store, { pickups: upsert(store.pickups(), saved) });
        return saved;
      }),
    cancelPickup: (id: string): Promise<RtiOutcome<RtiPickup>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.cancelPickup(id))).data;
        patchState(store, { pickups: upsert(store.pickups(), saved) });
        return saved;
      }),
  })),
);

// --- Sanitation and ADR inspection ---

export interface RtiSanitationState {
  queue: RtiUnit[];
  meta: RtiPageMeta | null;
  filters: RtiSanitationFilters;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiSanitationStore = signalStore(
  withState<RtiSanitationState>({
    queue: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => {
    const refresh = async (): Promise<void> => {
      const page = await firstValueFrom(api.listQueue({ per_page: 25, ...store.filters() }));
      patchState(store, { queue: await directory.units(page.data), meta: page.meta ?? null });
    };

    return {
      load: async (filters: RtiSanitationFilters = store.filters()): Promise<void> => {
        patchState(store, { filters, loading: true, error: null });
        try {
          await refresh();
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      openCycle: (payload: RtiOpenCyclePayload): Promise<RtiOutcome<RtiCycle>> =>
        attempt(async () => {
          const cycle = (await firstValueFrom(api.openCycle(payload))).data;
          await refresh();
          return cycle;
        }),
      startCycle: (id: string): Promise<RtiOutcome<RtiCycle>> =>
        attempt(async () => {
          const cycle = (await firstValueFrom(api.startCycle(id))).data;
          await refresh();
          return cycle;
        }),
      completeCycle: (
        id: string,
        payload: RtiCompleteCyclePayload,
      ): Promise<RtiOutcome<RtiCycle>> =>
        attempt(async () => {
          const cycle = (await firstValueFrom(api.completeCycle(id, payload))).data;
          await refresh();
          return cycle;
        }),
      cycles: (unitId: string): Promise<RtiOutcome<RtiCycle[]>> =>
        attempt(
          async () =>
            (await firstValueFrom(api.listCycles({ rti_serialized_unit_id: unitId, per_page: 50 })))
              .data,
        ),
    };
  }),
);

// --- Billing ---

export interface RtiBillingState {
  items: RtiBilling[];
  meta: RtiPageMeta | null;
  filters: RtiBillingFilters;
  preview: RtiBillingPreview | null;
  loading: boolean;
  error: RtiProblem | null;
}

export const RtiBillingStore = signalStore(
  withState<RtiBillingState>({
    items: [],
    meta: null,
    filters: {},
    preview: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => {
    const replace = async (answer: RtiBilling): Promise<RtiBilling> => {
      const [billing] = await directory.billings([answer]);
      patchState(store, { items: upsert(store.items(), billing) });
      return billing;
    };

    return {
      load: async (filters: RtiBillingFilters = store.filters()): Promise<void> => {
        patchState(store, { filters, loading: true, error: null });
        try {
          const page = await firstValueFrom(api.listBillings({ per_page: 25, ...filters }));
          patchState(store, {
            items: await directory.billings(page.data),
            meta: page.meta ?? null,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      detail: (id: string): Promise<RtiOutcome<RtiBilling>> =>
        attempt(async () => (await firstValueFrom(api.getBilling(id))).data),
      runPreview: (payload: RtiBillingRunPayload): Promise<RtiOutcome<RtiBillingPreview>> =>
        attempt(async () => {
          const preview = await directory.preview(
            (await firstValueFrom(api.previewBilling(payload))).data,
          );
          patchState(store, { preview });
          return preview;
        }),
      clearPreview: (): void => patchState(store, { preview: null }),
      generate: (payload: RtiBillingRunPayload): Promise<RtiOutcome<RtiBilling[]>> =>
        attempt(async () => {
          const created = await directory.billings(
            (await firstValueFrom(api.generateBillings(payload))).data,
          );
          patchState(store, { items: [...created, ...store.items()], preview: null });
          return created;
        }),
      buyout: (payload: RtiLostPayload): Promise<RtiOutcome<RtiBilling[]>> =>
        attempt(async () => {
          const created = await directory.billings(
            (await firstValueFrom(api.declareLost(payload))).data,
          );
          patchState(store, { items: [...created, ...store.items()] });
          return created;
        }),
      approve: (id: string): Promise<RtiOutcome<RtiBilling>> =>
        attempt(async () => replace((await firstValueFrom(api.approveBilling(id))).data)),
      cancel: (id: string): Promise<RtiOutcome<RtiBilling>> =>
        attempt(async () => replace((await firstValueFrom(api.cancelBilling(id))).data)),
      invoice: (id: string): Promise<RtiOutcome<RtiBilling>> =>
        attempt(async () => replace((await firstValueFrom(api.invoiceBilling(id))).data)),
    };
  }),
);

// --- Deposits (cauzione, Pfand) ---

export interface RtiDepositsState {
  entries: RtiDepositEntry[];
  meta: RtiPageMeta | null;
  balances: RtiDepositBalance[];
  filters: RtiDepositFilters;
  loading: boolean;
  error: RtiProblem | null;
}

/** The deposit ledger (charged at the shipment, refunded at the return, forfeited when lost) and the deposit position per customer and type. */
export const RtiDepositsStore = signalStore(
  withState<RtiDepositsState>({
    entries: [],
    meta: null,
    balances: [],
    filters: {},
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(RtiApiService), directory = inject(RtiDirectory)) => ({
    load: async (filters: RtiDepositFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const [entries, balances] = await Promise.all([
          firstValueFrom(api.listDeposits({ per_page: 25, ...filters })),
          firstValueFrom(
            api.listDepositBalances({ ...filters, entry_type: undefined, page: undefined }),
          ),
        ]);
        patchState(store, {
          entries: await directory.depositEntries(entries.data),
          meta: entries.meta ?? null,
          balances: await directory.depositBalances(balances.data),
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

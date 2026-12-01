import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ResourceApiService,
  ShelfLifeAllocation,
  ShelfLifeAllocationRequest,
  ShelfLifeApiService,
  ShelfLifeConfirmOutcome,
  ShelfLifeConfirmPayload,
  ShelfLifeDashboardFilters,
  ShelfLifeKpis,
  ShelfLifeOverrideLog,
  ShelfLifeOverrideLogFilters,
  ShelfLifePageMeta,
  ShelfLifePickList,
  ShelfLifeProblem,
  ShelfLifeRule,
  ShelfLifeRuleFilters,
  ShelfLifeRulePayload,
  ShelfLifeRow,
  ShelfLifeSweepResult,
  ShelfLifeTrafficLight,
  StockLotDto,
} from '@core';
import {
  ResourceLookupService,
  ResourceOption,
} from '@shared/ui/resource-panel/resource-lookup.service';
import { SHELF_LIFE_OK, SHELF_LIFE_PAGE_SIZE, ShelfLifeOutcome } from './shelf-life.util';

/** Runs a write: the outcome carries the HTTP status and the field errors instead of throwing into the template. */
async function attempt(work: () => Promise<unknown>): Promise<ShelfLifeOutcome> {
  try {
    await work();
    return SHELF_LIFE_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function failureOf(error: unknown): ShelfLifeOutcome {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    const errors =
      body !== null && typeof body === 'object'
        ? ((body as { errors?: Record<string, string[]> }).errors ?? {})
        : {};
    return { ok: false, status: error.status, errors };
  }
  return { ok: false, status: null, errors: {} };
}

// --- Lookups ---

export interface ShelfLifeLookupState {
  warehouses: ResourceOption[];
  items: ResourceOption[];
  categories: ResourceOption[];
  customers: ResourceOption[];
  loaded: boolean;
}

/** Warehouses, items, item categories and customers of the selects, loaded once for all the screens. */
export const ShelfLifeLookupStore = signalStore(
  { providedIn: 'root' },
  withState<ShelfLifeLookupState>({
    warehouses: [],
    items: [],
    categories: [],
    customers: [],
    loaded: false,
  }),
  withMethods(
    (store, lookups = inject(ResourceLookupService), resources = inject(ResourceApiService)) => ({
      load: async (): Promise<void> => {
        if (store.loaded()) {
          return;
        }
        try {
          const [warehouses, customers, itemRows] = await Promise.all([
            firstValueFrom(lookups.options('warehouses')),
            firstValueFrom(lookups.options('contacts')),
            firstValueFrom(resources.list('/inventory/items', { per_page: 200 })),
          ]);

          const categories = new Map<string, string>();
          const items = itemRows.rows.map((row): ResourceOption => {
            const categoryId = String(row['category_id'] ?? '');
            const category = row['category'];
            const categoryName =
              category !== null && typeof category === 'object'
                ? String((category as { name?: unknown }).name ?? '')
                : '';
            if (categoryId && !categories.has(categoryId)) {
              categories.set(categoryId, categoryName || categoryId);
            }
            const label = [row['sku'], row['name']].filter((part) => !!part).join(' - ');
            return { value: String(row['id'] ?? ''), label: label || String(row['id'] ?? '') };
          });

          patchState(store, {
            warehouses,
            customers,
            items,
            categories: [...categories].map(([value, label]) => ({ value, label })),
            loaded: true,
          });
        } catch {
          patchState(store, { loaded: false });
        }
      },
    }),
  ),
);

// --- Dashboard ---

export interface ShelfLifeDashboardState {
  filters: ShelfLifeDashboardFilters;
  rows: ShelfLifeRow[];
  meta: ShelfLifePageMeta | null;
  kpis: ShelfLifeKpis | null;
  loading: boolean;
  failed: boolean;
  /** Lot of the open detail drawer. */
  selected: ShelfLifeRow | null;
  lot: StockLotDto | null;
  busy: boolean;
  sweep: ShelfLifeSweepResult | null;
}

const EMPTY_FILTERS: ShelfLifeDashboardFilters = { page: 1, per_page: SHELF_LIFE_PAGE_SIZE };

export const ShelfLifeDashboardStore = signalStore(
  withState<ShelfLifeDashboardState>({
    filters: EMPTY_FILTERS,
    rows: [],
    meta: null,
    kpis: null,
    loading: false,
    failed: false,
    selected: null,
    lot: null,
    busy: false,
    sweep: null,
  }),
  withMethods((store, api = inject(ShelfLifeApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, failed: false });
      try {
        const result = await firstValueFrom(api.getDashboard(store.filters()));
        patchState(store, {
          rows: result.data,
          meta: result.meta ?? null,
          kpis: result.kpis,
          loading: false,
        });
      } catch {
        patchState(store, { loading: false, failed: true });
      }
    };

    return {
      load,
      /** Changes one filter and goes back to the first page. */
      setFilter: async <K extends keyof ShelfLifeDashboardFilters>(
        key: K,
        value: ShelfLifeDashboardFilters[K],
      ): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), [key]: value, page: 1 } });
        await load();
      },
      /** The KPI cards are toggles: a second click on the active card clears the filter. */
      toggleTrafficLight: async (light: ShelfLifeTrafficLight): Promise<void> => {
        const next = store.filters().traffic_light === light ? null : light;
        patchState(store, { filters: { ...store.filters(), traffic_light: next, page: 1 } });
        await load();
      },
      clearFilters: async (): Promise<void> => {
        patchState(store, { filters: EMPTY_FILTERS });
        await load();
      },
      setPage: async (page: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      openLot: async (row: ShelfLifeRow): Promise<void> => {
        patchState(store, { selected: row, lot: null });
        try {
          patchState(store, { lot: await firstValueFrom(api.getLot(row.lot_id)) });
        } catch {
          patchState(store, { lot: null });
        }
      },
      closeLot: (): void => {
        patchState(store, { selected: null, lot: null });
      },
      /** Moves the stock of the lot to the quarantine location and releases its reservations. */
      quarantine: async (lotId: string, reason: string): Promise<ShelfLifeOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.quarantineLot(lotId, reason)));
        patchState(store, { busy: false });
        if (outcome.ok) {
          patchState(store, { selected: null, lot: null });
          await load();
        }
        return outcome;
      },
      runSweep: async (): Promise<ShelfLifeOutcome> => {
        patchState(store, { busy: true, sweep: null });
        const held: { value: ShelfLifeSweepResult | null } = { value: null };
        const outcome = await attempt(async () => {
          held.value = await firstValueFrom(api.runQuarantineCheck());
        });
        patchState(store, { busy: false, sweep: held.value });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      clearSweep: (): void => {
        patchState(store, { sweep: null });
      },
    };
  }),
);

// --- Customer rules ---

export interface ShelfLifeRulesState {
  /** When set, the list shows only the rules of this customer (the customer detail tab). */
  customerId: string | null;
  filters: ShelfLifeRuleFilters;
  rows: ShelfLifeRule[];
  meta: ShelfLifePageMeta | null;
  loading: boolean;
  failed: boolean;
  busy: boolean;
}

export const ShelfLifeRulesStore = signalStore(
  withState<ShelfLifeRulesState>({
    customerId: null,
    filters: { page: 1, per_page: SHELF_LIFE_PAGE_SIZE },
    rows: [],
    meta: null,
    loading: false,
    failed: false,
    busy: false,
  }),
  withMethods((store, api = inject(ShelfLifeApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, failed: false });
      try {
        const filters: ShelfLifeRuleFilters = store.customerId()
          ? { ...store.filters(), customer_id: store.customerId() }
          : store.filters();
        const result = await firstValueFrom(api.listRules(filters));
        patchState(store, { rows: result.data, meta: result.meta ?? null, loading: false });
      } catch {
        patchState(store, { loading: false, failed: true });
      }
    };

    return {
      load,
      setCustomer: async (customerId: string | null): Promise<void> => {
        patchState(store, { customerId, filters: { ...store.filters(), page: 1 } });
        await load();
      },
      setFilter: async <K extends keyof ShelfLifeRuleFilters>(
        key: K,
        value: ShelfLifeRuleFilters[K],
      ): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), [key]: value, page: 1 } });
        await load();
      },
      setPage: async (page: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      save: async (payload: ShelfLifeRulePayload, id?: string): Promise<ShelfLifeOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.saveRule(payload, id)));
        patchState(store, { busy: false });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      remove: async (id: string): Promise<ShelfLifeOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.deleteRule(id)));
        patchState(store, { busy: false });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
    };
  }),
);

// --- FEFO / FIFO allocation ---

export interface FefoAllocationState {
  result: ShelfLifeAllocation | null;
  pickList: ShelfLifePickList | null;
  loading: boolean;
  pickListLoading: boolean;
  failed: boolean;
  lastStatus: number | null;
  errors: Record<string, string[]>;
}

export const FefoAllocationStore = signalStore(
  withState<FefoAllocationState>({
    result: null,
    pickList: null,
    loading: false,
    pickListLoading: false,
    failed: false,
    lastStatus: null,
    errors: {},
  }),
  withMethods((store, api = inject(ShelfLifeApiService)) => ({
    /** Runs the allocation: `simulate` only reports the plan, `execute` holds the stock and creates the pick list. */
    allocate: async (request: ShelfLifeAllocationRequest): Promise<ShelfLifeOutcome> => {
      patchState(store, { loading: true, failed: false, errors: {}, lastStatus: null });
      const held: { value: ShelfLifeAllocation | null } = { value: null };
      const outcome = await attempt(async () => {
        held.value = await firstValueFrom(api.allocate(request));
      });
      patchState(store, {
        loading: false,
        failed: !outcome.ok,
        lastStatus: outcome.status,
        errors: outcome.errors,
        ...(held.value ? { result: held.value } : {}),
      });
      return outcome;
    },
    loadPickList: async (id: string): Promise<boolean> => {
      patchState(store, { pickListLoading: true });
      try {
        patchState(store, {
          pickList: await firstValueFrom(api.getPickList(id)),
          pickListLoading: false,
        });
        return true;
      } catch {
        patchState(store, { pickList: null, pickListLoading: false });
        return false;
      }
    },
    clearResult: (): void => {
      patchState(store, { result: null, failed: false, errors: {} });
    },
  })),
);

// --- Pick confirmation with the override flow ---

export interface PickConfirmState {
  submitting: boolean;
  /** The refusal the override form answers; null while the pick has not been refused. */
  refusal: Extract<
    ShelfLifeConfirmOutcome,
    { kind: 'hard_block' | 'confirmation_required' | 'not_authorized' }
  > | null;
  errors: Record<string, string[]>;
  failedStatus: number | null;
}

export const PickConfirmStore = signalStore(
  withState<PickConfirmState>({ submitting: false, refusal: null, errors: {}, failedStatus: null }),
  withMethods((store, api = inject(ShelfLifeApiService)) => ({
    /**
     * Confirms the pick. The first call has no override: a refusal keeps the modal open on the matching variant, and the
     * second call carries the `override` object. A 403 keeps the previous refusal visible next to the message.
     */
    confirm: async (
      pickListId: string,
      lineId: string,
      payload: ShelfLifeConfirmPayload,
    ): Promise<ShelfLifeConfirmOutcome> => {
      patchState(store, { submitting: true, errors: {}, failedStatus: null });
      try {
        const outcome = await firstValueFrom(api.confirmPick(pickListId, lineId, payload));
        switch (outcome.kind) {
          case 'confirmed':
            patchState(store, { submitting: false, refusal: null });
            break;
          case 'hard_block':
          case 'confirmation_required':
            patchState(store, { submitting: false, refusal: outcome });
            break;
          case 'not_authorized':
            patchState(store, {
              submitting: false,
              refusal: store.refusal() ?? outcome,
            });
            break;
          case 'invalid':
            patchState(store, { submitting: false, errors: outcome.errors });
            break;
          default:
            patchState(store, { submitting: false });
        }
        return outcome;
      } catch (error) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        patchState(store, { submitting: false, failedStatus: status });
        return { kind: 'failed', status };
      }
    },
    reset: (): void => {
      patchState(store, { submitting: false, refusal: null, errors: {}, failedStatus: null });
    },
  })),
);

/** The problem a refusal carries, or null. */
export function problemOfRefusal(refusal: PickConfirmState['refusal']): ShelfLifeProblem | null {
  return refusal?.problem ?? null;
}

// --- Override audit log ---

export interface Authorizer {
  id: string;
  name: string;
}

export interface OverrideLogState {
  filters: ShelfLifeOverrideLogFilters;
  rows: ShelfLifeOverrideLog[];
  meta: ShelfLifePageMeta | null;
  /** Managers seen in the log, the options of the "authorized by" filter. */
  authorizers: Authorizer[];
  loading: boolean;
  failed: boolean;
}

export const OverrideLogStore = signalStore(
  withState<OverrideLogState>({
    filters: { page: 1, per_page: SHELF_LIFE_PAGE_SIZE },
    rows: [],
    meta: null,
    authorizers: [],
    loading: false,
    failed: false,
  }),
  withMethods((store, api = inject(ShelfLifeApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, failed: false });
      try {
        const result = await firstValueFrom(api.listOverrideLogs(store.filters()));
        const known = new Map(store.authorizers().map((a) => [a.id, a.name]));
        for (const row of result.data) {
          if (row.authorized_by_user_id && !known.has(row.authorized_by_user_id)) {
            known.set(row.authorized_by_user_id, row.authorized_by_name ?? row.authorized_by_user_id);
          }
        }
        patchState(store, {
          rows: result.data,
          meta: result.meta ?? null,
          authorizers: [...known].map(([id, name]) => ({ id, name })),
          loading: false,
        });
      } catch {
        patchState(store, { loading: false, failed: true });
      }
    };

    return {
      load,
      setFilter: async <K extends keyof ShelfLifeOverrideLogFilters>(
        key: K,
        value: ShelfLifeOverrideLogFilters[K],
      ): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), [key]: value, page: 1 } });
        await load();
      },
      setRange: async (from: string | null, to: string | null): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), from, to, page: 1 } });
        await load();
      },
      clearFilters: async (): Promise<void> => {
        patchState(store, { filters: { page: 1, per_page: SHELF_LIFE_PAGE_SIZE } });
        await load();
      },
      setPage: async (page: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
    };
  }),
);

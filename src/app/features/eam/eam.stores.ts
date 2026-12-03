import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { EamApiService } from './eam-api.service';
import {
  EamAsset,
  EamAssetKpis,
  EamAssetNode,
  EamAssetPayload,
  EamAssignPayload,
  EamCalendarItem,
  EamCompletePayload,
  EamConsumePartsPayload,
  EamCounterPayload,
  EamCriticalSpare,
  EamDashboard,
  EamEvaluateResult,
  EamInspectionPayload,
  EamInspectionSchedule,
  EamJurisdiction,
  EamLotoSignPayload,
  EamPageMeta,
  EamPlan,
  EamPlanFilters,
  EamPlanPayload,
  EamRegisterEntry,
  EamSchedulePayload,
  EamSpareFilters,
  EamSparePayload,
  EamWorkOrder,
  EamWorkOrderFilters,
  EamWorkOrderPayload,
} from './eam.models';
import {
  addDays,
  attempt,
  EamProblem,
  EamResult,
  filenameFromDisposition,
  flattenTree,
  groupByStatus,
  isoDate,
  pathTo,
  problemOf,
  upsert,
} from './eam.util';

// --- Dashboard ---

export interface EamDashboardState {
  dashboard: EamDashboard | null;
  loading: boolean;
  error: EamProblem | null;
}

/** KPI cockpit: fleet availability, MTBF / MTTR, open breakdowns, overdue plans, critical spares, due inspections and cost alerts. */
export const EamDashboardStore = signalStore(
  withState<EamDashboardState>({ dashboard: null, loading: false, error: null }),
  withComputed((store) => ({
    hasAlerts: computed(() => (store.dashboard()?.cost_ratio_alerts ?? []).length > 0),
    hasBreakdowns: computed(() => (store.dashboard()?.recent_breakdowns ?? []).length > 0),
  })),
  withMethods((store, api = inject(EamApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const dashboard = (await firstValueFrom(api.getDashboard())).data;
        patchState(store, {
          dashboard: Array.isArray(dashboard) ? null : dashboard,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

// --- Assets (hierarchy and master-detail) ---

export interface EamAssetsState {
  tree: EamAssetNode[];
  selectedId: string | null;
  selected: EamAsset | null;
  kpis: EamAssetKpis | null;
  loading: boolean;
  detailLoading: boolean;
  error: EamProblem | null;
}

/** The functional hierarchy plus the detail (counters, KPIs, recent work orders) of the selected asset. */
export const EamAssetsStore = signalStore(
  withState<EamAssetsState>({
    tree: [],
    selectedId: null,
    selected: null,
    kpis: null,
    loading: false,
    detailLoading: false,
    error: null,
  }),
  withComputed((store) => ({
    flat: computed(() => flattenTree(store.tree())),
    isEmpty: computed(() => store.tree().length === 0),
    path: computed(() => {
      const id = store.selectedId();
      return id === null ? [] : pathTo(store.tree(), id);
    }),
  })),
  withMethods((store, api = inject(EamApiService)) => {
    const loadDetail = async (id: string): Promise<void> => {
      patchState(store, { selectedId: id, detailLoading: true, error: null });
      try {
        const [asset, kpis] = await Promise.all([
          firstValueFrom(api.getAsset(id)),
          firstValueFrom(api.getAssetKpis(id)),
        ]);
        patchState(store, { selected: asset.data, kpis: kpis.data, detailLoading: false });
      } catch (error) {
        patchState(store, { detailLoading: false, error: problemOf(error) });
      }
    };

    const loadTree = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const tree = (await firstValueFrom(api.getAssetTree())).data;
        patchState(store, { tree: Array.isArray(tree) ? tree : [], loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      loadTree,
      select: loadDetail,
      reloadSelected: async (): Promise<void> => {
        const id = store.selectedId();
        if (id !== null) {
          await loadDetail(id);
        }
      },
      save: (payload: EamAssetPayload, id: string | null): Promise<EamResult<EamAsset>> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveAsset(payload, id))).data;
          await loadTree();
          await loadDetail(saved.id);
          return saved;
        }),
      remove: (id: string): Promise<EamResult> =>
        attempt(async () => {
          await firstValueFrom(api.deleteAsset(id));
          patchState(store, { selectedId: null, selected: null, kpis: null });
          await loadTree();
          return null;
        }),
      recordCounters: (id: string, payload: EamCounterPayload): Promise<EamResult<EamAsset>> =>
        attempt(async () => {
          const asset = (await firstValueFrom(api.recordCounters(id, payload))).data;
          await loadTree();
          await loadDetail(asset.id);
          return asset;
        }),
    };
  }),
);

// --- Preventive plans ---

export interface EamPlansState {
  items: EamPlan[];
  meta: EamPageMeta | null;
  filters: EamPlanFilters;
  loading: boolean;
  error: EamProblem | null;
}

/** Plan list plus the "evaluate now" action that generates the due preventive work orders. */
export const EamPlansStore = signalStore(
  withState<EamPlansState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withComputed((store) => ({
    overdueCount: computed(() => store.items().filter((plan) => plan.is_overdue).length),
  })),
  withMethods((store, api = inject(EamApiService)) => ({
    load: async (filters: EamPlanFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listPlans({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (payload: EamPlanPayload, id: string | null): Promise<EamResult<EamPlan>> =>
      attempt(async () => {
        const plan = (await firstValueFrom(api.savePlan(payload, id))).data;
        patchState(store, { items: upsert(store.items(), plan) });
        return plan;
      }),
    remove: (id: string): Promise<EamResult> =>
      attempt(async () => {
        await firstValueFrom(api.deletePlan(id));
        patchState(store, { items: store.items().filter((plan) => plan.id !== id) });
        return null;
      }),
    evaluate: (): Promise<EamResult<EamEvaluateResult>> =>
      attempt(async () => (await firstValueFrom(api.evaluatePlans())).data),
  })),
);

// --- Work orders list / board ---

export type EamWorkOrderView = 'table' | 'board';

export interface EamWorkOrdersState {
  items: EamWorkOrder[];
  meta: EamPageMeta | null;
  filters: EamWorkOrderFilters;
  view: EamWorkOrderView;
  loading: boolean;
  error: EamProblem | null;
}

/** Work order table / Kanban board with the filters and the manual creation. */
export const EamWorkOrdersStore = signalStore(
  withState<EamWorkOrdersState>({
    items: [],
    meta: null,
    filters: {},
    view: 'table',
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    byStatus: computed(() => groupByStatus(store.items())),
    stoppedCount: computed(
      () =>
        store
          .items()
          .filter(
            (order) => order.machine_stopped_at !== null && order.machine_restarted_at === null,
          ).length,
    ),
  })),
  withMethods((store, api = inject(EamApiService)) => ({
    setView: (view: EamWorkOrderView): void => patchState(store, { view }),
    load: async (filters: EamWorkOrderFilters = store.filters()): Promise<void> => {
      // The board shows every status of a page: it asks for a larger page than the table.
      const perPage = store.view() === 'board' ? 100 : 25;
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listWorkOrders({ per_page: perPage, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    create: (payload: EamWorkOrderPayload): Promise<EamResult<EamWorkOrder>> =>
      attempt(async () => {
        const order = (await firstValueFrom(api.saveWorkOrder(payload, null))).data;
        patchState(store, { items: upsert(store.items(), order) });
        return order;
      }),
    /** Replaces a work order changed elsewhere (the detail drawer) in the list. */
    replace: (order: EamWorkOrder): void =>
      patchState(store, { items: upsert(store.items(), order) }),
  })),
);

// --- Work order detail ---

export interface EamWorkOrderDetailState {
  order: EamWorkOrder | null;
  loading: boolean;
  busy: boolean;
  error: EamProblem | null;
}

/** One work order with every action of its state machine; each action returns the outcome and keeps the updated order. */
export const EamWorkOrderDetailStore = signalStore(
  withState<EamWorkOrderDetailState>({ order: null, loading: false, busy: false, error: null }),
  withMethods((store, api = inject(EamApiService)) => {
    const apply = async (work: () => Promise<EamWorkOrder>): Promise<EamResult<EamWorkOrder>> => {
      patchState(store, { busy: true });
      const outcome = await attempt(async () => {
        const order = await work();
        patchState(store, { order });
        return order;
      });
      patchState(store, { busy: false, error: outcome.problem });
      return outcome;
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, {
            order: (await firstValueFrom(api.getWorkOrder(id))).data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      clear: (): void => patchState(store, { order: null, error: null }),
      update: (id: string, payload: EamWorkOrderPayload) =>
        apply(async () => (await firstValueFrom(api.saveWorkOrder(payload, id))).data),
      assign: (id: string, payload: EamAssignPayload) =>
        apply(async () => (await firstValueFrom(api.assignWorkOrder(id, payload))).data),
      signLoto: (id: string, payload: EamLotoSignPayload) =>
        apply(async () => (await firstValueFrom(api.signLoto(id, payload))).data),
      start: (id: string) => apply(async () => (await firstValueFrom(api.startWorkOrder(id))).data),
      pendingParts: (id: string) =>
        apply(async () => (await firstValueFrom(api.markPendingParts(id))).data),
      consumeParts: (id: string, payload: EamConsumePartsPayload) =>
        apply(async () => (await firstValueFrom(api.consumeParts(id, payload))).data),
      complete: (id: string, payload: EamCompletePayload) =>
        apply(async () => (await firstValueFrom(api.completeWorkOrder(id, payload))).data),
      verifyClose: (id: string) =>
        apply(async () => (await firstValueFrom(api.verifyClose(id))).data),
      cancel: (id: string, reason?: string) =>
        apply(async () => (await firstValueFrom(api.cancelWorkOrder(id, reason))).data),
    };
  }),
);

// --- Maintenance vs production calendar ---

export interface EamCalendarState {
  from: string;
  dayCount: number;
  workCenterId: string | null;
  items: EamCalendarItem[];
  loading: boolean;
  error: EamProblem | null;
}

/** Monday of the week of a date as `YYYY-MM-DD`. */
export function weekStart(date: Date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const shift = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - shift);
  return isoDate(copy);
}

/** The window of the timeline grid and the items of the API inside it. */
export const EamCalendarStore = signalStore(
  withState<EamCalendarState>({
    from: weekStart(),
    dayCount: 14,
    workCenterId: null,
    items: [],
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    to: computed(() => addDays(store.from(), store.dayCount() - 1)),
  })),
  withMethods((store, api = inject(EamApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const to = addDays(store.from(), store.dayCount() - 1);
        const calendar = (
          await firstValueFrom(api.getCalendar(store.from(), to, store.workCenterId() ?? undefined))
        ).data;
        patchState(store, { items: calendar?.items ?? [], loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      load,
      shift: async (days: number): Promise<void> => {
        patchState(store, { from: addDays(store.from(), days) });
        await load();
      },
      goToday: async (): Promise<void> => {
        patchState(store, { from: weekStart() });
        await load();
      },
      setWorkCenter: async (workCenterId: string | null): Promise<void> => {
        patchState(store, { workCenterId });
        await load();
      },
      setDayCount: async (dayCount: number): Promise<void> => {
        patchState(store, { dayCount });
        await load();
      },
    };
  }),
);

// --- Critical MRO spares ---

export interface EamSparesState {
  items: EamCriticalSpare[];
  meta: EamPageMeta | null;
  filters: EamSpareFilters;
  loading: boolean;
  error: EamProblem | null;
}

/** Critical spare parts with the stock health against the minimum threshold. */
export const EamSparesStore = signalStore(
  withState<EamSparesState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withComputed((store) => ({
    outCount: computed(() => store.items().filter((spare) => spare.health === 'out').length),
    lowCount: computed(() => store.items().filter((spare) => spare.health === 'low').length),
  })),
  withMethods((store, api = inject(EamApiService)) => ({
    load: async (filters: EamSpareFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listSpares({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (payload: EamSparePayload, id: string | null): Promise<EamResult<EamCriticalSpare>> =>
      attempt(async () => {
        const spare = (await firstValueFrom(api.saveSpare(payload, id))).data;
        patchState(store, { items: upsert(store.items(), spare) });
        return spare;
      }),
    remove: (id: string): Promise<EamResult> =>
      attempt(async () => {
        await firstValueFrom(api.deleteSpare(id));
        patchState(store, { items: store.items().filter((spare) => spare.id !== id) });
        return null;
      }),
  })),
);

// --- Regulatory safety register ---

export interface EamSafetyState {
  jurisdiction: EamJurisdiction;
  entries: EamRegisterEntry[];
  meta: EamPageMeta | null;
  due: EamInspectionSchedule[];
  schedules: EamInspectionSchedule[];
  loading: boolean;
  error: EamProblem | null;
}

/** Jurisdiction switcher, the signed register, the upcoming inspections and the schedule of every asset. */
export const EamSafetyStore = signalStore(
  withState<EamSafetyState>({
    jurisdiction: 'CH_SUVA',
    entries: [],
    meta: null,
    due: [],
    schedules: [],
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    overdueCount: computed(() => store.due().filter((entry) => entry.status === 'overdue').length),
  })),
  withMethods((store, api = inject(EamApiService)) => {
    const loadAll = async (page = 1): Promise<void> => {
      const jurisdiction = store.jurisdiction();
      patchState(store, { loading: true, error: null });
      try {
        const [register, due, schedules] = await Promise.all([
          firstValueFrom(api.listRegister({ jurisdiction, page, per_page: 15 })),
          firstValueFrom(api.listDueInspections(jurisdiction, 60)),
          firstValueFrom(api.listSchedules({ jurisdiction })),
        ]);
        patchState(store, {
          entries: register.data,
          meta: register.meta ?? null,
          due: due.data,
          schedules: schedules.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    };

    return {
      loadAll,
      setJurisdiction: async (jurisdiction: EamJurisdiction): Promise<void> => {
        patchState(store, { jurisdiction });
        await loadAll();
      },
      recordInspection: (payload: EamInspectionPayload): Promise<EamResult<EamRegisterEntry>> =>
        attempt(async () => {
          const entry = (await firstValueFrom(api.recordInspection(payload))).data;
          await loadAll();
          return entry;
        }),
      saveSchedule: (
        payload: EamSchedulePayload,
        id: string | null,
      ): Promise<EamResult<EamInspectionSchedule>> =>
        attempt(async () => {
          const schedule = (await firstValueFrom(api.saveSchedule(payload, id))).data;
          await loadAll();
          return schedule;
        }),
      deleteSchedule: (id: string): Promise<EamResult> =>
        attempt(async () => {
          await firstValueFrom(api.deleteSchedule(id));
          await loadAll();
          return null;
        }),
      /** The PDF of the register of the active jurisdiction with the file name of the API. */
      exportPdf: (): Promise<EamResult<{ blob: Blob; filename: string }>> =>
        attempt(async () => {
          const response = await firstValueFrom(api.exportRegisterPdf(store.jurisdiction()));
          const blob = response.body;
          if (blob === null) {
            throw new Error('empty export');
          }
          return {
            blob,
            filename: filenameFromDisposition(
              response.headers.get('Content-Disposition'),
              `safety-register-${store.jurisdiction()}.pdf`,
            ),
          };
        }),
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CmmsApiService,
  CmmsAsset,
  CmmsAssetPayload,
  CmmsAssetSummary,
  CmmsAssetTreeNode,
  CmmsAssignPayload,
  CmmsBreakdownPayload,
  CmmsCalendarEntry,
  CmmsCosts,
  CmmsDashboard,
  CmmsEvaluateResult,
  CmmsMeterReading,
  CmmsMeterReadingPayload,
  CmmsPageMeta,
  CmmsParetoMode,
  CmmsParetoRow,
  CmmsPlan,
  CmmsPlanFilters,
  CmmsPlanPayload,
  CmmsReliabilityRow,
  CmmsReorderFilters,
  CmmsReorderRequest,
  CmmsReportFilters,
  CmmsSparePart,
  CmmsSparePartFilters,
  CmmsSparePartPayload,
  CmmsTaskResultPayload,
  CmmsTelemetryPayload,
  CmmsTimeLogPayload,
  CmmsTransitionPayload,
  CmmsWorkOrder,
  CmmsWorkOrderFilters,
  CmmsWorkOrderPartPayload,
  CmmsWorkOrderPayload,
} from '@core';
import { attempt, CmmsOutcome, CmmsProblem, nextStates, problemOf, upsert } from './cmms.util';

// --- Assets (hierarchy and master-detail) ---

export interface CmmsAssetsState {
  tree: CmmsAssetTreeNode[];
  selectedId: string | null;
  selected: CmmsAsset | null;
  summary: CmmsAssetSummary | null;
  readings: CmmsMeterReading[];
  spareParts: CmmsSparePart[];
  plans: CmmsPlan[];
  workOrders: CmmsWorkOrder[];
  children: CmmsAsset[];
  loading: boolean;
  detailLoading: boolean;
  error: CmmsProblem | null;
}

/** Asset hierarchy plus the detail of the selected asset: KPIs, sub-assets, plans, work orders, BOM and meter readings. */
export const CmmsAssetsStore = signalStore(
  withState<CmmsAssetsState>({
    tree: [],
    selectedId: null,
    selected: null,
    summary: null,
    readings: [],
    spareParts: [],
    plans: [],
    workOrders: [],
    children: [],
    loading: false,
    detailLoading: false,
    error: null,
  }),
  withComputed((store) => ({
    breadcrumb: computed(() => store.summary()?.breadcrumb ?? []),
    isEmpty: computed(() => store.tree().length === 0),
  })),
  withMethods((store, api = inject(CmmsApiService)) => {
    const loadDetail = async (id: string): Promise<void> => {
      patchState(store, { selectedId: id, detailLoading: true, error: null });
      try {
        const [asset, summary, readings, spareParts, plans, workOrders, children] =
          await Promise.all([
            firstValueFrom(api.getAsset(id)),
            firstValueFrom(api.getAssetSummary(id)),
            firstValueFrom(api.listMeterReadings(id)),
            firstValueFrom(api.listAssetSpareParts(id)),
            firstValueFrom(api.listPlans({ asset_id: id, per_page: 50 })),
            firstValueFrom(api.listWorkOrders({ asset_id: id, per_page: 50 })),
            firstValueFrom(api.listAssets({ parent_id: id, per_page: 100 })),
          ]);
        patchState(store, {
          selected: asset.data,
          summary: summary.data,
          readings: readings.data,
          spareParts: spareParts.data,
          plans: plans.data,
          workOrders: workOrders.data,
          children: children.data,
          detailLoading: false,
        });
      } catch (error) {
        patchState(store, { detailLoading: false, error: problemOf(error) });
      }
    };

    const loadTree = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          tree: (await firstValueFrom(api.getAssetTree())).data,
          loading: false,
        });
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
      save: (payload: CmmsAssetPayload, id: string | null): Promise<CmmsOutcome<CmmsAsset>> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveAsset(payload, id))).data;
          await loadTree();
          await loadDetail(saved.id);
          return saved;
        }),
      remove: (id: string): Promise<CmmsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteAsset(id));
          patchState(store, { selectedId: null, selected: null, summary: null });
          await loadTree();
          return null;
        }),
      move: (id: string, parentId: string | null): Promise<CmmsOutcome<CmmsAsset>> =>
        attempt(async () => {
          const moved = (await firstValueFrom(api.moveAsset(id, parentId))).data;
          await loadTree();
          await loadDetail(moved.id);
          return moved;
        }),
      addReading: (
        id: string,
        payload: CmmsMeterReadingPayload,
      ): Promise<CmmsOutcome<CmmsMeterReading>> =>
        attempt(async () => {
          const reading = (await firstValueFrom(api.addMeterReading(id, payload))).data;
          await loadDetail(id);
          return reading;
        }),
      ingest: (payload: CmmsTelemetryPayload): Promise<CmmsOutcome<CmmsMeterReading>> =>
        attempt(async () => (await firstValueFrom(api.ingestReading(payload))).data),
    };
  }),
);

// --- Maintenance plans ---

export interface CmmsPlansState {
  items: CmmsPlan[];
  meta: CmmsPageMeta | null;
  filters: CmmsPlanFilters;
  calendar: CmmsCalendarEntry[];
  loading: boolean;
  error: CmmsProblem | null;
}

/** Plans list, calendar of the due dates and the actions that create work orders. */
export const CmmsPlansStore = signalStore(
  withState<CmmsPlansState>({
    items: [],
    meta: null,
    filters: {},
    calendar: [],
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    overdueCount: computed(
      () => store.calendar().filter((entry) => entry.state === 'overdue').length,
    ),
    dueCount: computed(() => store.calendar().filter((entry) => entry.state === 'due').length),
  })),
  withMethods((store, api = inject(CmmsApiService)) => ({
    load: async (filters: CmmsPlanFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listPlans({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    loadCalendar: async (range: { from?: string; to?: string } = {}): Promise<void> => {
      try {
        patchState(store, { calendar: (await firstValueFrom(api.getPlanCalendar(range))).data });
      } catch (error) {
        patchState(store, { error: problemOf(error) });
      }
    },
    save: (payload: CmmsPlanPayload, id: string | null): Promise<CmmsOutcome<CmmsPlan>> =>
      attempt(async () => {
        const plan = (await firstValueFrom(api.savePlan(payload, id))).data;
        patchState(store, { items: upsert(store.items(), plan) });
        return plan;
      }),
    remove: (id: string): Promise<CmmsOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deletePlan(id));
        patchState(store, { items: store.items().filter((plan) => plan.id !== id) });
        return null;
      }),
    generate: (id: string): Promise<CmmsOutcome<CmmsWorkOrder>> =>
      attempt(async () => (await firstValueFrom(api.generateFromPlan(id))).data),
    evaluate: (): Promise<CmmsOutcome<CmmsEvaluateResult>> =>
      attempt(async () => (await firstValueFrom(api.evaluatePlans())).data),
  })),
);

// --- Work orders list ---

export interface CmmsWorkOrdersState {
  items: CmmsWorkOrder[];
  meta: CmmsPageMeta | null;
  filters: CmmsWorkOrderFilters;
  loading: boolean;
  error: CmmsProblem | null;
}

/** Work order list/board with the filters and the quick breakdown report. */
export const CmmsWorkOrdersStore = signalStore(
  withState<CmmsWorkOrdersState>({
    items: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    byStatus: computed(() => {
      const groups: Partial<Record<CmmsWorkOrder['status'], CmmsWorkOrder[]>> = {};
      for (const order of store.items()) {
        (groups[order.status] ??= []).push(order);
      }
      return groups;
    }),
    emergencyCount: computed(
      () => store.items().filter((order) => order.priority === 'emergency').length,
    ),
  })),
  withMethods((store, api = inject(CmmsApiService)) => ({
    load: async (filters: CmmsWorkOrderFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listWorkOrders({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    create: (payload: CmmsWorkOrderPayload): Promise<CmmsOutcome<CmmsWorkOrder>> =>
      attempt(async () => {
        const order = (await firstValueFrom(api.saveWorkOrder(payload, null))).data;
        patchState(store, { items: upsert(store.items(), order) });
        return order;
      }),
    reportBreakdown: (payload: CmmsBreakdownPayload): Promise<CmmsOutcome<CmmsWorkOrder>> =>
      attempt(async () => {
        const order = (await firstValueFrom(api.reportBreakdown(payload))).data;
        patchState(store, { items: upsert(store.items(), order) });
        return order;
      }),
    remove: (id: string): Promise<CmmsOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteWorkOrder(id));
        patchState(store, { items: store.items().filter((order) => order.id !== id) });
        return null;
      }),
  })),
);

// --- Work order detail ---

export interface CmmsWorkOrderDetailState {
  order: CmmsWorkOrder | null;
  loading: boolean;
  error: CmmsProblem | null;
}

/** One work order: lifecycle transitions, assignment, checklist results, timer, time logs and the parts consumption. */
export const CmmsWorkOrderDetailStore = signalStore(
  withState<CmmsWorkOrderDetailState>({ order: null, loading: false, error: null }),
  withComputed((store) => ({
    transitions: computed(() => {
      const order = store.order();
      return order === null ? [] : nextStates(order.status, order.allowed_transitions);
    }),
    checklistDone: computed(() => {
      const tasks = store.order()?.tasks ?? [];
      return tasks.filter((task) => task.completed_at !== null).length;
    }),
    checklistTotal: computed(() => (store.order()?.tasks ?? []).length),
  })),
  withMethods((store, api = inject(CmmsApiService)) => {
    const apply = (work: () => Promise<CmmsWorkOrder>): Promise<CmmsOutcome<CmmsWorkOrder>> =>
      attempt(async () => {
        const order = await work();
        patchState(store, { order });
        return order;
      });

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
      update: (id: string, payload: CmmsWorkOrderPayload) =>
        apply(async () => (await firstValueFrom(api.saveWorkOrder(payload, id))).data),
      transition: (id: string, payload: CmmsTransitionPayload) =>
        apply(async () => (await firstValueFrom(api.transitionWorkOrder(id, payload))).data),
      assign: (id: string, payload: CmmsAssignPayload) =>
        apply(async () => (await firstValueFrom(api.assignWorkOrder(id, payload))).data),
      saveTaskResult: (id: string, taskId: string, payload: CmmsTaskResultPayload) =>
        apply(async () => (await firstValueFrom(api.saveTaskResult(id, taskId, payload))).data),
      startTimer: (id: string) =>
        apply(async () => (await firstValueFrom(api.startTimer(id))).data),
      stopTimer: (id: string) => apply(async () => (await firstValueFrom(api.stopTimer(id))).data),
      addTimeLog: (id: string, payload: CmmsTimeLogPayload) =>
        apply(async () => (await firstValueFrom(api.addTimeLog(id, payload))).data),
      addPart: (id: string, payload: CmmsWorkOrderPartPayload) =>
        apply(async () => (await firstValueFrom(api.addWorkOrderPart(id, payload))).data),
      consumePart: (id: string, partId: string, quantity?: number) =>
        apply(
          async () => (await firstValueFrom(api.consumeWorkOrderPart(id, partId, quantity))).data,
        ),
    };
  }),
);

// --- Spare parts and reorder requests ---

export interface CmmsSparePartsState {
  items: CmmsSparePart[];
  meta: CmmsPageMeta | null;
  filters: CmmsSparePartFilters;
  reorders: CmmsReorderRequest[];
  reorderMeta: CmmsPageMeta | null;
  reorderFilters: CmmsReorderFilters;
  loading: boolean;
  error: CmmsProblem | null;
}

/** Critical spare parts with the stock health and the reorder requests with one click approval / conversion. */
export const CmmsSparePartsStore = signalStore(
  withState<CmmsSparePartsState>({
    items: [],
    meta: null,
    filters: {},
    reorders: [],
    reorderMeta: null,
    reorderFilters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    criticalCount: computed(
      () => store.items().filter((part) => part.health === 'critical').length,
    ),
    lowCount: computed(() => store.items().filter((part) => part.health === 'low').length),
    pendingCount: computed(
      () => store.reorders().filter((request) => request.status === 'pending').length,
    ),
  })),
  withMethods((store, api = inject(CmmsApiService)) => ({
    load: async (filters: CmmsSparePartFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listSpareParts({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    loadReorders: async (filters: CmmsReorderFilters = store.reorderFilters()): Promise<void> => {
      patchState(store, { reorderFilters: filters, error: null });
      try {
        const page = await firstValueFrom(api.listReorderRequests({ per_page: 25, ...filters }));
        patchState(store, { reorders: page.data, reorderMeta: page.meta ?? null });
      } catch (error) {
        patchState(store, { error: problemOf(error) });
      }
    },
    save: (payload: CmmsSparePartPayload, id: string | null): Promise<CmmsOutcome<CmmsSparePart>> =>
      attempt(async () => {
        const part = (await firstValueFrom(api.saveSparePart(payload, id))).data;
        patchState(store, { items: upsert(store.items(), part) });
        return part;
      }),
    remove: (id: string): Promise<CmmsOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteSparePart(id));
        patchState(store, { items: store.items().filter((part) => part.id !== id) });
        return null;
      }),
    requestReorder: (
      sparePartId: string,
      quantity: number,
    ): Promise<CmmsOutcome<CmmsReorderRequest>> =>
      attempt(async () => {
        const request = (
          await firstValueFrom(api.createReorderRequest({ spare_part_id: sparePartId, quantity }))
        ).data;
        patchState(store, { reorders: upsert(store.reorders(), request) });
        return request;
      }),
    approve: (id: string, convert = true): Promise<CmmsOutcome<CmmsReorderRequest>> =>
      attempt(async () => {
        const request = (await firstValueFrom(api.approveReorder(id, convert))).data;
        patchState(store, { reorders: upsert(store.reorders(), request) });
        return request;
      }),
    reject: (id: string, reason: string): Promise<CmmsOutcome<CmmsReorderRequest>> =>
      attempt(async () => {
        const request = (await firstValueFrom(api.rejectReorder(id, reason))).data;
        patchState(store, { reorders: upsert(store.reorders(), request) });
        return request;
      }),
    evaluate: (): Promise<CmmsOutcome<number>> =>
      attempt(async () => {
        const result = (await firstValueFrom(api.evaluateReorders())).data;
        await Promise.all([
          firstValueFrom(api.listReorderRequests({ per_page: 25 })).then((page) =>
            patchState(store, { reorders: page.data, reorderMeta: page.meta ?? null }),
          ),
        ]);
        return result.count;
      }),
  })),
);

// --- Reliability dashboard ---

export interface CmmsReliabilityState {
  dashboard: CmmsDashboard | null;
  rows: CmmsReliabilityRow[];
  pareto: CmmsParetoRow[];
  paretoMode: CmmsParetoMode;
  costs: CmmsCosts | null;
  filters: CmmsReportFilters;
  loading: boolean;
  error: CmmsProblem | null;
}

/** MTBF / MTTR / availability cards, reliability by asset (rolled up the hierarchy), failure Pareto and maintenance costs. */
export const CmmsReliabilityStore = signalStore(
  withState<CmmsReliabilityState>({
    dashboard: null,
    rows: [],
    pareto: [],
    paretoMode: 'asset',
    costs: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    worstAssets: computed(() =>
      [...store.rows()]
        .filter((row) => row.failures_count > 0)
        .sort((a, b) => b.downtime_minutes - a.downtime_minutes)
        .slice(0, 5),
    ),
  })),
  withMethods((store, api = inject(CmmsApiService)) => ({
    load: async (filters: CmmsReportFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const mode = store.paretoMode();
        const [dashboard, rows, pareto, costs] = await Promise.all([
          firstValueFrom(api.getDashboard(filters)),
          firstValueFrom(api.getReliability(filters)),
          firstValueFrom(api.getPareto(filters, mode)),
          firstValueFrom(api.getCosts(filters)),
        ]);
        patchState(store, {
          dashboard: dashboard.data,
          rows: rows.data,
          pareto: pareto.data,
          costs: costs.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    setParetoMode: async (mode: CmmsParetoMode): Promise<void> => {
      patchState(store, { paretoMode: mode });
      try {
        patchState(store, {
          pareto: (await firstValueFrom(api.getPareto(store.filters(), mode))).data,
        });
      } catch (error) {
        patchState(store, { error: problemOf(error) });
      }
    },
  })),
);

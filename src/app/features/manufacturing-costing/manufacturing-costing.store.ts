import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ManufacturingApiService,
  ManufacturingCostingApiService,
  MfcCostSheet,
  MfcEntry,
  MfcExportDataset,
  MfcExportFormat,
  MfcLedgerStatus,
  MfcNode,
  MfcOrderLedger,
  MfcPostEntryPayload,
  MfcRecalculatePayload,
  MfcReportFilters,
  MfcRule,
  MfcRulePayload,
  MfcRunPayload,
  MfcSettlementPlan,
  MfcValuationMethod,
  MfcVarianceReport,
  MfcVarianceRow,
  MfcVersion,
  MfcWipSchedule,
} from '@core';
import {
  apiProblem,
  buildTree,
  cleanFilters,
  rootItems,
  wipDepartments,
  wipRowsOf,
  wipTotalsOf,
} from './manufacturing-costing.util';

/** An item, work center or bill of materials the pages let the user pick. */
export interface MfcLookup {
  id: string;
  code: string;
  name: string;
  department?: string | null;
}

export interface ManufacturingCostingState {
  loading: boolean;
  /** Detail of the failed call (API text) or a translation key; null when the last call worked. */
  error: string | null;
  errorCode: string | null;
  /** Item path of a circular bill of materials, when the rollup was refused for it. */
  errorPath: string | null;
  versions: MfcVersion[];
  selectedVersionId: string | null;
  tree: MfcNode[];
  rootItemId: string | null;
  orders: MfcOrderLedger[];
  ordersTotal: number;
  ordersPage: number;
  orderStatus: MfcLedgerStatus | null;
  orderValuation: MfcValuationMethod | null;
  orderSearch: string;
  sheet: MfcCostSheet | null;
  entries: MfcEntry[];
  variances: MfcVarianceRow[];
  rules: MfcRule[];
  actualPlan: MfcSettlementPlan | null;
  standardPlan: MfcSettlementPlan | null;
  filters: MfcReportFilters;
  wipDepartment: string | null;
  report: MfcVarianceReport | null;
  wip: MfcWipSchedule | null;
  items: MfcLookup[];
  workCenters: MfcLookup[];
  boms: MfcLookup[];
}

export const GENERIC_ERROR_KEY = 'manufacturing.costing.error.generic';
const PAGE_SIZE = 25;

const INITIAL: ManufacturingCostingState = {
  loading: false,
  error: null,
  errorCode: null,
  errorPath: null,
  versions: [],
  selectedVersionId: null,
  tree: [],
  rootItemId: null,
  orders: [],
  ordersTotal: 0,
  ordersPage: 1,
  orderStatus: null,
  orderValuation: null,
  orderSearch: '',
  sheet: null,
  entries: [],
  variances: [],
  rules: [],
  actualPlan: null,
  standardPlan: null,
  filters: { standard: 'italian_oic13_tuir', fiscal_year: new Date().getFullYear() },
  wipDepartment: null,
  report: null,
  wip: null,
  items: [],
  workCenters: [],
  boms: [],
};

/** State and calls shared by the pages of the manufacturing costing module (Mod 067). */
export const ManufacturingCostingStore = signalStore(
  withState<ManufacturingCostingState>(INITIAL),
  withComputed((store) => ({
    selectedVersion: computed(
      () => store.versions().find((v) => v.id === store.selectedVersionId()) ?? null,
    ),
    roots: computed(() => rootItems(store.tree())),
    treeNodes: computed(() => buildTree(store.tree(), store.rootItemId())),
    visibleOrders: computed(() => {
      const method = store.orderValuation();

      return method === null
        ? store.orders()
        : store.orders().filter((order) => order.valuation_method === method);
    }),
    itemLabels: computed(() =>
      Object.fromEntries(store.items().map((item) => [item.id, `${item.code} · ${item.name}`])),
    ),
    wipRows: computed(() => wipRowsOf(store.wip()?.rows ?? [], store.wipDepartment())),
    wipDepartments: computed(() => wipDepartments(store.wip()?.rows ?? [])),
  })),
  withComputed((store) => ({
    wipTotals: computed(() => wipTotalsOf(store.wipRows())),
  })),
  withMethods((store) => {
    const api = inject(ManufacturingCostingApiService);
    const lookups = inject(ManufacturingApiService);

    /** Runs a call with the loading flag and the error of the page. */
    const guarded = async <T>(call: () => Promise<T>): Promise<T | null> => {
      patchState(store, { loading: true, error: null, errorCode: null, errorPath: null });

      try {
        return await call();
      } catch (error) {
        const problem = apiProblem(error);

        patchState(store, {
          error: problem.detail || GENERIC_ERROR_KEY,
          errorCode: problem.code,
          errorPath: problem.path,
        });

        return null;
      } finally {
        patchState(store, { loading: false });
      }
    };

    const upsertVersion = (version: MfcVersion): MfcVersion[] => {
      const rest = store.versions().filter((v) => v.id !== version.id);

      return [version, ...rest].sort(
        (a, b) => b.fiscal_year - a.fiscal_year || b.code.localeCompare(a.code),
      );
    };

    return {
      clearError(): void {
        patchState(store, { error: null, errorCode: null, errorPath: null });
      },
      setFilters(patch: MfcReportFilters): void {
        patchState(store, { filters: { ...store.filters(), ...patch } });
      },
      setWipDepartment(department: string | null): void {
        patchState(store, { wipDepartment: department });
      },
      setOrderFilters(patch: {
        status?: MfcLedgerStatus | null;
        valuation?: MfcValuationMethod | null;
        search?: string;
      }): void {
        patchState(store, {
          orderStatus: patch.status === undefined ? store.orderStatus() : patch.status,
          orderValuation: patch.valuation === undefined ? store.orderValuation() : patch.valuation,
          orderSearch: patch.search ?? store.orderSearch(),
        });
      },
      clearPreview(): void {
        patchState(store, { actualPlan: null, standardPlan: null });
      },

      /** Items, work centers and bills of materials for the selectors; a failure leaves the lists empty (the pages still work with ids). */
      async loadLookups(): Promise<void> {
        try {
          const [items, centers, boms] = await Promise.all([
            firstValueFrom(lookups.getMfgItems({ per_page: 200 })),
            firstValueFrom(lookups.getWorkCenters({ per_page: 200 })),
            firstValueFrom(lookups.getBoms({ per_page: 200 })),
          ]);

          patchState(store, {
            items: items.data.map((i) => ({ id: i.id, code: i.item_code, name: i.name })),
            workCenters: centers.data.map((c) => ({
              id: c.id,
              code: c.work_center_code,
              name: c.name,
              department: c.department_code ?? null,
            })),
            boms: boms.data.map((b) => ({ id: b.id, code: b.bom_number, name: b.name })),
          });
        } catch {
          patchState(store, { items: [], workCenters: [], boms: [] });
        }
      },

      // Standard cost rollup -------------------------------------------------------------------------------------------------------------
      async loadVersions(): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listVersions({ per_page: 100 })));

        if (res) {
          const current = store.selectedVersionId();
          const keep = res.data.some((v) => v.id === current);
          const preferred = res.data.find((v) => v.status === 'frozen_active') ?? res.data[0];

          patchState(store, {
            versions: res.data,
            selectedVersionId: keep ? current : (preferred?.id ?? null),
          });
        }
      },
      async selectVersion(id: string | null): Promise<void> {
        patchState(store, { selectedVersionId: id, rootItemId: null, tree: [] });
        await this.loadTree();
      },
      async loadTree(): Promise<void> {
        const id = store.selectedVersionId();

        if (id === null) {
          patchState(store, { tree: [] });

          return;
        }

        const res = await guarded(() => firstValueFrom(api.getTree(id)));

        patchState(store, { tree: res?.data ?? [] });
      },
      selectRoot(itemId: string | null): void {
        patchState(store, { rootItemId: itemId });
      },
      async runRollup(payload: MfcRunPayload): Promise<MfcVersion | null> {
        const res = await guarded(() => firstValueFrom(api.runRollup(payload)));

        if (res) {
          patchState(store, { versions: upsertVersion(res.data) });
          await this.selectVersion(res.data.id);
        }

        return res?.data ?? null;
      },
      async recalculate(id: string, payload: MfcRecalculatePayload): Promise<MfcVersion | null> {
        const res = await guarded(() => firstValueFrom(api.recalculateRollup(id, payload)));

        if (res) {
          patchState(store, { versions: upsertVersion(res.data) });
          await this.selectVersion(res.data.id);
        }

        return res?.data ?? null;
      },
      async freeze(id: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.freezeVersion(id)));

        if (res) {
          patchState(store, { versions: upsertVersion(res.data) });
        }

        return res !== null;
      },
      async archive(id: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.archiveVersion(id)));

        if (res) {
          patchState(store, { versions: upsertVersion(res.data) });
        }

        return res !== null;
      },
      async deleteVersion(id: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.deleteVersion(id)));

        if (res) {
          const versions = store.versions().filter((v) => v.id !== id);

          patchState(store, { versions });

          if (store.selectedVersionId() === id) {
            await this.selectVersion(versions[0]?.id ?? null);
          }
        }

        return res !== null;
      },

      // Orders -----------------------------------------------------------------------------------------------------------------------------
      async loadOrders(page = 1): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(
            api.listOrders({
              page,
              per_page: PAGE_SIZE,
              ...(store.orderStatus() === null ? {} : { status: store.orderStatus() ?? '' }),
              search: store.orderSearch(),
            }),
          ),
        );

        if (res) {
          patchState(store, {
            orders: res.data,
            ordersTotal: res.meta.total,
            ordersPage: res.meta.current_page,
          });
        }
      },
      async loadOrderDetail(orderId: string): Promise<void> {
        const res = await guarded(() =>
          Promise.all([
            firstValueFrom(api.getCostSheet(orderId)),
            firstValueFrom(api.listEntries(orderId)),
            firstValueFrom(api.listVariances(orderId)),
          ]),
        );

        if (res) {
          patchState(store, {
            sheet: res[0].data,
            entries: res[1].data,
            variances: res[2].data,
          });
        }
      },
      async postEntry(orderId: string, payload: MfcPostEntryPayload): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.postEntry(orderId, payload)));

        if (res) {
          await this.loadOrderDetail(orderId);
        }

        return res !== null;
      },
      async updateValuation(orderId: string, method: MfcValuationMethod): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.updateLedger(orderId, method)));

        if (res) {
          await this.loadOrderDetail(orderId);
        }

        return res !== null;
      },
      /** Previews the settlement under both valuation methods, to show them side by side. */
      async previewSettlement(orderId: string, postingDate: string | null): Promise<boolean> {
        const date =
          postingDate === null || postingDate === '' ? {} : { posting_date: postingDate };
        const res = await guarded(() =>
          Promise.all([
            firstValueFrom(
              api.previewSettlement(orderId, { valuation_method: 'actual_cost', ...date }),
            ),
            firstValueFrom(
              api.previewSettlement(orderId, { valuation_method: 'standard_cost', ...date }),
            ),
          ]),
        );

        patchState(store, {
          actualPlan: res?.[0].data ?? null,
          standardPlan: res?.[1].data ?? null,
        });

        return res !== null;
      },
      async settle(
        orderId: string,
        method: MfcValuationMethod,
        postingDate: string | null,
      ): Promise<MfcSettlementPlan | null> {
        const res = await guarded(() =>
          firstValueFrom(
            api.settle(orderId, {
              valuation_method: method,
              ...(postingDate === null || postingDate === '' ? {} : { posting_date: postingDate }),
            }),
          ),
        );

        if (res) {
          patchState(store, { actualPlan: null, standardPlan: null });
          await this.loadOrderDetail(orderId);
        }

        return res?.data ?? null;
      },

      // Co / by-product allocation rules -----------------------------------------------------------------------------------------------
      async loadRules(bomId?: string): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listRules(bomId)));

        if (res) {
          patchState(store, { rules: res.data });
        }
      },
      async saveRule(payload: MfcRulePayload, id?: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.saveRule(payload, id)));

        if (res) {
          const list = await firstValueFrom(api.listRules());

          patchState(store, { rules: list.data });
        }

        return res !== null;
      },
      async deleteRule(id: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.deleteRule(id)));

        if (res) {
          patchState(store, { rules: store.rules().filter((r) => r.id !== id) });
        }

        return res !== null;
      },

      // Reports ----------------------------------------------------------------------------------------------------------------------------
      async loadVarianceReport(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(api.getVarianceReport(cleanFilters(store.filters()))),
        );

        patchState(store, { report: res?.data ?? null });
      },
      async loadWip(): Promise<void> {
        const { standard, fiscal_year, to } = store.filters();
        const res = await guarded(() =>
          firstValueFrom(api.getWipValuation(cleanFilters({ standard, fiscal_year, to }))),
        );

        patchState(store, { wip: res?.data ?? null });
      },
      async exportReport(dataset: MfcExportDataset, format: MfcExportFormat): Promise<Blob | null> {
        return guarded(() =>
          firstValueFrom(api.exportReport(dataset, format, cleanFilters(store.filters()))),
        );
      },
    };
  }),
);

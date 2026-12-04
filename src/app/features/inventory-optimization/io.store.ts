import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  InventoryApiService,
  InventoryOptimizationApiService,
  IoAnalytics,
  IoClassification,
  IoMatrix,
  IoPageMeta,
  IoParameter,
  IoParameterDetail,
  IoParameterFilters,
  IoPolicies,
  IoPolicyPayload,
  IoQuadrant,
  IoServiceLevels,
  IoSimulation,
  IoTransfer,
  IoTransferFilters,
} from '@core';
import {
  approvableIds,
  failure,
  IoFeedback,
  normalizeLevels,
  pendingSavings,
  sameLevels,
  success,
} from './io.util';

const EMPTY_META: IoPageMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 };

/** Delay between the last move of a slider and the simulation request. */
export const SIMULATION_DELAY_MS = 350;

export interface IoWarehouseOption {
  id: string;
  label: string;
}

export interface IoState {
  warehouses: IoWarehouseOption[];
  warehouseId: string | null;
  policies: IoPolicies | null;
  matrix: IoMatrix | null;
  matrixLoading: boolean;
  quadrant: IoQuadrant | null;
  matrixItems: IoClassification[];
  matrixItemsMeta: IoPageMeta;
  matrixItemsLoading: boolean;
  parameters: IoParameter[];
  parametersMeta: IoPageMeta;
  parameterFilters: IoParameterFilters;
  parametersLoading: boolean;
  detail: IoParameterDetail | null;
  detailLoading: boolean;
  transfers: IoTransfer[];
  transfersMeta: IoPageMeta;
  transferFilters: IoTransferFilters;
  transfersLoading: boolean;
  selectedTransferIds: string[];
  analytics: IoAnalytics | null;
  analyticsLoading: boolean;
  simulationLevels: IoServiceLevels | null;
  simulation: IoSimulation | null;
  simulating: boolean;
  recalculating: boolean;
  busy: boolean;
  feedback: IoFeedback | null;
}

const INITIAL_STATE: IoState = {
  warehouses: [],
  warehouseId: null,
  policies: null,
  matrix: null,
  matrixLoading: false,
  quadrant: null,
  matrixItems: [],
  matrixItemsMeta: EMPTY_META,
  matrixItemsLoading: false,
  parameters: [],
  parametersMeta: EMPTY_META,
  parameterFilters: { page: 1, per_page: 25 },
  parametersLoading: false,
  detail: null,
  detailLoading: false,
  transfers: [],
  transfersMeta: EMPTY_META,
  transferFilters: { status: 'PENDING', page: 1, per_page: 25 },
  transfersLoading: false,
  selectedTransferIds: [],
  analytics: null,
  analyticsLoading: false,
  simulationLevels: null,
  simulation: null,
  simulating: false,
  recalculating: false,
  busy: false,
  feedback: null,
};

/** State of the multi-echelon inventory optimization workspace: matrix, parameters, branch balancing, analytics and the simulator. */
export const InventoryOptimizationStore = signalStore(
  { providedIn: 'root' },
  withState<IoState>(INITIAL_STATE),
  withComputed((store) => ({
    /** The policy of the selected warehouse, else the default of the tenant. */
    activePolicy: computed(() => {
      const policies = store.policies();
      if (policies === null) {
        return null;
      }
      const warehouseId = store.warehouseId();
      return (
        policies.warehouses.find((policy) => policy.warehouse_id === warehouseId) ??
        policies.default
      );
    }),
    pendingSavings: computed(() => pendingSavings(store.transfers())),
    approvable: computed(() =>
      approvableIds(store.transfers(), new Set(store.selectedTransferIds())),
    ),
    currency: computed(() => store.analytics()?.currency ?? store.simulation()?.currency ?? ''),
  })),
  withComputed((store) => ({
    /** Whether the sliders differ from the levels of the policy. */
    simulationChanged: computed(() => {
      const policy = store.activePolicy();
      const levels = store.simulationLevels();
      return policy !== null && levels !== null && !sameLevels(levels, policy.service_levels);
    }),
  })),
  withMethods(
    (
      store,
      api = inject(InventoryOptimizationApiService),
      inventory = inject(InventoryApiService),
    ) => {
      let simulationTimer: ReturnType<typeof setTimeout> | null = null;

      const warehouseFilter = (): string | null => store.warehouseId();

      const loadMatrix = async (): Promise<void> => {
        patchState(store, { matrixLoading: true });
        try {
          const response = await firstValueFrom(api.getMatrix(warehouseFilter()));
          patchState(store, { matrix: response.data, matrixLoading: false });
        } catch (error) {
          patchState(store, {
            matrixLoading: false,
            feedback: failure(error, 'MEIO.UI.error.load'),
          });
        }
      };

      const loadParameters = async (changes: Partial<IoParameterFilters> = {}): Promise<void> => {
        const filters: IoParameterFilters = {
          ...store.parameterFilters(),
          // A new filter starts again from the first page, unless the change is the page itself.
          ...('page' in changes ? {} : { page: 1 }),
          ...changes,
        };
        patchState(store, { parameterFilters: filters, parametersLoading: true });
        try {
          const page = await firstValueFrom(
            api.listParameters({ ...filters, warehouse_id: warehouseFilter() }),
          );
          patchState(store, {
            parameters: page.data,
            parametersMeta: page.meta,
            parametersLoading: false,
          });
        } catch (error) {
          patchState(store, {
            parametersLoading: false,
            feedback: failure(error, 'MEIO.UI.error.load'),
          });
        }
      };

      const loadTransfers = async (changes: Partial<IoTransferFilters> = {}): Promise<void> => {
        const filters: IoTransferFilters = {
          ...store.transferFilters(),
          ...('page' in changes ? {} : { page: 1 }),
          ...changes,
        };
        patchState(store, { transferFilters: filters, transfersLoading: true });
        try {
          const page = await firstValueFrom(
            api.listTransfers({ ...filters, warehouse_id: warehouseFilter() }),
          );
          patchState(store, {
            transfers: page.data,
            transfersMeta: page.meta,
            transfersLoading: false,
            selectedTransferIds: [],
          });
        } catch (error) {
          patchState(store, {
            transfersLoading: false,
            feedback: failure(error, 'MEIO.UI.error.load'),
          });
        }
      };

      const loadAnalytics = async (): Promise<void> => {
        patchState(store, { analyticsLoading: true });
        try {
          const response = await firstValueFrom(api.getAnalytics(warehouseFilter()));
          patchState(store, { analytics: response.data, analyticsLoading: false });
        } catch (error) {
          patchState(store, {
            analyticsLoading: false,
            feedback: failure(error, 'MEIO.UI.error.load'),
          });
        }
      };

      const resetSimulation = (): void => {
        if (simulationTimer !== null) {
          clearTimeout(simulationTimer);
          simulationTimer = null;
        }
        const policy = store.activePolicy();
        patchState(store, {
          simulationLevels: policy === null ? null : normalizeLevels(policy.service_levels),
          simulation: null,
          simulating: false,
        });
      };

      const loadPolicies = async (): Promise<void> => {
        try {
          const response = await firstValueFrom(api.getPolicies());
          patchState(store, { policies: response.data });
          resetSimulation();
        } catch (error) {
          patchState(store, { feedback: failure(error, 'MEIO.UI.error.load') });
        }
      };

      const refreshAll = async (): Promise<void> => {
        await Promise.all([
          loadMatrix(),
          loadParameters({ page: 1 }),
          loadTransfers({ page: 1 }),
          loadAnalytics(),
        ]);
      };

      const runSimulation = async (): Promise<void> => {
        const levels = store.simulationLevels();
        if (levels === null) {
          return;
        }
        patchState(store, { simulating: true });
        try {
          const response = await firstValueFrom(
            api.simulate({ warehouse_id: warehouseFilter(), service_levels: levels }),
          );
          patchState(store, { simulation: response.data, simulating: false });
        } catch (error) {
          patchState(store, { simulating: false, feedback: failure(error) });
        }
      };

      return {
        loadMatrix,
        loadParameters,
        loadTransfers,
        loadAnalytics,
        loadPolicies,
        refreshAll,
        resetSimulation,
        runSimulation,

        /** Warehouses of the filters and the policies and first data, loaded once when the workspace opens. */
        init: async (): Promise<void> => {
          const [warehouses] = await Promise.allSettled([
            firstValueFrom(inventory.getWarehouses({ is_active: true })),
            loadPolicies(),
          ]);
          if (warehouses.status === 'fulfilled') {
            patchState(store, {
              warehouses: warehouses.value.data.map((warehouse) => ({
                id: String(warehouse.id),
                label: warehouse.name,
              })),
            });
          }
          await refreshAll();
        },

        selectWarehouse: async (warehouseId: string | null): Promise<void> => {
          patchState(store, { warehouseId, quadrant: null, matrixItems: [], detail: null });
          resetSimulation();
          await refreshAll();
        },

        dismissFeedback: (): void => patchState(store, { feedback: null }),

        /** Opens the items of a quadrant (the drawer of the matrix). */
        openQuadrant: async (
          quadrant: IoQuadrant | null,
          options: { page?: number; search?: string } = {},
        ): Promise<void> => {
          patchState(store, { quadrant, matrixItemsLoading: quadrant !== null });
          if (quadrant === null) {
            patchState(store, { matrixItems: [], matrixItemsMeta: EMPTY_META });
            return;
          }
          try {
            const page = await firstValueFrom(
              api.listMatrixItems({
                quadrant,
                warehouse_id: warehouseFilter(),
                page: options.page ?? 1,
                per_page: 25,
                search: options.search,
              }),
            );
            patchState(store, {
              matrixItems: page.data,
              matrixItemsMeta: page.meta,
              matrixItemsLoading: false,
            });
          } catch (error) {
            patchState(store, {
              matrixItemsLoading: false,
              feedback: failure(error, 'MEIO.UI.error.load'),
            });
          }
        },

        openDetail: async (id: string): Promise<void> => {
          patchState(store, { detailLoading: true, detail: null });
          try {
            const response = await firstValueFrom(api.getParameter(id));
            patchState(store, { detail: response.data, detailLoading: false });
          } catch (error) {
            patchState(store, {
              detailLoading: false,
              feedback: failure(error, 'MEIO.UI.params.detailError'),
            });
          }
        },

        closeDetail: (): void => patchState(store, { detail: null, detailLoading: false }),

        recalculate: async (): Promise<void> => {
          patchState(store, { recalculating: true, feedback: null });
          try {
            const response = await firstValueFrom(api.recalculate(warehouseFilter()));
            patchState(store, {
              recalculating: false,
              feedback: success('MEIO.UI.toast.recalculated', {
                classified: response.data.classified,
                calculated: response.data.calculated,
                transfers: response.data.transfer_suggestions,
              }),
            });
            await refreshAll();
          } catch (error) {
            patchState(store, { recalculating: false, feedback: failure(error) });
          }
        },

        savePolicy: async (policy: IoPolicyPayload): Promise<boolean> => {
          patchState(store, { busy: true });
          try {
            await firstValueFrom(api.savePolicy(policy));
            patchState(store, { busy: false, feedback: success('MEIO.UI.toast.policySaved') });
            await loadPolicies();
            return true;
          } catch (error) {
            patchState(store, { busy: false, feedback: failure(error) });
            return false;
          }
        },

        toggleTransfer: (id: string, selected: boolean): void =>
          patchState(store, {
            selectedTransferIds: selected
              ? [...new Set([...store.selectedTransferIds(), id])]
              : store.selectedTransferIds().filter((current) => current !== id),
          }),

        selectAllPending: (selected: boolean): void =>
          patchState(store, {
            selectedTransferIds: selected
              ? store
                  .transfers()
                  .filter((transfer) => transfer.status === 'PENDING')
                  .map((transfer) => transfer.id)
              : [],
          }),

        approveTransfer: async (id: string): Promise<void> => {
          patchState(store, { busy: true });
          try {
            await firstValueFrom(api.approveTransfer(id));
            patchState(store, { busy: false, feedback: success('MEIO.UI.toast.approved') });
            await Promise.all([
              loadTransfers({ page: store.transferFilters().page ?? 1 }),
              loadParameters({ page: store.parameterFilters().page ?? 1 }),
            ]);
          } catch (error) {
            patchState(store, { busy: false, feedback: failure(error) });
          }
        },

        rejectTransfer: async (id: string, reason?: string): Promise<void> => {
          patchState(store, { busy: true });
          try {
            await firstValueFrom(api.rejectTransfer(id, reason?.trim() || undefined));
            patchState(store, { busy: false, feedback: success('MEIO.UI.toast.rejected') });
            await Promise.all([
              loadTransfers({ page: store.transferFilters().page ?? 1 }),
              loadParameters({ page: store.parameterFilters().page ?? 1 }),
            ]);
          } catch (error) {
            patchState(store, { busy: false, feedback: failure(error) });
          }
        },

        bulkApprove: async (): Promise<void> => {
          const ids = store.approvable();
          if (ids.length === 0) {
            return;
          }
          patchState(store, { busy: true });
          try {
            const response = await firstValueFrom(api.bulkApproveTransfers(ids));
            const failed = response.data.failed.length;
            patchState(store, {
              busy: false,
              feedback:
                failed === 0
                  ? success('MEIO.UI.toast.bulkApproved', { approved: response.data.approved })
                  : {
                      type: 'warning',
                      key: 'MEIO.UI.toast.bulkPartial',
                      params: { approved: response.data.approved, failed },
                      text: response.data.failed.map((entry) => entry.reason).join(' · '),
                    },
            });
            await Promise.all([
              loadTransfers({ page: store.transferFilters().page ?? 1 }),
              loadParameters({ page: store.parameterFilters().page ?? 1 }),
            ]);
          } catch (error) {
            patchState(store, { busy: false, feedback: failure(error) });
          }
        },

        /** A slider moved: the new level is shown at once and the simulation runs after a short pause. */
        setServiceLevel: (quadrant: IoQuadrant, level: number): void => {
          const current = store.simulationLevels();
          if (current === null) {
            return;
          }
          patchState(store, { simulationLevels: { ...current, [quadrant]: level } });
          if (simulationTimer !== null) {
            clearTimeout(simulationTimer);
          }
          simulationTimer = setTimeout(() => {
            simulationTimer = null;
            void runSimulation();
          }, SIMULATION_DELAY_MS);
        },

        applySimulation: async (): Promise<void> => {
          const levels = store.simulationLevels();
          if (levels === null) {
            return;
          }
          patchState(store, { busy: true });
          try {
            await firstValueFrom(
              api.applySimulation({ warehouse_id: warehouseFilter(), service_levels: levels }),
            );
            patchState(store, {
              busy: false,
              feedback: success('MEIO.UI.toast.simulationApplied'),
            });
            await loadPolicies();
            await refreshAll();
          } catch (error) {
            patchState(store, { busy: false, feedback: failure(error) });
          }
        },
      };
    },
  ),
);

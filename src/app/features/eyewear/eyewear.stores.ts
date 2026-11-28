import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  EwBag,
  EwBagPayload,
  EwBomMatrix,
  EwBomRule,
  EwBomRulePayload,
  EwCaliberPayload,
  EwCatalogFilters,
  EwCatalogModel,
  EwColorwayPayload,
  EwComplianceRecord,
  EwCompliancePayload,
  EwExplodeResult,
  EwLaserFormat,
  EwLaserPreview,
  EwLaserPreviewPayload,
  EwLot,
  EwLotFilters,
  EwLotPayload,
  EwMatrixPayload,
  EwMatrixResult,
  EwModel,
  EwModelFilters,
  EwModelPayload,
  EwOrder,
  EwOrderLineInput,
  EwOrderPayload,
  EwOrderPreview,
  EwPageMeta,
  EwPopRule,
  EwPopRulePayload,
  EwReconcilePayload,
  EwReconcileResult,
  EwReference,
  EwStats,
  EwTransfer,
  EwTransferPayload,
  EwTransferResult,
  EwVariant,
  EwVariantPatch,
  EwWipRow,
  EyewearApiService,
  InventoryApiService,
  WarehouseItem,
} from '@core';
import { downloadBlob } from '@shared';
import { attempt, EW_OK, EwOutcome, failureOf } from './eyewear.util';

export interface EwLookupState {
  reference: EwReference | null;
  models: EwModel[];
  warehouses: WarehouseItem[];
  loaded: boolean;
}

/** Catalogue codes, the active models and the warehouses of the selects, loaded once and refreshed after a change. */
export const EwLookupStore = signalStore(
  { providedIn: 'root' },
  withState<EwLookupState>({ reference: null, models: [], warehouses: [], loaded: false }),
  withMethods(
    (store, api = inject(EyewearApiService), inventory = inject(InventoryApiService)) => ({
      load: async (force = false): Promise<void> => {
        if (store.loaded() && !force) {
          return;
        }
        try {
          const [reference, models] = await Promise.all([
            firstValueFrom(api.getReference()),
            firstValueFrom(api.listModels({ is_active: true, per_page: 100 })),
          ]);
          patchState(store, { reference: reference.data, models: models.data, loaded: true });
        } catch {
          patchState(store, { reference: null, models: [], loaded: false });
        }
        try {
          patchState(store, { warehouses: (await firstValueFrom(inventory.getWarehouses())).data });
        } catch {
          patchState(store, { warehouses: [] });
        }
      },
    }),
  ),
);

export interface EwDashboardState {
  stats: EwStats | null;
  wip: EwWipRow[];
  loading: boolean;
  error: string | null;
}

export const EwDashboardStore = signalStore(
  withState<EwDashboardState>({ stats: null, wip: [], loading: false, error: null }),
  withMethods((store, api = inject(EyewearApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [stats, wip] = await Promise.all([
          firstValueFrom(api.getStats()),
          firstValueFrom(api.getWorkInProgress()),
        ]);
        patchState(store, { stats: stats.data, wip: wip.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
  })),
);

export interface EwCollectionState {
  items: EwModel[];
  meta: EwPageMeta | null;
  detail: EwModel | null;
  variants: EwVariant[];
  preview: EwLaserPreview | null;
  lastMatrix: Pick<EwMatrixResult, 'created' | 'existing'> | null;
  loading: boolean;
  error: string | null;
}

export const EwCollectionStore = signalStore(
  withState<EwCollectionState>({
    items: [],
    meta: null,
    detail: null,
    variants: [],
    preview: null,
    lastMatrix: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const load = async (filters: EwModelFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listModels({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };
    const open = async (id: string): Promise<void> => {
      try {
        const [model, variants] = await Promise.all([
          firstValueFrom(api.getModel(id)),
          firstValueFrom(api.listVariants({ model_id: id, per_page: 100 })),
        ]);
        patchState(store, { detail: model.data, variants: variants.data, preview: null });
      } catch {
        patchState(store, { detail: null, variants: [] });
      }
    };
    const reopen = async (): Promise<void> => {
      const detail = store.detail();
      if (detail !== null) {
        await open(detail.id);
      }
    };

    return {
      load,
      open,
      close: (): void => patchState(store, { detail: null, variants: [], preview: null }),
      save: async (payload: EwModelPayload, id?: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.saveModel(payload, id)));
        await load();
        await reopen();
        return outcome;
      },
      remove: async (id: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deleteModel(id)));
        patchState(store, { detail: null });
        await load();
        return outcome;
      },
      addCaliber: async (payload: EwCaliberPayload): Promise<EwOutcome> => {
        const detail = store.detail();
        if (detail === null) {
          return EW_OK;
        }
        const outcome = await attempt(() => firstValueFrom(api.addCaliber(detail.id, payload)));
        await reopen();
        return outcome;
      },
      removeCaliber: async (id: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deleteCaliber(id)));
        await reopen();
        return outcome;
      },
      saveColorway: async (payload: EwColorwayPayload, id?: string): Promise<EwOutcome> => {
        const detail = store.detail();
        if (detail === null) {
          return EW_OK;
        }
        const outcome = await attempt(() =>
          firstValueFrom(api.saveColorway(payload, detail.id, id)),
        );
        await reopen();
        return outcome;
      },
      removeColorway: async (id: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deleteColorway(id)));
        await reopen();
        return outcome;
      },
      generate: async (payload: EwMatrixPayload): Promise<EwOutcome> => {
        const detail = store.detail();
        if (detail === null) {
          return EW_OK;
        }
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.generateVariants(detail.id, payload))).data;
          patchState(store, { lastMatrix: { created: result.created, existing: result.existing } });
        });
        await reopen();
        return outcome;
      },
      previewLaser: async (payload: EwLaserPreviewPayload): Promise<EwOutcome> => {
        const detail = store.detail();
        if (detail === null) {
          return EW_OK;
        }
        return attempt(async () => {
          patchState(store, {
            preview: (await firstValueFrom(api.laserPreview(detail.id, payload))).data,
          });
        });
      },
      patchVariant: async (id: string, patch: EwVariantPatch): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.updateVariant(id, patch)));
        await reopen();
        return outcome;
      },
    };
  }),
);

export interface EwBomState {
  modelId: string | null;
  rules: EwBomRule[];
  matrix: EwBomMatrix | null;
  loading: boolean;
  error: string | null;
}

export const EwBomStore = signalStore(
  withState<EwBomState>({ modelId: null, rules: [], matrix: null, loading: false, error: null }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const load = async (modelId: string | null = store.modelId()): Promise<void> => {
      patchState(store, { modelId, error: null });
      if (modelId === null) {
        patchState(store, { rules: [], matrix: null });
        return;
      }
      patchState(store, { loading: true });
      try {
        const [rules, matrix] = await Promise.all([
          firstValueFrom(api.listBomRules(modelId)),
          firstValueFrom(api.getBomMatrix(modelId)),
        ]);
        patchState(store, { rules: rules.data, matrix: matrix.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      save: async (payload: EwBomRulePayload, id?: string): Promise<EwOutcome> => {
        const modelId = store.modelId();
        if (modelId === null) {
          return EW_OK;
        }
        const outcome = await attempt(() => firstValueFrom(api.saveBomRule(payload, modelId, id)));
        await load();
        return outcome;
      },
      remove: async (id: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deleteBomRule(id)));
        await load();
        return outcome;
      },
    };
  }),
);

export interface EwLotsState {
  items: EwLot[];
  meta: EwPageMeta | null;
  detail: EwLot | null;
  explosion: EwExplodeResult | null;
  lastTransfer: EwTransferResult | null;
  loading: boolean;
  error: string | null;
}

export const EwLotsStore = signalStore(
  withState<EwLotsState>({
    items: [],
    meta: null,
    detail: null,
    explosion: null,
    lastTransfer: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const load = async (filters: EwLotFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listLots({ per_page: 50, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };
    const open = async (id: string): Promise<void> => {
      try {
        patchState(store, { detail: (await firstValueFrom(api.getLot(id))).data });
      } catch {
        patchState(store, { detail: null });
      }
    };

    return {
      load,
      open,
      close: (): void => patchState(store, { detail: null, lastTransfer: null }),
      clearExplosion: (): void => patchState(store, { explosion: null }),
      explode: (payload: EwLotPayload): Promise<EwOutcome> =>
        attempt(async () => {
          patchState(store, { explosion: (await firstValueFrom(api.explodeLot(payload))).data });
        }),
      launch: async (payload: EwLotPayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          const lot = (await firstValueFrom(api.launchLot(payload))).data;
          patchState(store, { explosion: null, detail: lot });
        });
        await load();
        return outcome;
      },
      transfer: async (lotId: string, payload: EwTransferPayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.transferStage(lotId, payload))).data;
          patchState(store, { lastTransfer: result, detail: result.lot });
        });
        await load();
        return outcome;
      },
      downloadLaser: (lot: EwLot, format: EwLaserFormat): Promise<EwOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadLaserJob(lot.id, format)),
            `laser-${lot.reference}.${format.toLowerCase()}`,
          );
        }),
      downloadDdt: (transfer: EwTransfer): Promise<EwOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadDdt(transfer.id)),
            `${transfer.ddt_number ?? transfer.id}.pdf`,
          );
        }),
    };
  }),
);

export interface EwBagsState {
  items: EwBag[];
  meta: EwPageMeta | null;
  detail: EwBag | null;
  variants: EwVariant[];
  lastResult: EwReconcileResult | null;
  loading: boolean;
  error: string | null;
}

export const EwBagsStore = signalStore(
  withState<EwBagsState>({
    items: [],
    meta: null,
    detail: null,
    variants: [],
    lastResult: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const load = async (status?: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listBags({ per_page: 50, status }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };
    const open = async (id: string): Promise<void> => {
      try {
        patchState(store, { detail: (await firstValueFrom(api.getBag(id))).data });
      } catch {
        patchState(store, { detail: null });
      }
    };

    return {
      load,
      open,
      close: (): void => patchState(store, { detail: null, lastResult: null }),
      loadVariants: async (): Promise<void> => {
        try {
          patchState(store, {
            variants: (await firstValueFrom(api.listVariants({ per_page: 100 }))).data,
          });
        } catch {
          patchState(store, { variants: [] });
        }
      },
      assign: async (payload: EwBagPayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          patchState(store, { detail: (await firstValueFrom(api.assignBag(payload))).data });
        });
        await load();
        return outcome;
      },
      reconcile: async (id: string, payload: EwReconcilePayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.reconcileBag(id, payload))).data;
          patchState(store, { lastResult: result, detail: result.bag });
        });
        await load();
        return outcome;
      },
    };
  }),
);

export interface EwTradeFairState {
  catalog: EwCatalogModel[];
  lines: EwOrderLineInput[];
  preview: EwOrderPreview | null;
  orders: EwOrder[];
  popRules: EwPopRule[];
  lastOrder: EwOrder | null;
  loading: boolean;
  error: string | null;
}

export const EwTradeFairStore = signalStore(
  withState<EwTradeFairState>({
    catalog: [],
    lines: [],
    preview: null,
    orders: [],
    popRules: [],
    lastOrder: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const refreshPreview = async (): Promise<void> => {
      const lines = store.lines();
      if (lines.length === 0) {
        patchState(store, { preview: null });
        return;
      }
      try {
        patchState(store, { preview: (await firstValueFrom(api.previewOrder(lines))).data });
      } catch (error) {
        patchState(store, { preview: null, error: failureOf(error).errorKey });
      }
    };
    const loadPopRules = async (): Promise<void> => {
      try {
        patchState(store, { popRules: (await firstValueFrom(api.listPopRules())).data });
      } catch {
        patchState(store, { popRules: [] });
      }
    };

    return {
      loadCatalog: async (filters: EwCatalogFilters = {}): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, {
            catalog: (await firstValueFrom(api.getCatalog(filters))).data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error).errorKey });
        }
      },
      loadOrders: async (): Promise<void> => {
        try {
          patchState(store, {
            orders: (await firstValueFrom(api.listOrders({ per_page: 25 }))).data,
          });
        } catch {
          patchState(store, { orders: [] });
        }
      },
      loadPopRules,
      setLines: async (lines: EwOrderLineInput[]): Promise<void> => {
        patchState(store, { lines, error: null });
        await refreshPreview();
      },
      scan: async (barcode: string): Promise<EwOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.lookupBarcode(barcode));
        }),
      submit: async (payload: EwOrderPayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          patchState(store, {
            lastOrder: (await firstValueFrom(api.submitOrder(payload))).data,
            lines: [],
            preview: null,
          });
        });
        return outcome;
      },
      savePopRule: async (payload: EwPopRulePayload, id?: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.savePopRule(payload, id)));
        await loadPopRules();
        return outcome;
      },
      removePopRule: async (id: string): Promise<EwOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deletePopRule(id)));
        await loadPopRules();
        return outcome;
      },
    };
  }),
);

export interface EwComplianceState {
  items: EwComplianceRecord[];
  detail: EwComplianceRecord | null;
  loading: boolean;
  error: string | null;
}

export const EwComplianceStore = signalStore(
  withState<EwComplianceState>({ items: [], detail: null, loading: false, error: null }),
  withMethods((store, api = inject(EyewearApiService)) => {
    const load = async (modelId?: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listCompliance({ model_id: modelId }))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      open: async (id: string): Promise<void> => {
        try {
          patchState(store, { detail: (await firstValueFrom(api.getCompliance(id))).data });
        } catch {
          patchState(store, { detail: null });
        }
      },
      close: (): void => patchState(store, { detail: null }),
      generate: async (payload: EwCompliancePayload): Promise<EwOutcome> => {
        const outcome = await attempt(async () => {
          patchState(store, {
            detail: (await firstValueFrom(api.generateCompliance(payload))).data,
          });
        });
        await load();
        return outcome;
      },
      downloadDeclaration: (record: EwComplianceRecord, locale: string): Promise<EwOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadDeclaration(record.id, locale)),
            `${record.declaration_number}-${locale}.pdf`,
          );
        }),
      downloadLabels: (record: EwComplianceRecord): Promise<EwOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadUdiLabels(record.id)),
            `${record.declaration_number}-udi.pdf`,
          );
        }),
      downloadLeaflet: (record: EwComplianceRecord, locale: string): Promise<EwOutcome> =>
        attempt(async () => {
          downloadBlob(
            await firstValueFrom(api.downloadLeaflet(record.id, locale)),
            `${record.declaration_number}-leaflet-${locale}.pdf`,
          );
        }),
    };
  }),
);

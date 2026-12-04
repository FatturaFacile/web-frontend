import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ProcurementApiService,
  ProcurementSupplier,
  SupAllocationPayload,
  SupCatalogs,
  SupComparisonRequest,
  SupDiffFilters,
  SupDiffItem,
  SupDiffReport,
  SupDiscountFilters,
  SupDiscountPayload,
  SupDiscountRule,
  SupFacets,
  SupImport,
  SupImportFilters,
  SupImportUpload,
  SupItem,
  SupItemDetail,
  SupItemFilters,
  SupMarginPayload,
  SupMarginSummary,
  SupMatrix,
  SupMaterialLine,
  SupPageMeta,
  SupProblem,
  SupPromotePayload,
  SupPromoteResult,
  SupPurchaseOrderResult,
  SupplierCatalogApiService,
} from '@core';
import { attempt, failureOf, SUP_OK, SupOutcome } from './supplier-catalog.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

const EMPTY_FACETS: SupFacets = { etim_classes: [], merchandise_groups: [], suppliers: [] };

// --- Lookups ---

export interface SupLookupState {
  catalogs: SupCatalogs | null;
  suppliers: ProcurementSupplier[];
  loaded: boolean;
}

/** The enumerations of the module and the suppliers of the selects, loaded once. */
export const SupplierCatalogLookupStore = signalStore(
  { providedIn: 'root' },
  withState<SupLookupState>({ catalogs: null, suppliers: [], loaded: false }),
  withMethods((store, api = inject(SupplierCatalogApiService), procurement = inject(ProcurementApiService)) => ({
    load: async (): Promise<void> => {
      if (store.loaded()) {
        return;
      }
      patchState(store, { loaded: true });
      try {
        const [catalogs, suppliers] = await Promise.all([
          firstValueFrom(api.getCatalogs()),
          firstValueFrom(procurement.getSuppliers({ per_page: 100 })),
        ]);
        patchState(store, { catalogs: catalogs.data, suppliers: suppliers.data ?? [] });
      } catch {
        patchState(store, { loaded: false });
      }
    },
    supplierName: (id: string | null | undefined): string =>
      store.suppliers().find((supplier) => supplier.id === id)?.company_name ?? '',
  })),
);

// --- Explorer ---

export interface SupExplorerState {
  filters: SupItemFilters;
  items: SupItem[];
  meta: SupPageMeta | null;
  facets: SupFacets;
  loading: boolean;
  error: SupProblem | null;
  detail: SupItemDetail | null;
  detailLoading: boolean;
}

const DEFAULT_FILTERS: SupItemFilters = { page: 1, per_page: 25 };

/** The virtual catalogue: debounced search, ETIM / supplier facets, paging and the detail drawer. */
export const SupplierCatalogExplorerStore = signalStore(
  withState<SupExplorerState>({
    filters: DEFAULT_FILTERS,
    items: [],
    meta: null,
    facets: EMPTY_FACETS,
    loading: false,
    error: null,
    detail: null,
    detailLoading: false,
  }),
  withComputed((store) => ({
    hasFilters: computed(() =>
      Object.entries(store.filters()).some(
        ([key, value]) =>
          key !== 'page' &&
          key !== 'per_page' &&
          (Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== ''),
      ),
    ),
  })),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const run = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      const filters = store.filters();
      try {
        const [items, facets] = await Promise.all([
          firstValueFrom(api.searchItems(filters)),
          firstValueFrom(api.getFacets({ ...filters, page: undefined, per_page: undefined })),
        ]);
        patchState(store, { items: items.data, meta: items.meta ?? null, facets: { ...EMPTY_FACETS, ...facets.data }, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: { message: failureOf(error).message ?? undefined } });
      }
    };

    return {
      /** Changes the filters and goes back to the first page. */
      search: (changes: Partial<SupItemFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: 1 } });
        return run();
      },
      reset: (): Promise<void> => {
        patchState(store, { filters: DEFAULT_FILTERS });
        return run();
      },
      goToPage: (page: number, perPage?: number): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page, per_page: perPage ?? store.filters().per_page } });
        return run();
      },
      refresh: run,
      openItem: async (id: string): Promise<void> => {
        patchState(store, { detailLoading: true, detail: null });
        try {
          patchState(store, { detail: (await firstValueFrom(api.getItem(id))).data, detailLoading: false });
        } catch {
          patchState(store, { detailLoading: false });
        }
      },
      closeItem: (): void => patchState(store, { detail: null }),
      /** Promotes the open article and shows it as promoted in the list. */
      promote: async (id: string, payload: SupPromotePayload = {}): Promise<SupOutcome & { result: SupPromoteResult | null }> => {
        try {
          const result = (await firstValueFrom(api.promoteItem(id, payload))).data;
          const detail = store.detail();
          patchState(store, {
            items: store.items().map((item) => (item.id === id ? { ...item, is_promoted: true, promoted_product_id: result.product_id } : item)),
            detail: detail !== null && detail.id === id ? { ...detail, is_promoted: true, promoted_product_id: result.product_id } : detail,
          });
          return { ...SUP_OK, result };
        } catch (error) {
          return { ...failureOf(error), result: null };
        }
      },
    };
  }),
);

// --- Imports ---

export interface SupImportsState {
  items: SupImport[];
  meta: SupPageMeta | null;
  filters: SupImportFilters;
  loading: boolean;
  uploading: boolean;
  error: SupProblem | null;
}

/** The imports with their live progress, the upload of price lists and of METEL discount family files. */
export const SupplierCatalogImportsStore = signalStore(
  withState<SupImportsState>({ items: [], meta: null, filters: { page: 1, per_page: 25 }, loading: false, uploading: false, error: null }),
  withComputed((store) => ({
    hasActive: computed(() => store.items().some((item) => ['pending', 'validating', 'parsing', 'diff_analyzing'].includes(item.status))),
  })),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const load = async (silent = false): Promise<void> => {
      if (!silent) {
        patchState(store, { loading: true, error: null });
      }
      try {
        const result = await firstValueFrom(api.listImports(store.filters()));
        patchState(store, { items: result.data, meta: result.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: { message: failureOf(error).message ?? undefined } });
      }
    };

    return {
      load,
      /** The poll of the monitor: refreshes without the loading state so the table does not flicker. */
      poll: (): Promise<void> => load(true),
      setFilters: (changes: Partial<SupImportFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes } });
        return load();
      },
      upload: async (upload: SupImportUpload): Promise<SupOutcome & { import: SupImport | null }> => {
        patchState(store, { uploading: true });
        try {
          const created = (await firstValueFrom(api.uploadImport(upload))).data;
          patchState(store, { uploading: false, items: upsert(store.items(), created) });
          return { ...SUP_OK, import: created };
        } catch (error) {
          patchState(store, { uploading: false });
          return { ...failureOf(error), import: null };
        }
      },
      /** Refreshes one import (the wizard follows the import it started). */
      refreshOne: async (id: string): Promise<SupImport | null> => {
        try {
          const current = (await firstValueFrom(api.getImport(id))).data;
          patchState(store, { items: upsert(store.items(), current) });
          return current;
        } catch {
          return null;
        }
      },
      remove: (id: string): Promise<SupOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteImport(id));
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
        }),
    };
  }),
);

// --- Discount matrix ---

export interface SupDiscountState {
  items: SupDiscountRule[];
  meta: SupPageMeta | null;
  filters: SupDiscountFilters;
  loading: boolean;
  uploading: boolean;
  error: SupProblem | null;
}

/** The discount rules of a supplier (families, manufacturers, merchandise groups) and the METEL family file import. */
export const SupplierCatalogDiscountStore = signalStore(
  withState<SupDiscountState>({ items: [], meta: null, filters: { page: 1, per_page: 50 }, loading: false, uploading: false, error: null }),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await firstValueFrom(api.listDiscountRules(store.filters()));
        patchState(store, { items: result.data, meta: result.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: { message: failureOf(error).message ?? undefined } });
      }
    };

    return {
      load,
      setFilters: (changes: Partial<SupDiscountFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: changes.page ?? 1 } });
        return load();
      },
      save: (payload: SupDiscountPayload, id: string | null): Promise<SupOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveDiscountRule(payload, id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      remove: (id: string): Promise<SupOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteDiscountRule(id));
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
        }),
      importMetel: async (supplierId: string, file: File): Promise<SupOutcome & { import: SupImport | null }> => {
        patchState(store, { uploading: true });
        try {
          const created = (await firstValueFrom(api.importMetelDiscounts(supplierId, file))).data;
          patchState(store, { uploading: false });
          return { ...SUP_OK, import: created };
        } catch (error) {
          patchState(store, { uploading: false });
          return { ...failureOf(error), import: null };
        }
      },
    };
  }),
);

// --- Comparison ---

export interface SupComparisonState {
  lines: SupMaterialLine[];
  source: Pick<SupComparisonRequest, 'quote_id' | 'bom_id' | 'purchase_request_id' | 'quantity'>;
  matrix: SupMatrix | null;
  overrides: Record<string, string>;
  evaluating: boolean;
  ordering: boolean;
  orders: SupPurchaseOrderResult[];
  error: SupProblem | null;
}

/** The best-buy comparator: the material lines, the matrix with its strategies, the manual overrides and the order generation. */
export const SupplierCatalogComparisonStore = signalStore(
  withState<SupComparisonState>({ lines: [], source: {}, matrix: null, overrides: {}, evaluating: false, ordering: false, orders: [], error: null }),
  withComputed((store) => ({
    canEvaluate: computed(() => store.lines().length > 0 || !!store.source().quote_id || !!store.source().bom_id || !!store.source().purchase_request_id),
  })),
  withMethods((store, api = inject(SupplierCatalogApiService)) => ({
    addLine: (line: SupMaterialLine): void => patchState(store, { lines: [...store.lines(), line] }),
    addLines: (lines: SupMaterialLine[]): void => patchState(store, { lines: [...store.lines(), ...lines] }),
    updateLine: (index: number, changes: Partial<SupMaterialLine>): void =>
      patchState(store, { lines: store.lines().map((line, position) => (position === index ? { ...line, ...changes } : line)) }),
    removeLine: (index: number): void => patchState(store, { lines: store.lines().filter((_, position) => position !== index) }),
    setSource: (source: SupComparisonState['source']): void => patchState(store, { source }),
    clear: (): void => patchState(store, { lines: [], source: {}, matrix: null, overrides: {}, orders: [], error: null }),
    /** Chooses the supplier of one line (a manual override); null removes the choice. */
    override: (lineKey: string, supplierId: string | null): void => {
      const overrides = { ...store.overrides() };
      if (supplierId === null) {
        delete overrides[lineKey];
      } else {
        overrides[lineKey] = supplierId;
      }
      patchState(store, { overrides });
    },
    evaluate: async (): Promise<SupOutcome> => {
      patchState(store, { evaluating: true, error: null, orders: [] });
      try {
        const request: SupComparisonRequest = {
          lines: store.lines().map((line, index) => ({ ...line, key: line.key ?? `L${index + 1}` })),
          ...store.source(),
          overrides: store.overrides(),
        };
        const matrix = (await firstValueFrom(api.evaluate(request))).data;
        patchState(store, { matrix, evaluating: false });
        return SUP_OK;
      } catch (error) {
        const outcome = failureOf(error);
        patchState(store, { evaluating: false, error: { message: outcome.message ?? undefined, code: outcome.code ?? undefined } });
        return outcome;
      }
    },
    createOrders: async (allocations: SupAllocationPayload[]): Promise<SupOutcome> => {
      patchState(store, { ordering: true });
      try {
        const result = (await firstValueFrom(api.createPurchaseOrders(allocations))).data;
        patchState(store, { ordering: false, orders: result.purchase_orders });
        return SUP_OK;
      } catch (error) {
        patchState(store, { ordering: false });
        return failureOf(error);
      }
    },
  })),
);

// --- Price diff ---

export interface SupPriceDiffState {
  reports: SupDiffReport[];
  reportsMeta: SupPageMeta | null;
  report: SupDiffReport | null;
  items: SupDiffItem[];
  itemsMeta: SupPageMeta | null;
  filters: SupDiffFilters;
  loading: boolean;
  recalculating: boolean;
  error: SupProblem | null;
}

/** The price diff reports of the imports, the changed articles of a report and the margin protection. */
export const SupplierCatalogPriceDiffStore = signalStore(
  withState<SupPriceDiffState>({
    reports: [],
    reportsMeta: null,
    report: null,
    items: [],
    itemsMeta: null,
    filters: { only_alerts: true, page: 1, per_page: 50 },
    loading: false,
    recalculating: false,
    error: null,
  }),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const loadDetail = async (id: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const detail = (await firstValueFrom(api.getDiff(id, store.filters())));
        patchState(store, { report: detail.data.report, items: detail.data.items, itemsMeta: detail.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, report: null, items: [], error: { message: failureOf(error).message ?? undefined } });
      }
    };

    return {
      loadReports: async (supplierId?: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const result = await firstValueFrom(api.listDiffs({ supplier_id: supplierId, per_page: 50 }));
          patchState(store, { reports: result.data, reportsMeta: result.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: { message: failureOf(error).message ?? undefined } });
        }
      },
      loadDetail,
      setFilters: (id: string, changes: Partial<SupDiffFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: changes.page ?? 1 } });
        return loadDetail(id);
      },
      recalculate: async (id: string, payload: SupMarginPayload): Promise<SupOutcome & { summary: SupMarginSummary | null }> => {
        patchState(store, { recalculating: true });
        try {
          const summary = (await firstValueFrom(api.recalculateMargins(id, payload))).data;
          patchState(store, { recalculating: false });
          await loadDetail(id);
          return { ...SUP_OK, summary };
        } catch (error) {
          patchState(store, { recalculating: false });
          return { ...failureOf(error), summary: null };
        }
      },
    };
  }),
);

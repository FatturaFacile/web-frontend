import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CatalogApiService,
  ProductCategory,
  SupEtimMapping,
  SupEtimMappingFilters,
  SupEtimMappingPayload,
  SupOriginDocument,
  SupOriginDocumentFilters,
  SupOriginDocumentPayload,
  SupOriginStatus,
  SupOriginStatusFilters,
  SupOriginStatusPayload,
  SupPageMeta,
  SupProblem,
  SupplierCatalogApiService,
} from '@core';
import { attempt, failureOf, SupOutcome } from './supplier-catalog.util';

/** Replaces the record with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

function problem(error: unknown): SupProblem {
  return { message: failureOf(error).message ?? undefined };
}

// --- ETIM class mappings ---

export interface SupEtimMappingState {
  items: SupEtimMapping[];
  meta: SupPageMeta | null;
  filters: SupEtimMappingFilters;
  categories: ProductCategory[];
  loading: boolean;
  error: SupProblem | null;
}

/** The mapping of ETIM classes to the internal product categories, and its re-application to the promoted products. */
export const SupplierCatalogEtimMappingStore = signalStore(
  withState<SupEtimMappingState>({
    items: [],
    meta: null,
    filters: { page: 1, per_page: 50 },
    categories: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SupplierCatalogApiService), catalog = inject(CatalogApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await firstValueFrom(api.listEtimMappings(store.filters()));
        patchState(store, { items: result.data, meta: result.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problem(error) });
      }
    };

    return {
      load,
      loadCategories: async (): Promise<void> => {
        try {
          patchState(store, { categories: (await firstValueFrom(catalog.getCategories())).data ?? [] });
        } catch {
          patchState(store, { categories: [] });
        }
      },
      setFilters: (changes: Partial<SupEtimMappingFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: changes.page ?? 1 } });
        return load();
      },
      save: (payload: SupEtimMappingPayload, id: string | null): Promise<SupOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveEtimMapping(payload, id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      remove: (id: string): Promise<SupOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteEtimMapping(id));
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
        }),
      apply: async (): Promise<SupOutcome & { updated: number }> => {
        try {
          const result = (await firstValueFrom(api.applyEtimMappings())).data;
          return { ok: true, code: null, message: null, updated: result.updated };
        } catch (error) {
          return { ...failureOf(error), updated: 0 };
        }
      },
    };
  }),
);

// --- Origin data of the articles ---

export interface SupOriginStatusState {
  items: SupOriginStatus[];
  meta: SupPageMeta | null;
  filters: SupOriginStatusFilters;
  loading: boolean;
  error: SupProblem | null;
}

/** Origin country, preferential status and duty rates per supplier or article: the input of the landed cost comparison. */
export const SupplierCatalogOriginStatusStore = signalStore(
  withState<SupOriginStatusState>({ items: [], meta: null, filters: { page: 1, per_page: 50 }, loading: false, error: null }),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await firstValueFrom(api.listOriginStatuses(store.filters()));
        patchState(store, { items: result.data, meta: result.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problem(error) });
      }
    };

    return {
      load,
      setFilters: (changes: Partial<SupOriginStatusFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: changes.page ?? 1 } });
        return load();
      },
      save: (payload: SupOriginStatusPayload, id: string | null): Promise<SupOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveOriginStatus(payload, id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      remove: (id: string): Promise<SupOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteOriginStatus(id));
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
        }),
    };
  }),
);

// --- Proofs of origin ---

export interface SupOriginDocumentState {
  items: SupOriginDocument[];
  meta: SupPageMeta | null;
  filters: SupOriginDocumentFilters;
  loading: boolean;
  error: SupProblem | null;
}

/** EUR.1 certificates, REX declarations and approved exporter authorisations with their validity and scan. */
export const SupplierCatalogOriginDocumentStore = signalStore(
  withState<SupOriginDocumentState>({ items: [], meta: null, filters: { page: 1, per_page: 50 }, loading: false, error: null }),
  withMethods((store, api = inject(SupplierCatalogApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await firstValueFrom(api.listOriginDocuments(store.filters()));
        patchState(store, { items: result.data, meta: result.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problem(error) });
      }
    };

    return {
      load,
      setFilters: (changes: Partial<SupOriginDocumentFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), ...changes, page: changes.page ?? 1 } });
        return load();
      },
      save: (payload: SupOriginDocumentPayload, id: string | null): Promise<SupOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveOriginDocument(payload, id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      remove: (id: string): Promise<SupOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteOriginDocument(id));
          patchState(store, { items: store.items().filter((item) => item.id !== id) });
        }),
      download: (document: SupOriginDocument): Promise<SupOutcome> =>
        attempt(async () => {
          const blob = await firstValueFrom(api.downloadOriginDocument(document.id));
          const url = URL.createObjectURL(blob);
          const link = globalThis.document.createElement('a');
          link.href = url;
          link.download = document.file_name ?? document.number;
          link.rel = 'noopener';
          link.click();
          URL.revokeObjectURL(url);
        }),
    };
  }),
);

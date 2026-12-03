import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { BulkCatalog, BulkEntity } from '../models/bulk-operations.models';

interface CatalogState {
  catalog: BulkCatalog | null;
  loading: boolean;
  failed: boolean;
}

/** The catalog of the API (entities, fields, dedupe keys, normalizers, option lists), loaded once for all the screens. */
export const BulkCatalogStore = signalStore(
  { providedIn: 'root' },
  withState<CatalogState>({ catalog: null, loading: false, failed: false }),
  withComputed((store) => ({
    entities: computed<BulkEntity[]>(() => store.catalog()?.entities ?? []),
    importable: computed<BulkEntity[]>(() =>
      (store.catalog()?.entities ?? []).filter((entity) => entity.importable),
    ),
    exportable: computed<BulkEntity[]>(() =>
      (store.catalog()?.entities ?? []).filter((entity) => entity.exportable),
    ),
    bulkUpdatable: computed<BulkEntity[]>(() =>
      (store.catalog()?.entities ?? []).filter((entity) => entity.bulk_updatable),
    ),
    delimiters: computed<string[]>(() => store.catalog()?.delimiters ?? [',', ';']),
    encodings: computed<string[]>(() => store.catalog()?.encodings ?? []),
    strategies: computed<string[]>(() => store.catalog()?.dedupe_strategies ?? []),
    updateModes: computed<string[]>(() => store.catalog()?.update_modes ?? []),
    normalizers: computed(() => store.catalog()?.normalizers ?? []),
    changeModes: computed<string[]>(() => store.catalog()?.bulk_update_modes ?? []),
  })),
  withMethods((store, api = inject(BulkOperationsApi)) => ({
    entity: (key: string | null): BulkEntity | null =>
      key === null
        ? null
        : (store.catalog()?.entities.find((entity) => entity.key === key) ?? null),
    load: async (force = false): Promise<void> => {
      if ((store.catalog() !== null && !force) || store.loading()) {
        return;
      }
      patchState(store, { loading: true, failed: false });
      try {
        const catalog = await firstValueFrom(api.getCatalog());
        patchState(store, { catalog, loading: false });
      } catch {
        patchState(store, { loading: false, failed: true });
      }
    },
  })),
);

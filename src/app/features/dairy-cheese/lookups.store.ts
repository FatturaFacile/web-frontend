import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { DairyCheeseApiService, DairyLookups } from '@core';
import { attempt } from './dairy-cheese.http';

interface LookupsState {
  lookups: DairyLookups | null;
  loading: boolean;
  error: string | null;
}

/** Reference data shared by the pages of the module: tanks, breeders, racks, pricing grids and the enumerations. */
export const DairyLookupsStore = signalStore(
  { providedIn: 'root' },
  withState<LookupsState>({ lookups: null, loading: false, error: null }),
  withComputed(({ lookups }) => ({
    tanks: computed(() => lookups()?.tanks ?? []),
    breeders: computed(() => lookups()?.breeders ?? []),
    racks: computed(() => lookups()?.racks ?? []),
    grids: computed(() => lookups()?.grids ?? []),
    cheeseTypes: computed<string[]>(() => {
      const types = lookups()?.cheese_types ?? [];
      return types.map((type) => (typeof type === 'string' ? type : type.value));
    }),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => ({
    async load(force = false): Promise<void> {
      if (store.lookups() !== null && !force) {
        return;
      }
      patchState(store, { loading: true, error: null });
      const result = await attempt(api.getLookups());
      patchState(store, {
        lookups: result.data ?? store.lookups(),
        loading: false,
        error: result.outcome.errorKey,
      });
    },
  })),
);

import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TpDictionary, TpPageMeta, TpRun, TpRunFilters, TransferPricingApiService } from '@core';
import { tpFailureOf } from './transfer-pricing.util';

export interface RunsState {
  rows: TpRun[];
  meta: TpPageMeta | null;
  filters: TpRunFilters;
  dictionary: TpDictionary | null;
  loading: boolean;
  error: string | null;
}

const initialState: RunsState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  dictionary: null,
  loading: false,
  error: null,
};

/** The allocation runs of the provider: list with status, fiscal year and type filters. */
export const RunsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listRuns(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await tpFailureOf(error)).errorKey });
        }
      }
    };

    return {
      load,
      async init(): Promise<void> {
        try {
          const dictionary = await firstValueFrom(api.getDictionary());
          patchState(store, { dictionary: dictionary.data });
        } catch (error) {
          patchState(store, { error: (await tpFailureOf(error)).errorKey });
        }
        await load();
      },
      async setFilters(change: Partial<TpRunFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

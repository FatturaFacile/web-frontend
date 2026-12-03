import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpBenchmark,
  TpBenchmarkFilters,
  TpBenchmarkPayload,
  TpDictionary,
  TpPageMeta,
  TransferPricingApiService,
} from '@core';
import { TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface BenchmarksState {
  rows: TpBenchmark[];
  meta: TpPageMeta | null;
  filters: TpBenchmarkFilters;
  dictionary: TpDictionary | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: BenchmarksState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  dictionary: null,
  loading: false,
  saving: false,
  error: null,
};

/** OECD arm's length benchmark corridors (interquartile range studies): list with filters and CRUD of the tenant studies. */
export const BenchmarksStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    let sequence = 0;

    const fail = async (error: unknown): Promise<TpOutcome> => {
      const outcome = await tpFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listBenchmarks(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false });
          await fail(error);
        }
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<TpOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await load();
        return TP_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      load,
      async init(): Promise<void> {
        try {
          const dictionary = await firstValueFrom(api.getDictionary());
          patchState(store, { dictionary: dictionary.data });
        } catch (error) {
          await fail(error);
        }
        await load();
      },
      async setFilters(change: Partial<TpBenchmarkFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      save(id: string | null, payload: TpBenchmarkPayload): Promise<TpOutcome> {
        return write(() =>
          firstValueFrom(
            id === null ? api.createBenchmark(payload) : api.updateBenchmark(id, payload),
          ),
        );
      },
      remove(id: string): Promise<TpOutcome> {
        return write(() => firstValueFrom(api.deleteBenchmark(id)));
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

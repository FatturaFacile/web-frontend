import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DebtLeasingApiService,
  DlListFilters,
  DlPageMeta,
  DlReferenceRate,
  DlReferenceRateInput,
  DlReferenceRatesResult,
} from '@core';
import { DL_OK, DlOutcome, failureOf } from './debt-leasing.util';

export interface ReferenceRatesState {
  rates: DlReferenceRate[];
  meta: DlPageMeta | null;
  filters: DlListFilters;
  /** Answer of the last bulk save: how many fixings were saved and how many floating loans were recalculated. */
  lastResult: DlReferenceRatesResult | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** Benchmark fixings (SARON, EURIBOR 3M / 6M, TEGM): list and bulk entry that recalculates the floating loans. */
export const ReferenceRatesStore = signalStore(
  withState<ReferenceRatesState>({
    rates: [],
    meta: null,
    filters: {},
    lastResult: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(DebtLeasingApiService)) => {
    const load = async (filters?: DlListFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listReferenceRates(active));
        patchState(store, { rates: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      save: async (rates: DlReferenceRateInput[]): Promise<DlOutcome> => {
        patchState(store, { saving: true, lastResult: null });
        try {
          const response = await firstValueFrom(api.saveReferenceRates(rates));
          patchState(store, { saving: false, lastResult: response.data });
          await load();
          return DL_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return failureOf(error);
        }
      },
      remove: async (id: string): Promise<DlOutcome> => {
        patchState(store, { saving: true });
        try {
          await firstValueFrom(api.deleteReferenceRate(id));
          patchState(store, { saving: false });
          await load();
          return DL_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return failureOf(error);
        }
      },
    };
  }),
);

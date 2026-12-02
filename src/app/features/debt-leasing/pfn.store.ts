import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { DebtLeasingApiService, DlAlert, DlPfn, DlPfnFilters } from '@core';
import { compositionShares, failureOf, ladderBars } from './debt-leasing.util';

export interface PfnState {
  pfn: DlPfn | null;
  filters: DlPfnFilters;
  alerts: DlAlert[];
  loading: boolean;
  error: string | null;
}

/** The net financial position (PFN) dashboard: gross debt, maturity ladder, composition and the open guarantee alerts. */
export const PfnStore = signalStore(
  withState<PfnState>({ pfn: null, filters: {}, alerts: [], loading: false, error: null }),
  withComputed((store) => ({
    ladder: computed(() => ladderBars(store.pfn()?.maturity_ladder ?? [])),
    composition: computed(() => {
      const pfn = store.pfn();
      return pfn === null ? [] : compositionShares(pfn.composition);
    }),
    criticalAlerts: computed(() => store.alerts().filter((alert) => alert.severity === 'critical')),
    hasUnconverted: computed(() => (store.pfn()?.unconverted_currencies.length ?? 0) > 0),
  })),
  withMethods((store, api = inject(DebtLeasingApiService)) => {
    const load = async (filters?: DlPfnFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const [pfn, alerts] = await Promise.all([
          firstValueFrom(api.getPfn(active)),
          firstValueFrom(api.listAlerts()).catch(() => null),
        ]);
        patchState(store, {
          pfn: pfn.data,
          alerts: alerts?.data ?? [],
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return { load };
  }),
);

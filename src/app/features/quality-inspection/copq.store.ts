import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { QiCopqAnalytics, QiCopqQuery, QualityInspectionApiService } from '@core';
import { failureOf } from './quality-inspection.util';

export interface CopqState {
  analytics: QiCopqAnalytics | null;
  query: QiCopqQuery;
  loading: boolean;
  error: string | null;
}

/** The COPQ dashboard: the cost of poor quality, the NCR and 8D counts and the first pass yield of a period. */
export const CopqStore = signalStore(
  withState<CopqState>({ analytics: null, query: {}, loading: false, error: null }),
  withComputed((store) => ({
    /** The four cost buckets in display order. */
    breakdown: computed(() => {
      const breakdown = store.analytics()?.breakdown;

      return breakdown
        ? [
            { key: 'scrap', value: breakdown.scrap },
            { key: 'rework', value: breakdown.rework },
            { key: 'administrative', value: breakdown.administrative },
            { key: 'return', value: breakdown.return },
          ]
        : [];
    }),
  })),
  withMethods((store, api = inject(QualityInspectionApiService)) => ({
    async load(query?: QiCopqQuery): Promise<void> {
      const active = query ?? store.query();
      patchState(store, { query: active, loading: true, error: null });
      try {
        patchState(store, {
          analytics: (await firstValueFrom(api.getCopqAnalytics(active))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
  })),
);

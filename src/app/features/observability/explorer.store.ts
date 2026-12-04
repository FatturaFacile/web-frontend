import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ObservabilityOpsApiService } from '../../core/api/observability-ops-api.service';
import { OpsExplorerFilters, OpsExplorerResult } from '../../core/models/observability-ops.model';
import { failureKey } from './observability.util';

export interface ExplorerState {
  filters: OpsExplorerFilters;
  result: OpsExplorerResult | null;
  loading: boolean;
  error: string | null;
}

const hasCriterion = (filters: OpsExplorerFilters): boolean =>
  Object.values(filters).some((value) => value !== undefined && value !== null && `${value}`.trim() !== '');

/** Distributed trace and log explorer: sampled requests, slow queries and structured log lines found by correlation id, trace id, tenant, status or time frame. */
export const ExplorerStore = signalStore(
  withState<ExplorerState>({ filters: {}, result: null, loading: false, error: null }),
  withComputed((store) => ({
    requests: computed(() => store.result()?.requests ?? []),
    queries: computed(() => store.result()?.queries ?? []),
    logs: computed(() => store.result()?.logs ?? []),
    searched: computed(() => store.result() !== null),
    isEmpty: computed(() => {
      const result = store.result();
      return result !== null && result.requests.length === 0 && result.queries.length === 0 && result.logs.length === 0;
    }),
    failedRequests: computed(() => (store.result()?.requests ?? []).filter((request) => request.status_code >= 500).length),
  })),
  withMethods((store, api = inject(ObservabilityOpsApiService)) => ({
    search: async (filters: OpsExplorerFilters): Promise<void> => {
      const cleaned = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== undefined && value !== null && `${value}`.trim() !== ''),
      ) as OpsExplorerFilters;

      if (!hasCriterion(cleaned)) {
        patchState(store, { filters: {}, result: null, error: null });
        return;
      }

      patchState(store, { filters: cleaned, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.explore(cleaned));
        patchState(store, { result: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, result: null, error: failureKey(error) });
      }
    },
    reset: (): void => patchState(store, { filters: {}, result: null, error: null, loading: false }),
  })),
);

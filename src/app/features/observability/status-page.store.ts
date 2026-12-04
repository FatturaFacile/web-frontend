import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ObservabilityOpsApiService } from '../../core/api/observability-ops-api.service';
import { OpsStatusPage } from '../../core/models/observability-ops.model';

export const STATUS_PAGE_POLL_MS = 60_000;

export interface StatusPageState {
  page: OpsStatusPage | null;
  loading: boolean;
  error: boolean;
}

/** The public status page: components, uptime history, SLO standing, published incidents and maintenance. Refreshes every minute. */
export const StatusPageStore = signalStore(
  withState<StatusPageState>({ page: null, loading: false, error: false }),
  withComputed((store) => ({
    overall: computed(() => store.page()?.overall_status ?? 'operational'),
    components: computed(() => store.page()?.components ?? []),
    activeIncidents: computed(() => store.page()?.incidents.active ?? []),
    recentIncidents: computed(() => store.page()?.incidents.recent ?? []),
    activeMaintenance: computed(() => store.page()?.maintenance.active ?? []),
    upcomingMaintenance: computed(() => store.page()?.maintenance.upcoming ?? []),
    loaded: computed(() => store.page() !== null),
  })),
  withMethods((store, api = inject(ObservabilityOpsApiService)) => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const load = async (): Promise<void> => {
      patchState(store, { loading: store.page() === null });
      try {
        const response = await firstValueFrom(api.publicStatus());
        patchState(store, { page: response.data, loading: false, error: false });
      } catch {
        // Keep the last good page on screen when a refresh fails.
        patchState(store, { loading: false, error: true });
      }
    };

    return {
      load,
      startPolling: (intervalMs = STATUS_PAGE_POLL_MS): void => {
        if (timer === null) {
          timer = setInterval(() => void load(), intervalMs);
        }
      },
      stopPolling: (): void => {
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
      },
    };
  }),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);

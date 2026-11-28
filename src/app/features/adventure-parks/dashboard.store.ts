import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { AdventureParksApiService, ApDashboard, ApPpeAlerts } from '@core';
import { failureOf, todayParam } from './adventure-parks.util';

export interface DashboardState {
  date: string;
  dashboard: ApDashboard | null;
  alerts: ApPpeAlerts | null;
  loading: boolean;
  /** Translation key of the failure of the last load. */
  error: string | null;
}

/** The operations dashboard: the slot capacity matrix of a day, the visitors on the course and the compliance alerts. */
export const DashboardStore = signalStore(
  withState<DashboardState>({
    date: todayParam(),
    dashboard: null,
    alerts: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(AdventureParksApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const [dashboard, alerts] = await Promise.all([
          firstValueFrom(api.getDashboard(store.date())),
          firstValueFrom(api.getPpeAlerts()),
        ]);
        if (ticket === sequence) {
          patchState(store, { dashboard: dashboard.data, alerts: alerts.data, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: failureOf(error).errorKey });
        }
      }
    };

    return {
      load,
      async setDate(date: string): Promise<void> {
        patchState(store, { date });
        await load();
      },
    };
  }),
);

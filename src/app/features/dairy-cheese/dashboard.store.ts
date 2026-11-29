import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { DairyCheeseApiService, DairyDashboard } from '@core';
import { attempt } from './dairy-cheese.http';
import { today } from './dairy-cheese.util';

export interface DashboardState {
  data: DairyDashboard | null;
  date: string;
  loading: boolean;
  error: string | null;
}

/** The dairy dashboard: intake KPIs, the 30 day quality trend, the cellar occupancy, the care tasks and the filing deadlines. */
export const DashboardStore = signalStore(
  withState<DashboardState>({ data: null, date: today(), loading: false, error: null }),
  withComputed(({ data }) => ({
    kpis: computed(() => data()?.kpis ?? null),
    trends: computed(() => data()?.trends ?? []),
    upcomingCare: computed(() => data()?.upcoming_care ?? []),
    deadlines: computed(() => data()?.filing_deadlines ?? []),
    /** Largest daily volume of the trend, the scale of the intake bars. */
    maxLiters: computed(() =>
      Math.max(0, ...(data()?.trends ?? []).map((point) => Number(point.liters) || 0)),
    ),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => {
    let sequence = 0;

    return {
      async load(date?: string): Promise<void> {
        const ticket = ++sequence;
        const day = date ?? store.date();
        patchState(store, { loading: true, error: null, date: day });
        const result = await attempt(api.getDashboard(day));
        if (ticket === sequence) {
          patchState(store, {
            data: result.data ?? store.data(),
            loading: false,
            error: result.outcome.errorKey,
          });
        }
      },
    };
  }),
);

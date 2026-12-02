import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { CiDashboard, CorporateInsuranceApiService } from '@core';
import { failureOf } from './corporate-insurance.util';

export interface DashboardState {
  data: CiDashboard | null;
  loading: boolean;
  error: string | null;
}

const initialState: DashboardState = { data: null, loading: false, error: null };

/** The insurance dashboard: premiums, deadlines, uninsured assets and the open claims reserve. */
export const DashboardStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getDashboard());
        patchState(store, { data: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    },
    clearError(): void {
      patchState(store, { error: null });
    },
  })),
);

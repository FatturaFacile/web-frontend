import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpIndicator,
  TpIndicatorResult,
  TpMonitor,
  TpMonitorFilters,
  TpRunDetail,
  TransferPricingApiService,
} from '@core';
import { dateParam, TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface MonitorState {
  monitor: TpMonitor | null;
  filters: TpMonitorFilters;
  calculator: TpIndicatorResult | null;
  createdRun: TpRunDetail | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: MonitorState = {
  monitor: null,
  filters: {
    fiscal_year: new Date().getFullYear(),
    as_of: dateParam(new Date()),
    buffer_pct: null,
  },
  calculator: null,
  createdRun: null,
  loading: false,
  saving: false,
  error: null,
};

/** The OECD arm's length corridor monitor and the year-end adjustment calculator and trigger. */
export const MonitorStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    const fail = async (error: unknown): Promise<TpOutcome> => {
      const outcome = await tpFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getMonitor(store.filters()));
        patchState(store, { monitor: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false });
        await fail(error);
      }
    };

    return {
      load,
      async setFilters(change: Partial<TpMonitorFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), ...change } });
        await load();
      },
      /** Year-end adjustment to the median for an agreement and indicator (nothing is created). */
      async calculate(agreementId: string, indicator: TpIndicator): Promise<TpOutcome> {
        patchState(store, { saving: true, error: null, createdRun: null });
        try {
          const response = await firstValueFrom(
            api.previewYearEnd(agreementId, {
              fiscal_year: store.filters().fiscal_year ?? new Date().getFullYear(),
              indicator,
            }),
          );
          patchState(store, { calculator: response.data, saving: false });
          return TP_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return fail(error);
        }
      },
      /** One-click generation of the YEAR_END_ADJUSTMENT run (status SIMULATED). */
      async generate(
        agreementId: string,
        indicator: TpIndicator,
        notes: string | null,
      ): Promise<TpOutcome> {
        patchState(store, { saving: true, error: null });
        try {
          const response = await firstValueFrom(
            api.createYearEnd(agreementId, {
              fiscal_year: store.filters().fiscal_year ?? new Date().getFullYear(),
              indicator,
              notes,
            }),
          );
          patchState(store, { createdRun: response.data, saving: false });
          return TP_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return fail(error);
        }
      },
      closeCalculator(): void {
        patchState(store, { calculator: null });
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ObservabilityOpsApiService } from '../../core/api/observability-ops-api.service';
import { OpsGoldenSignals, OpsSloInput, OpsSloReport } from '../../core/models/observability-ops.model';
import { failureKey } from './observability.util';

export const SIGNALS_POLL_MS = 30_000;
export const SIGNALS_WINDOWS = [15, 60, 360, 1440] as const;

export interface SignalsState {
  signals: OpsGoldenSignals | null;
  slo: OpsSloReport[];
  windowMinutes: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
  polling: boolean;
}

/** Golden signals dashboard (latency, traffic, errors, saturation) with polling, and the SLO / error budget report. */
export const SignalsStore = signalStore(
  withState<SignalsState>({
    signals: null,
    slo: [],
    windowMinutes: 60,
    loading: false,
    saving: false,
    error: null,
    polling: false,
  }),
  withComputed((store) => ({
    hasData: computed(() => store.signals()?.has_data ?? false),
    current: computed(() => store.signals()?.current ?? null),
    series: computed(() => store.signals()?.series ?? []),
    openIncidents: computed(() => store.signals()?.open_incidents ?? { info: 0, warning: 0, critical: 0 }),
    breachedSlos: computed(() => store.slo().filter((report) => report.status === 'breached').length),
    atRiskSlos: computed(() => store.slo().filter((report) => report.status === 'at_risk').length),
  })),
  withMethods((store, api = inject(ObservabilityOpsApiService)) => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const loadSignals = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.goldenSignals(store.windowMinutes()));
        patchState(store, { signals: response.data, error: null });
      } catch (error) {
        patchState(store, { error: failureKey(error) });
      }
    };

    const loadSlo = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.sloReport());
        patchState(store, { slo: response.data });
      } catch (error) {
        patchState(store, { error: failureKey(error) });
      }
    };

    return {
      loadAll: async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        await Promise.all([loadSignals(), loadSlo()]);
        patchState(store, { loading: false });
      },
      refreshSignals: loadSignals,
      setWindow: async (minutes: number): Promise<void> => {
        patchState(store, { windowMinutes: minutes, loading: true });
        await loadSignals();
        patchState(store, { loading: false });
      },
      saveSlo: async (component: string, input: OpsSloInput): Promise<boolean> => {
        patchState(store, { saving: true, error: null });
        try {
          const response = await firstValueFrom(api.saveSlo(component, input));
          patchState(store, {
            saving: false,
            slo: store.slo().map((report) => (report.component === component ? response.data : report)),
          });
          return true;
        } catch (error) {
          patchState(store, { saving: false, error: failureKey(error) });
          return false;
        }
      },
      startPolling: (intervalMs = SIGNALS_POLL_MS): void => {
        if (timer !== null) {
          return;
        }
        patchState(store, { polling: true });
        timer = setInterval(() => void loadSignals(), intervalMs);
      },
      stopPolling: (): void => {
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        patchState(store, { polling: false });
      },
    };
  }),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);

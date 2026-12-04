import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { DockSchedulingApiService, DockSettings } from '@core';
import { DockProblem, problemOf } from './dock-scheduling.util';

export interface DockSettingsState {
  settings: DockSettings | null;
  loading: boolean;
  saving: boolean;
  error: DockProblem | null;
}

/** Tenant settings of the module (grace period, late arrival tolerance, carrier booking link lifetime). */
export const DockSettingsStore = signalStore(
  withState<DockSettingsState>({ settings: null, loading: false, saving: false, error: null }),
  withMethods((store, api = inject(DockSchedulingApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          settings: (await firstValueFrom(api.getSettings())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: async (payload: DockSettings): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        patchState(store, {
          settings: (await firstValueFrom(api.saveSettings(payload))).data,
          saving: false,
        });
        return true;
      } catch (error) {
        patchState(store, { saving: false, error: problemOf(error) });
        return false;
      }
    },
  })),
);

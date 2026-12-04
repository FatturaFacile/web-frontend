import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OaiConnectionTest,
  OaiDashboard,
  OaiMeta,
  OaiSettings,
  OaiSettingsPayload,
  OpenApiInvoiceApiService,
} from '@core';
import { OAI_OK, OaiOutcome, failureOf } from './openapi-invoice.util';

export interface OaiSettingsState {
  settings: OaiSettings | null;
  meta: OaiMeta | null;
  dashboard: OaiDashboard | null;
  connection: OaiConnectionTest['result'] | null;
  loading: boolean;
  saving: boolean;
  testing: boolean;
  error: string | null;
}

/** Connection settings, reference data, dashboard counters and the connection diagnostics. */
export const OaiSettingsStore = signalStore(
  withState<OaiSettingsState>({
    settings: null,
    meta: null,
    dashboard: null,
    connection: null,
    loading: false,
    saving: false,
    testing: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [settings, meta] = await Promise.all([
          firstValueFrom(api.getSettings()),
          firstValueFrom(api.getMeta()),
        ]);
        patchState(store, { settings: settings.data, meta: meta.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    loadDashboard: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [settings, dashboard] = await Promise.all([
          firstValueFrom(api.getSettings()),
          firstValueFrom(api.getDashboard()),
        ]);
        patchState(store, { settings: settings.data, dashboard: dashboard.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    save: async (payload: OaiSettingsPayload): Promise<OaiOutcome> => {
      patchState(store, { saving: true });
      try {
        const response = await firstValueFrom(api.saveSettings(payload));
        patchState(store, { settings: response.data, saving: false });
        return OAI_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return failureOf(error);
      }
    },
    testConnection: async (): Promise<OaiOutcome> => {
      patchState(store, { testing: true });
      try {
        const response = await firstValueFrom(api.testConnection());
        patchState(store, {
          settings: response.data.settings,
          connection: response.data.result,
          testing: false,
        });
        return OAI_OK;
      } catch (error) {
        patchState(store, { testing: false });
        return failureOf(error);
      }
    },
    rotateSecret: async (): Promise<OaiOutcome> => {
      try {
        patchState(store, { settings: (await firstValueFrom(api.rotateWebhookSecret())).data });
        return OAI_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
  })),
);

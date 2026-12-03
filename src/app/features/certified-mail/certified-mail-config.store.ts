import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CertifiedMailAccount,
  CertifiedMailAccountPayload,
  CertifiedMailApiService,
  CertifiedMailConnectionResult,
  CertifiedMailPreset,
  CertifiedMailSyncResult,
  CertifiedMailTemplate,
  CertifiedMailTemplatePayload,
} from '@core';
import { apiErrorMessage } from './certified-mail.util';

export interface CertifiedMailConfigState {
  accounts: CertifiedMailAccount[];
  presets: CertifiedMailPreset[];
  templates: CertifiedMailTemplate[];
  loading: boolean;
  saving: boolean;
  /** Account whose connection test or sync is running. */
  busyId: string | null;
  error: string | null;
}

const initialState: CertifiedMailConfigState = {
  accounts: [],
  presets: [],
  templates: [],
  loading: false,
  saving: false,
  busyId: null,
  error: null,
};

export interface CertifiedMailConfigOutcome<T = null> {
  ok: boolean;
  /** Message of the failure: a translation key or the API text. */
  error: string | null;
  data: T | null;
}

function done<T>(data: T | null = null): CertifiedMailConfigOutcome<T> {
  return { ok: true, error: null, data };
}

function failed<T>(error: unknown): CertifiedMailConfigOutcome<T> {
  return { ok: false, error: apiErrorMessage(error) ?? 'certifiedMail.error.generic', data: null };
}

/** Mailbox accounts, provider presets and reply templates of the certified mail gateway. */
export const CertifiedMailConfigStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CertifiedMailApiService)) => {
    const loadAccounts = async (): Promise<void> => {
      patchState(store, { accounts: (await firstValueFrom(api.listAccounts())).data });
    };

    const loadTemplates = async (): Promise<void> => {
      patchState(store, { templates: (await firstValueFrom(api.listTemplates())).data });
    };

    const write = async <T>(
      task: () => Promise<T>,
      reload: () => Promise<void>,
    ): Promise<CertifiedMailConfigOutcome<T>> => {
      patchState(store, { saving: true });
      try {
        const data = await task();
        await reload();
        patchState(store, { saving: false });

        return done(data);
      } catch (error) {
        patchState(store, { saving: false });

        return failed(error);
      }
    };

    return {
      async loadAccounts(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const [presets] = await Promise.all([firstValueFrom(api.getPresets()), loadAccounts()]);
          patchState(store, { presets: presets.data, loading: false });
        } catch (error) {
          patchState(store, {
            loading: false,
            error: apiErrorMessage(error) ?? 'certifiedMail.error.load',
          });
        }
      },

      async loadTemplates(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          await loadTemplates();
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, {
            loading: false,
            error: apiErrorMessage(error) ?? 'certifiedMail.error.load',
          });
        }
      },

      saveAccount: (id: string | null, payload: CertifiedMailAccountPayload) =>
        write(
          async () =>
            (
              await firstValueFrom(
                id === null ? api.createAccount(payload) : api.updateAccount(id, payload),
              )
            ).data,
          loadAccounts,
        ),

      deleteAccount: (id: string) =>
        write(() => firstValueFrom(api.deleteAccount(id)), loadAccounts),

      async testConnection(
        id: string,
      ): Promise<CertifiedMailConfigOutcome<CertifiedMailConnectionResult>> {
        patchState(store, { busyId: id });
        try {
          const result = (await firstValueFrom(api.testConnection(id))).data;
          await loadAccounts();
          patchState(store, { busyId: null });

          return done(result);
        } catch (error) {
          patchState(store, { busyId: null });

          return failed(error);
        }
      },

      async syncAccount(id: string): Promise<CertifiedMailConfigOutcome<CertifiedMailSyncResult>> {
        patchState(store, { busyId: id });
        try {
          const result = (await firstValueFrom(api.syncAccount(id))).data;
          await loadAccounts();
          patchState(store, { busyId: null });

          return done(result);
        } catch (error) {
          patchState(store, { busyId: null });

          return failed(error);
        }
      },

      saveTemplate: (id: string | null, payload: CertifiedMailTemplatePayload) =>
        write(
          async () =>
            (
              await firstValueFrom(
                id === null ? api.createTemplate(payload) : api.updateTemplate(id, payload),
              )
            ).data,
          loadTemplates,
        ),

      deleteTemplate: (id: string) =>
        write(() => firstValueFrom(api.deleteTemplate(id)), loadTemplates),
    };
  }),
);

import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OaiAnnuairePayload,
  OaiConfigurableCountry,
  OaiConfiguration,
  OaiConfigurationChanges,
  OaiConfigurationPayload,
  OpenApiInvoiceApiService,
} from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiConfigurationsState {
  configurations: OaiConfiguration[];
  country: OaiConfigurableCountry | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Company configurations registered at OpenAPI.com (IT / FR / DE / BE), with callbacks, Italian stores and the French Annuaire. */
export const OaiConfigurationsStore = signalStore(
  withState<OaiConfigurationsState>({
    configurations: [],
    country: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const replace = (configuration: OaiConfiguration): void =>
      patchState(store, {
        configurations: store
          .configurations()
          .map((current) => (current.id === configuration.id ? configuration : current)),
      });

    const write = async (action: () => Promise<unknown>): Promise<OaiOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(action);
      patchState(store, { busy: false });
      return outcome;
    };

    const load = async (
      country: OaiConfigurableCountry | null = store.country(),
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, country });
      try {
        const response = await firstValueFrom(api.listConfigurations(country ?? undefined));
        patchState(store, { configurations: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      sync: async (): Promise<OaiOutcome> => {
        const outcome = await write(() =>
          firstValueFrom(api.syncConfigurations(store.country() ?? undefined)),
        );
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      create: async (payload: OaiConfigurationPayload): Promise<OaiOutcome> => {
        const outcome = await write(() => firstValueFrom(api.createConfiguration(payload)));
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      update: (id: string, changes: OaiConfigurationChanges): Promise<OaiOutcome> =>
        write(async () =>
          replace((await firstValueFrom(api.updateConfiguration(id, changes))).data),
        ),
      refresh: (id: string): Promise<OaiOutcome> =>
        write(async () => replace((await firstValueFrom(api.refreshConfiguration(id))).data)),
      remove: async (id: string): Promise<OaiOutcome> => {
        const outcome = await write(() => firstValueFrom(api.deleteConfiguration(id)));
        if (outcome.ok) {
          patchState(store, {
            configurations: store.configurations().filter((current) => current.id !== id),
          });
        }
        return outcome;
      },
      registerCallbacks: (id: string, events?: string[]): Promise<OaiOutcome> =>
        write(async () => replace((await firstValueFrom(api.registerCallbacks(id, events))).data)),
      setCashRegisters: (
        id: string,
        storeId: string,
        cashRegisters: { cr_id?: string; label: string }[],
      ): Promise<OaiOutcome> =>
        write(async () =>
          replace(
            (await firstValueFrom(api.updateStoreCashRegisters(id, storeId, cashRegisters))).data,
          ),
        ),
      renameCashRegister: (
        id: string,
        storeId: string,
        cashRegisterId: string,
        label: string,
      ): Promise<OaiOutcome> =>
        write(async () =>
          replace(
            (await firstValueFrom(api.updateCashRegister(id, storeId, cashRegisterId, label))).data,
          ),
        ),
      loadAnnuaire: async (id: string): Promise<Record<string, unknown> | null> => {
        try {
          return (await firstValueFrom(api.getAnnuaire(id))).data;
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
          return null;
        }
      },
      saveAnnuaire: (id: string, payload: OaiAnnuairePayload): Promise<OaiOutcome> =>
        write(async () => {
          await firstValueFrom(api.updateAnnuaire(id, payload));
          replace((await firstValueFrom(api.refreshConfiguration(id))).data);
        }),
      removeAnnuaire: (id: string): Promise<OaiOutcome> =>
        write(async () => {
          await firstValueFrom(api.deleteAnnuaire(id));
          replace((await firstValueFrom(api.refreshConfiguration(id))).data);
        }),
    };
  }),
);

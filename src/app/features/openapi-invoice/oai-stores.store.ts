import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OaiCashier,
  OaiCashierPayload,
  OaiStoreActionPayload,
  OaiStoreEvent,
  OpenApiInvoiceApiService,
} from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiStoresState {
  cashiers: OaiCashier[];
  events: OaiStoreEvent[];
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Cashiers (IT-cashiers), store lifecycle actions (IT-store) and the journal of store events (IT-store-events). */
export const OaiStoresStore = signalStore(
  withState<OaiStoresState>({
    cashiers: [],
    events: [],
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const load = async (storeId?: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [cashiers, events] = await Promise.all([
          firstValueFrom(api.listCashiers()),
          firstValueFrom(api.listStoreEvents(storeId)),
        ]);
        patchState(store, { cashiers: cashiers.data, events: events.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const write = async (action: () => Promise<unknown>): Promise<OaiOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(action);
      patchState(store, { busy: false });
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      syncCashiers: (): Promise<OaiOutcome> => write(() => firstValueFrom(api.syncCashiers())),
      syncEvents: (): Promise<OaiOutcome> => write(() => firstValueFrom(api.syncStoreEvents())),
      createCashier: (payload: OaiCashierPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.createCashier(payload))),
      refreshCashier: (id: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.refreshCashier(id))),
      deleteCashier: (id: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.deleteCashier(id))),
      discardStore: (storeId: string, reason?: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.discardStore(storeId, reason))),
      activateStore: (storeId: string, years?: number): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.activateStore(storeId, years))),
      runAction: (
        storeId: string,
        action: string,
        payload: OaiStoreActionPayload,
      ): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.runStoreAction(storeId, action, payload))),
    };
  }),
);

import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  EbillHubBiller,
  EbillHubBillerPayload,
  EbillHubDictionary,
  EbillHubDispatchPayload,
  EbillHubLookupPayload,
  EbillHubSubscription,
  EbillHubTransmission,
  EbillHubTransmissionFilters,
  PagoPaBoard,
  PagoPaBoardFilters,
  PagoPaConfig,
  PagoPaConfigPayload,
  PagoPaDebtPositionPayload,
  PagoPaDictionary,
  PagoPaEbillApiService,
  PagoPaPayloadImport,
  PagoPaPublishResult,
  PeConnectionTest,
  PePageMeta,
} from '@core';
import { attempt, failureOf, PE_OK, PeOutcome } from './pagopa-ebill.util';

// --- Lookups ---

export interface PagoPaLookupState {
  dictionary: PagoPaDictionary | null;
  loaded: boolean;
}

/** Catalogs of the PagoPA dictionary (enumerations, companies), loaded once. */
export const PagoPaLookupStore = signalStore(
  { providedIn: 'root' },
  withState<PagoPaLookupState>({ dictionary: null, loaded: false }),
  withMethods((store, api = inject(PagoPaEbillApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const response = await firstValueFrom(api.getPagoPaDictionary());
        patchState(store, { dictionary: response.data, loaded: true });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

export interface EbillLookupState {
  dictionary: EbillHubDictionary | null;
  loaded: boolean;
}

/** Catalogs of the eBill hub dictionary (networks, fallbacks, statuses, companies), loaded once. */
export const EbillHubLookupStore = signalStore(
  { providedIn: 'root' },
  withState<EbillLookupState>({ dictionary: null, loaded: false }),
  withMethods((store, api = inject(PagoPaEbillApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const response = await firstValueFrom(api.getEbillDictionary());
        patchState(store, { dictionary: response.data, loaded: true });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- Reconciliation board ---

export interface PagoPaBoardState {
  board: PagoPaBoard | null;
  filters: PagoPaBoardFilters;
  loading: boolean;
  working: boolean;
  error: PeOutcome | null;
  lastPublish: PagoPaPublishResult | null;
}

/** The 3-column cockpit: notices, receipts and flows, treasury credits and the links the API computed between them. */
export const PagoPaBoardStore = signalStore(
  withState<PagoPaBoardState>({
    board: null,
    filters: {},
    loading: false,
    working: false,
    error: null,
    lastPublish: null,
  }),
  withMethods((store, api = inject(PagoPaEbillApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getBoard(store.filters()));
        patchState(store, { board: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    /** Runs a write, then refreshes the board so the links and the summary stay true. */
    const write = async (work: () => Promise<unknown>): Promise<PeOutcome> => {
      patchState(store, { working: true });
      const outcome = await attempt(work);
      patchState(store, { working: false });
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      setFilters: async (filters: PagoPaBoardFilters): Promise<void> => {
        patchState(store, { filters });
        await load();
      },
      createNotice: (payload: PagoPaDebtPositionPayload): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.createDebtPosition(payload))),
      publish: (
        configId: string,
        ids: string[],
        notifyAppIo: boolean,
      ): Promise<PeOutcome> =>
        write(async () => {
          const response = await firstValueFrom(
            api.publishBatch({ config_id: configId, ids, notify_app_io: notifyAppIo }),
          );
          patchState(store, { lastPublish: response.data });
        }),
      cancel: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.cancelDebtPosition(id))),
      notifyAppIo: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.notifyAppIo(id))),
      ingestReceipt: (payload: PagoPaPayloadImport): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.ingestReceipt(payload))),
      importFlow: (payload: PagoPaPayloadImport): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.importFlow(payload))),
      reconcileFlow: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.reconcileFlow(id))),
      reconcileManually: (flowId: string, lineId: string): Promise<PeOutcome> =>
        write(() =>
          firstValueFrom(api.reconcileManually({ fdr_flow_id: flowId, bank_statement_line_id: lineId })),
        ),
      /** The PDF of a notice, or the refusal of the API. */
      notice: async (id: string): Promise<{ outcome: PeOutcome; blob: Blob | null }> => {
        try {
          return { outcome: PE_OK, blob: await firstValueFrom(api.downloadNotice(id)) };
        } catch (error) {
          return { outcome: failureOf(error), blob: null };
        }
      },
      exportCsv: async (): Promise<{ outcome: PeOutcome; blob: Blob | null }> => {
        try {
          const blob = await firstValueFrom(api.exportDebtPositions(store.filters()));
          return { outcome: PE_OK, blob };
        } catch (error) {
          return { outcome: failureOf(error), blob: null };
        }
      },
    };
  }),
);

// --- Creditor institution configuration ---

export interface PagoPaConfigState {
  items: PagoPaConfig[];
  loading: boolean;
  working: boolean;
  error: PeOutcome | null;
  test: { id: string; result: PeConnectionTest } | null;
}

export const PagoPaConfigStore = signalStore(
  withState<PagoPaConfigState>({ items: [], loading: false, working: false, error: null, test: null }),
  withMethods((store, api = inject(PagoPaEbillApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listConfigs());
        patchState(store, { items: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    const write = async (work: () => Promise<unknown>): Promise<PeOutcome> => {
      patchState(store, { working: true });
      const outcome = await attempt(work);
      patchState(store, { working: false });
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      save: (payload: PagoPaConfigPayload, id: string | null): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.saveConfig(payload, id))),
      remove: (id: string): Promise<PeOutcome> => write(() => firstValueFrom(api.deleteConfig(id))),
      testConnection: async (id: string): Promise<PeOutcome> => {
        patchState(store, { working: true, test: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.testConfig(id));
          patchState(store, { test: { id, result: response.data } });
        });
        patchState(store, { working: false });
        return outcome;
      },
    };
  }),
);

// --- eBill hub ---

export interface EbillHubState {
  billers: EbillHubBiller[];
  transmissions: EbillHubTransmission[];
  transmissionMeta: PePageMeta | null;
  transmissionFilters: EbillHubTransmissionFilters;
  subscriptions: EbillHubSubscription[];
  lookupResult: EbillHubSubscription | null;
  loading: boolean;
  working: boolean;
  error: PeOutcome | null;
  test: { id: string; result: PeConnectionTest } | null;
}

export const EbillHubStore = signalStore(
  withState<EbillHubState>({
    billers: [],
    transmissions: [],
    transmissionMeta: null,
    transmissionFilters: {},
    subscriptions: [],
    lookupResult: null,
    loading: false,
    working: false,
    error: null,
    test: null,
  }),
  withMethods((store, api = inject(PagoPaEbillApiService)) => {
    const loadBillers = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listBillers());
        patchState(store, { billers: response.data });
      } catch (error) {
        patchState(store, { error: failureOf(error) });
      }
    };

    const loadTransmissions = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listTransmissions(store.transmissionFilters()));
        patchState(store, {
          transmissions: response.data,
          transmissionMeta: response.meta ?? null,
        });
      } catch (error) {
        patchState(store, { error: failureOf(error) });
      }
    };

    const loadSubscriptions = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listRecipients({}));
        patchState(store, { subscriptions: response.data });
      } catch (error) {
        patchState(store, { error: failureOf(error) });
      }
    };

    const loadAll = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      await Promise.all([loadBillers(), loadTransmissions(), loadSubscriptions()]);
      patchState(store, { loading: false });
    };

    const write = async (work: () => Promise<unknown>, refresh: () => Promise<void>): Promise<PeOutcome> => {
      patchState(store, { working: true });
      const outcome = await attempt(work);
      patchState(store, { working: false });
      if (outcome.ok) {
        await refresh();
      }
      return outcome;
    };

    return {
      loadAll,
      loadTransmissions,
      setTransmissionFilters: async (filters: EbillHubTransmissionFilters): Promise<void> => {
        patchState(store, { transmissionFilters: filters });
        await loadTransmissions();
      },
      saveBiller: (payload: EbillHubBillerPayload, id: string | null): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.saveBiller(payload, id)), loadBillers),
      removeBiller: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.deleteBiller(id)), loadBillers),
      testBiller: async (id: string): Promise<PeOutcome> => {
        patchState(store, { working: true, test: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.testBiller(id));
          patchState(store, { test: { id, result: response.data } });
        });
        patchState(store, { working: false });
        return outcome;
      },
      lookup: async (payload: EbillHubLookupPayload): Promise<PeOutcome> => {
        patchState(store, { working: true, lookupResult: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.lookupRecipient(payload));
          patchState(store, { lookupResult: response.data });
        });
        patchState(store, { working: false });
        if (outcome.ok) {
          await loadSubscriptions();
        }
        return outcome;
      },
      dispatch: (payload: EbillHubDispatchPayload): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.dispatch(payload)), loadTransmissions),
      triggerFallback: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.triggerFallback(id)), loadTransmissions),
      redispatch: (id: string): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.redispatch(id)), loadTransmissions),
      sync: (): Promise<PeOutcome> =>
        write(() => firstValueFrom(api.syncTransmissions()), loadTransmissions),
    };
  }),
);

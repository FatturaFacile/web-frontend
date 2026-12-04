import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OaiPageMeta,
  OaiQueueWindow,
  OaiReceipt,
  OaiReceiptFilters,
  OaiReceiptKind,
  OaiReceiptPayload,
  OaiReturnableItem,
  OaiReturnPayload,
  OpenApiInvoiceApiService,
} from '@core';
import { OaiOutcome, attempt, failureOf } from './openapi-invoice.util';

export interface OaiReceiptsState {
  kind: OaiReceiptKind;
  receipts: OaiReceipt[];
  meta: OaiPageMeta | null;
  filters: OaiReceiptFilters;
  returnable: OaiReturnableItem[];
  /** The 23:55-00:00 (Europe/Rome) window the API reported with the last write. */
  queueWindow: OaiQueueWindow | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

/** Receipts (IT-receipts) and e-receipts (IT-e-receipts): history, issue, return, void and returnable items. */
export const OaiReceiptsStore = signalStore(
  withState<OaiReceiptsState>({
    kind: 'receipt',
    receipts: [],
    meta: null,
    filters: {},
    returnable: [],
    queueWindow: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(OpenApiInvoiceApiService)) => {
    const load = async (
      kind: OaiReceiptKind = store.kind(),
      filters: OaiReceiptFilters = store.filters(),
    ): Promise<void> => {
      patchState(store, { loading: true, error: null, kind, filters });
      try {
        const response = await firstValueFrom(api.listReceipts(kind, filters));
        patchState(store, {
          receipts: response.data,
          meta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const write = async (
      action: () => Promise<{ meta?: OaiPageMeta } | undefined>,
    ): Promise<OaiOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(async () => {
        const response = await action();
        if (response?.meta?.queue_window) {
          patchState(store, { queueWindow: response.meta.queue_window });
        }
      });
      patchState(store, { busy: false });
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      create: (payload: OaiReceiptPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.createReceipt(store.kind(), payload))),
      sync: (): Promise<OaiOutcome> => write(() => firstValueFrom(api.syncReceipts(store.kind()))),
      refresh: (id: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.refreshReceipt(store.kind(), id))),
      returnItems: (id: string, payload: OaiReturnPayload): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.returnReceiptItems(store.kind(), id, payload))),
      voidReceipt: (id: string): Promise<OaiOutcome> =>
        write(() => firstValueFrom(api.voidReceipt(store.kind(), id))),
      loadReturnable: async (id: string): Promise<void> => {
        try {
          patchState(store, {
            returnable: (await firstValueFrom(api.getReturnableItems(store.kind(), id))).data,
          });
        } catch (error) {
          patchState(store, { returnable: [], error: failureOf(error).errorKey });
        }
      },
    };
  }),
);

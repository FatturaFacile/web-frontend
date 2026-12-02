import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  RcCenter,
  RcDictionary,
  RcPageMeta,
  RcTransfer,
  RcTransferFilters,
  RcTransferPayload,
  ResponsibilityCentersApiService,
} from '@core';
import { RC_OK, RcOutcome, rcFailureOf } from './responsibility-centers.util';

export interface TransfersState {
  rows: RcTransfer[];
  meta: RcPageMeta | null;
  filters: RcTransferFilters;
  centers: RcCenter[];
  dictionary: RcDictionary | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: TransfersState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  centers: [],
  dictionary: null,
  loading: false,
  saving: false,
  error: null,
};

/** Internal transfers between responsibility centers: list with filters, record and delete. */
export const TransfersStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ResponsibilityCentersApiService)) => {
    let sequence = 0;

    const fail = (error: unknown): RcOutcome => {
      const outcome = rcFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listTransfers(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false });
          fail(error);
        }
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<RcOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await load();
        return RC_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      load,
      async init(): Promise<void> {
        try {
          const [dictionary, centers] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(api.listCenters({ is_active: true, per_page: 100 })),
          ]);
          patchState(store, { dictionary: dictionary.data, centers: centers.data });
        } catch (error) {
          fail(error);
        }
        await load();
      },
      async setFilters(change: Partial<RcTransferFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      record(payload: RcTransferPayload): Promise<RcOutcome> {
        return write(() => firstValueFrom(api.createTransfer(payload)));
      },
      remove(id: string): Promise<RcOutcome> {
        return write(() => firstValueFrom(api.deleteTransfer(id)));
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import {
  DairyCheeseApiService,
  DairyCompleteBatchPayload,
  DairyCreateBatchPayload,
  DairyProcessBatchPayload,
  DairyVatBatch,
} from '@core';
import { attempt } from './dairy-cheese.http';
import { DairyOutcome } from './dairy-cheese.util';

export interface VatBatchesState {
  batches: DairyVatBatch[];
  /** The batch the production wizard works on. */
  current: DairyVatBatch | null;
  detail: DairyVatBatch | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** Vat batch production: the list of the batches and the state of the batch the wizard is working on. */
export const VatBatchesStore = signalStore(
  withState<VatBatchesState>({
    batches: [],
    current: null,
    detail: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed(({ batches }) => ({
    active: computed(() =>
      batches().filter((batch) => batch.status !== 'closed' && batch.status !== 'aging'),
    ),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      const result = await attempt(api.listVatBatches());
      patchState(store, {
        batches: result.data ?? store.batches(),
        loading: false,
        error: result.outcome.errorKey,
      });
    };

    /** Runs a step of the wizard; the answered batch becomes the current one and replaces its row in the list. */
    const step = async (
      call: () => ReturnType<typeof attempt<DairyVatBatch>>,
    ): Promise<DairyOutcome> => {
      patchState(store, { saving: true, error: null });
      const result = await call();
      if (result.data !== null) {
        const batch = result.data;
        const exists = store.batches().some((row) => row.id === batch.id);
        patchState(store, {
          current: batch,
          batches: exists
            ? store.batches().map((row) => (row.id === batch.id ? batch : row))
            : [batch, ...store.batches()],
        });
      }
      patchState(store, { saving: false, error: result.outcome.errorKey });
      return result.outcome;
    };

    return {
      load,
      startWizard(batch: DairyVatBatch | null): void {
        patchState(store, { current: batch, error: null });
      },
      async loadDetail(id: string): Promise<void> {
        const result = await attempt(api.getVatBatch(id));
        patchState(store, { detail: result.data, error: result.outcome.errorKey });
      },
      closeDetail(): void {
        patchState(store, { detail: null });
      },
      create(payload: DairyCreateBatchPayload): Promise<DairyOutcome> {
        return step(() => attempt(api.createVatBatch(payload)));
      },
      process(id: string, payload: DairyProcessBatchPayload): Promise<DairyOutcome> {
        return step(() => attempt(api.processVatBatch(id, payload)));
      },
      complete(id: string, payload: DairyCompleteBatchPayload): Promise<DairyOutcome> {
        return step(() => attempt(api.completeVatBatch(id, payload)));
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

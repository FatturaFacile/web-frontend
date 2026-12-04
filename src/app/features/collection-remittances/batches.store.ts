import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CollectionRemittancesApiService,
  CrBatch,
  CrBatchFilters,
  CrFileKind,
  CrPageMeta,
  CrSettleSummary,
} from '@core';
import { CR_OK, CrOutcome, failureOf, fileNameOf, saveBlob, todayParam } from './collection-remittances.util';

export interface BatchesState {
  rows: CrBatch[];
  meta: CrPageMeta | null;
  filters: CrBatchFilters;
  detail: CrBatch | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
}

const initialState: BatchesState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  detail: null,
  loading: false,
  busy: false,
  error: null,
};

/** The remittance batches: the list with its filters, the detail with the items and the lifecycle actions. */
export const BatchesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionRemittancesApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listBatches(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const act = async (call: () => Promise<unknown>, reloadDetail: string | null): Promise<CrOutcome> => {
      patchState(store, { busy: true, error: null });
      try {
        await call();
        if (reloadDetail !== null) {
          const detail = await firstValueFrom(api.getBatch(reloadDetail));
          patchState(store, { detail: detail.data });
        }
        patchState(store, { busy: false });
        await load();
        return CR_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { busy: false, error: outcome.errorKey });
        return outcome;
      }
    };

    return {
      load,
      async setFilters(change: Partial<CrBatchFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      async open(id: string): Promise<void> {
        patchState(store, { busy: true, error: null });
        try {
          const response = await firstValueFrom(api.getBatch(id));
          patchState(store, { detail: response.data, busy: false });
        } catch (error) {
          patchState(store, { busy: false, error: (await failureOf(error)).errorKey });
        }
      },
      closeDetail(): void {
        patchState(store, { detail: null });
      },
      submit(id: string): Promise<CrOutcome> {
        return act(() => firstValueFrom(api.submitBatch(id)), id);
      },
      generateFile(id: string): Promise<CrOutcome> {
        return act(() => firstValueFrom(api.generateBatchFile(id)), id);
      },
      recall(batchId: string, itemId: string): Promise<CrOutcome> {
        return act(() => firstValueFrom(api.recallItem(itemId)), batchId);
      },
      async settleMatured(): Promise<{ outcome: CrOutcome; summary: CrSettleSummary | null }> {
        let summary: CrSettleSummary | null = null;
        const outcome = await act(async () => {
          summary = (await firstValueFrom(api.settleMatured(todayParam()))).data;
        }, store.detail()?.id ?? null);
        return { outcome, summary };
      },
      async download(batch: CrBatch, kind: CrFileKind): Promise<CrOutcome> {
        patchState(store, { busy: true, error: null });
        try {
          const blob = await firstValueFrom(api.downloadBatchFile(batch.id, kind));
          saveBlob(blob, fileNameOf(batch.batch_number, kind, batch.file_name));
          patchState(store, { busy: false });
          return CR_OK;
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { busy: false, error: outcome.errorKey });
          return outcome;
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

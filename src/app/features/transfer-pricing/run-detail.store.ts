import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  TpCostClassification,
  TpLineFilters,
  TpPageMeta,
  TpRunDetail,
  TpRunLine,
  TransferPricingApiService,
} from '@core';
import { TP_OK, TpOutcome, tpFailureOf } from './transfer-pricing.util';

export interface RunDetailState {
  run: TpRunDetail | null;
  lines: TpRunLine[];
  meta: TpPageMeta | null;
  filters: TpLineFilters;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: RunDetailState = {
  run: null,
  lines: [],
  meta: null,
  filters: { page: 1, per_page: 25 },
  loading: false,
  saving: false,
  error: null,
};

/** One allocation run: header and waterfall, audit lines, mirrored invoices; reclassify, recalculate, approve and reverse. */
export const RunDetailStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(TransferPricingApiService)) => {
    const fail = async (error: unknown): Promise<TpOutcome> => {
      const outcome = await tpFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const loadLines = async (): Promise<void> => {
      const run = store.run();
      if (run === null) {
        return;
      }
      try {
        const response = await firstValueFrom(api.listRunLines(run.id, store.filters()));
        patchState(store, { lines: response.data, meta: response.meta });
      } catch (error) {
        await fail(error);
      }
    };

    const write = async (call: () => Promise<TpRunDetail>): Promise<TpOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        const run = await call();
        patchState(store, { run, saving: false });
        await loadLines();
        return TP_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      async load(id: string): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.getRun(id));
          patchState(store, { run: response.data, loading: false });
        } catch (error) {
          patchState(store, { loading: false });
          await fail(error);
          return;
        }
        await loadLines();
      },
      async setFilters(change: Partial<TpLineFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await loadLines();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await loadLines();
      },
      reclassify(
        sourceId: string,
        classification: TpCostClassification,
        note: string,
      ): Promise<TpOutcome> {
        const id = store.run()?.id ?? '';
        return write(
          async () =>
            (
              await firstValueFrom(
                api.reclassifyLine(id, { source_reference_id: sourceId, classification, note }),
              )
            ).data,
        );
      },
      recalculate(): Promise<TpOutcome> {
        const id = store.run()?.id ?? '';
        return write(async () => (await firstValueFrom(api.recalculateRun(id))).data);
      },
      approve(): Promise<TpOutcome> {
        const id = store.run()?.id ?? '';
        return write(async () => (await firstValueFrom(api.approveRun(id))).data);
      },
      reverse(reason: string): Promise<TpOutcome> {
        const id = store.run()?.id ?? '';
        return write(async () => (await firstValueFrom(api.reverseRun(id, reason))).data);
      },
      async generateDossier(): Promise<TpOutcome> {
        const run = store.run();
        if (run === null) {
          return fail(null);
        }
        patchState(store, { saving: true, error: null });
        try {
          const response = await firstValueFrom(api.generateRunDossier(run.id));
          patchState(store, { run: { ...run, dossier: response.data }, saving: false });
          return TP_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return fail(error);
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

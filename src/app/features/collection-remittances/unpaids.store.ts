import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CollectionRemittancesApiService,
  CrDictionary,
  CrPageMeta,
  CrProcessResult,
  CrProcessUnpaidPayload,
  CrReasonBreakdown,
  CrUnpaidFilters,
  CrUnpaidKpis,
  CrUnpaidReturn,
} from '@core';
import { CR_OK, CrOutcome, failureOf } from './collection-remittances.util';

export interface UnpaidsState {
  kpis: CrUnpaidKpis | null;
  reasons: CrReasonBreakdown[];
  rows: CrUnpaidReturn[];
  meta: CrPageMeta | null;
  filters: CrUnpaidFilters;
  dictionary: CrDictionary | null;
  preview: CrProcessResult | null;
  loading: boolean;
  processing: boolean;
  error: string | null;
}

const initialState: UnpaidsState = {
  kpis: null,
  reasons: [],
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  dictionary: null,
  preview: null,
  loading: false,
  processing: false,
  error: null,
};

/** The unpaid returns dashboard: KPIs, reason breakdown, the returns, the processing of a bank file (with preview) and the debit notes. */
export const UnpaidsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionRemittancesApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getUnpaidDashboard(store.filters()));
        if (ticket === sequence) {
          patchState(store, {
            kpis: response.data.kpis,
            reasons: response.data.reasons,
            rows: response.data.returns,
            meta: (response.meta as CrPageMeta | undefined) ?? null,
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const noteAction = async (call: () => Promise<unknown>): Promise<CrOutcome> => {
      try {
        await call();
        await load();
        return CR_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { error: outcome.errorKey });
        return outcome;
      }
    };

    return {
      load,
      async init(): Promise<void> {
        let dictError: string | null = null;
        try {
          patchState(store, { dictionary: (await firstValueFrom(api.getDictionary())).data });
        } catch (error) {
          dictError = (await failureOf(error)).errorKey;
          patchState(store, { error: dictError });
        }
        await load();
        if (dictError !== null && store.error() === null) {
          patchState(store, { error: dictError });
        }
      },
      async setFilters(change: Partial<CrUnpaidFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      /** With `preview` only the matches come back; the confirmed call (preview false) books the returns and refreshes the dashboard. */
      async process(payload: CrProcessUnpaidPayload): Promise<CrOutcome> {
        patchState(store, { processing: true, error: null });
        try {
          const response = await firstValueFrom(api.processUnpaids(payload));
          patchState(store, { processing: false, preview: payload.preview ? response.data : null });
          if (!payload.preview) {
            await load();
          }
          return CR_OK;
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { processing: false, error: outcome.errorKey });
          return outcome;
        }
      },
      clearPreview(): void {
        patchState(store, { preview: null });
      },
      issueNote(id: string): Promise<CrOutcome> {
        return noteAction(() => firstValueFrom(api.issuePenaltyNote(id)));
      },
      markNotePaid(id: string): Promise<CrOutcome> {
        return noteAction(() => firstValueFrom(api.markPenaltyNotePaid(id)));
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

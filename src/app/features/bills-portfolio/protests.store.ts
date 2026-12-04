import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  BillsPortfolioApiService,
  BpDashboard,
  BpDossier,
  BpDossierFilters,
  BpDossierUpdatePayload,
  BpEffect,
  BpReturnPayload,
  BpReturnPreview,
  TreasuryApiService,
} from '@core';
import { BP_OK, BpOutcome, failureOf } from './bills-portfolio.util';

/** Statuses of an effect that can still come back (recalled, unpaid or protested). */
const RETURNABLE_STATUSES =
  'GIRATO_A_FORNITORE,PRESENTATO_ALLO_SCONTO,PRESENTATO_AL_SBF,PRESENTATO_AL_DOPO_INCASSO,VERSATO_IN_BANCA,INSOLUTO,IN_PORTAFOGLIO,PROTESTATO';

export interface ProtestsState {
  banks: BankAccountResource[];
  dossiers: BpDossier[];
  total: number;
  page: number;
  pageSize: number;
  filters: BpDossierFilters;
  summary: BpDashboard['cases'] | null;
  candidates: BpEffect[];
  preview: BpReturnPreview | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ProtestsState = {
  banks: [],
  dossiers: [],
  total: 0,
  page: 1,
  pageSize: 20,
  filters: {},
  summary: null,
  candidates: [],
  preview: null,
  loading: false,
  saving: false,
  error: null,
};

/**
 * Recalls, unpaid returns and protests (Mod 229): the cases with their recovery status, and the guided resolution of an effect: the preview of the
 * Prima Nota, of the schedule reopening and of the credit block, then the registration with the protest fees (outside VAT, Art. 15 DPR 633/72) and the
 * default interest.
 */
export const ProtestsStore = signalStore(
  withState(initialState),
  withMethods(
    (store, api = inject(BillsPortfolioApiService), treasury = inject(TreasuryApiService)) => {
      const refresh = async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const [page, dashboard] = await Promise.all([
            firstValueFrom(
              api.listDossiers({
                ...store.filters(),
                page: store.page(),
                per_page: store.pageSize(),
              }),
            ),
            firstValueFrom(api.getDashboard()),
          ]);
          patchState(store, {
            dossiers: page.data,
            total: page.meta.total,
            summary: dashboard.data.cases,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      };

      const write = async <T>(
        call: () => Promise<T>,
      ): Promise<{ outcome: BpOutcome; result: T | null }> => {
        patchState(store, { saving: true, error: null });
        try {
          const result = await call();
          patchState(store, { saving: false });
          await refresh();
          return { outcome: BP_OK, result };
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { saving: false, error: outcome.errorKey });
          return { outcome, result: null };
        }
      };

      return {
        async init(): Promise<void> {
          try {
            const banks = await firstValueFrom(treasury.getBankAccounts());
            patchState(store, { banks: banks.data });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
          await refresh();
        },
        refresh,
        async setFilters(filters: BpDossierFilters): Promise<void> {
          patchState(store, { filters: { ...store.filters(), ...filters }, page: 1 });
          await refresh();
        },
        async setPage(page: number, pageSize: number): Promise<void> {
          patchState(store, { page, pageSize });
          await refresh();
        },
        /** The effects that can still be recalled, found unpaid or protested. */
        async loadCandidates(): Promise<void> {
          try {
            const page = await firstValueFrom(
              api.listEffects({ status: RETURNABLE_STATUSES, per_page: 200 }),
            );
            patchState(store, {
              candidates: page.data.filter((effect) =>
                effect.allowed_transitions.some((status) =>
                  ['RICHIAMATO', 'INSOLUTO', 'PROTESTATO'].includes(status),
                ),
              ),
            });
          } catch (error) {
            patchState(store, { candidates: [], error: (await failureOf(error)).errorKey });
          }
        },
        clearPreview(): void {
          patchState(store, { preview: null });
        },
        async previewReturn(effectId: string, payload: BpReturnPayload): Promise<BpOutcome> {
          try {
            patchState(store, {
              preview: (await firstValueFrom(api.previewReturn(effectId, payload))).data,
              error: null,
            });
            return BP_OK;
          } catch (error) {
            const outcome = await failureOf(error);
            patchState(store, { preview: null, error: outcome.errorKey });
            return outcome;
          }
        },
        async registerReturn(effectId: string, payload: BpReturnPayload): Promise<BpOutcome> {
          const { outcome } = await write(() =>
            firstValueFrom(api.registerReturn(effectId, payload)),
          );
          if (outcome.ok) {
            patchState(store, { preview: null });
          }
          return outcome;
        },
        async updateRecovery(id: string, payload: BpDossierUpdatePayload): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.updateDossier(id, payload)))).outcome;
        },
        async recharge(id: string): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.rechargeDossier(id)))).outcome;
        },
        clearError(): void {
          patchState(store, { error: null });
        },
      };
    },
  ),
);

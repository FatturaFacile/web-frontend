import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  BillsPortfolioApiService,
  BpCastelletto,
  BpEffect,
  BpList,
  BpListFilters,
  BpListPayload,
  BpQuote,
  TreasuryApiService,
} from '@core';
import { BP_OK, BpOutcome, failureOf, saveBlob } from './bills-portfolio.util';

export interface ListsState {
  banks: BankAccountResource[];
  castelletto: BpCastelletto[];
  lists: BpList[];
  total: number;
  page: number;
  pageSize: number;
  filters: BpListFilters;
  detail: BpList | null;
  vault: BpEffect[];
  quote: BpQuote | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ListsState = {
  banks: [],
  castelletto: [],
  lists: [],
  total: 0,
  page: 1,
  pageSize: 20,
  filters: {},
  detail: null,
  vault: [],
  quote: null,
  loading: false,
  saving: false,
  error: null,
};

/**
 * The bank presentation lists (Mod 229): discount, SBF, after collection and cheque deposit. The builder reads the castelletto of the bank and the
 * effects still in the vault, simulates the terms, saves a draft, presents it to the bank, records the bank credit and settles the effects at maturity.
 */
export const ListsStore = signalStore(
  withState(initialState),
  withMethods(
    (store, api = inject(BillsPortfolioApiService), treasury = inject(TreasuryApiService)) => {
      const loadLists = async (): Promise<void> => {
        const page = await firstValueFrom(
          api.listLists({ ...store.filters(), page: store.page(), per_page: store.pageSize() }),
        );
        patchState(store, { lists: page.data, total: page.meta.total });
      };

      const refresh = async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const [castelletto] = await Promise.all([
            firstValueFrom(api.getCastelletto()),
            loadLists(),
          ]);
          patchState(store, { castelletto: castelletto.data });
          const detail = store.detail();
          if (detail) {
            patchState(store, { detail: (await firstValueFrom(api.getList(detail.id))).data });
          }
          patchState(store, { loading: false });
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
          patchState(store, { loading: true, error: null });
          try {
            const banks = await firstValueFrom(treasury.getBankAccounts());
            patchState(store, { banks: banks.data });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
          await refresh();
        },
        refresh,
        async setFilters(filters: BpListFilters): Promise<void> {
          patchState(store, { filters: { ...store.filters(), ...filters }, page: 1 });
          await refresh();
        },
        async setPage(page: number, pageSize: number): Promise<void> {
          patchState(store, { page, pageSize });
          await refresh();
        },
        /** The receivable effects still in the vault, the ones a list can take. */
        async loadVault(): Promise<void> {
          try {
            const page = await firstValueFrom(
              api.listEffects({ status: 'IN_PORTAFOGLIO', direction: 'ATTIVO', per_page: 200 }),
            );
            patchState(store, { vault: page.data });
          } catch (error) {
            patchState(store, { vault: [], error: (await failureOf(error)).errorKey });
          }
        },
        async openDetail(id: string): Promise<void> {
          try {
            patchState(store, { detail: (await firstValueFrom(api.getList(id))).data });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
        },
        closeDetail(): void {
          patchState(store, { detail: null });
        },
        clearQuote(): void {
          patchState(store, { quote: null });
        },
        async requestQuote(payload: BpListPayload): Promise<BpOutcome> {
          try {
            patchState(store, {
              quote: (await firstValueFrom(api.quoteList(payload))).data,
              error: null,
            });
            return BP_OK;
          } catch (error) {
            const outcome = await failureOf(error);
            patchState(store, { quote: null, error: outcome.errorKey });
            return outcome;
          }
        },
        async create(payload: BpListPayload, present: boolean): Promise<BpOutcome> {
          const { outcome } = await write(async () => {
            const list = (await firstValueFrom(api.createList(payload))).data;
            return present ? (await firstValueFrom(api.presentList(list.id))).data : list;
          });
          if (outcome.ok) {
            patchState(store, { quote: null });
          }
          return outcome;
        },
        async deposit(payload: BpListPayload): Promise<BpOutcome> {
          const { outcome } = await write(
            async () => (await firstValueFrom(api.depositChecks(payload))).data,
          );
          return outcome;
        },
        async present(id: string): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.presentList(id)))).outcome;
        },
        async credit(id: string, date: string | null): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.creditList(id, date)))).outcome;
        },
        async settle(id: string, date: string | null): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.settleList(id, date)))).outcome;
        },
        async remove(id: string): Promise<BpOutcome> {
          patchState(store, { detail: null });
          return (await write(() => firstValueFrom(api.deleteList(id)))).outcome;
        },
        async downloadPdf(list: BpList, language: string | null): Promise<BpOutcome> {
          try {
            saveBlob(
              await firstValueFrom(api.downloadListPdf(list.id, language)),
              `${list.list_number}.pdf`,
            );
            return BP_OK;
          } catch (error) {
            return failureOf(error);
          }
        },
        async downloadCsv(list: BpList): Promise<BpOutcome> {
          try {
            saveBlob(await firstValueFrom(api.downloadListCsv(list.id)), `${list.list_number}.csv`);
            return BP_OK;
          } catch (error) {
            return failureOf(error);
          }
        },
        clearError(): void {
          patchState(store, { error: null });
        },
      };
    },
  ),
);

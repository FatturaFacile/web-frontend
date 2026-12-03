import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  CollectionRemittancesApiService,
  CrCreditLine,
  CrCreditLinePayload,
  CrDashboardBank,
  TreasuryApiService,
} from '@core';
import { CR_OK, CrOutcome, failureOf } from './collection-remittances.util';

export interface CreditLinesState {
  banks: BankAccountResource[];
  dashboard: CrDashboardBank[];
  lines: CrCreditLine[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: CreditLinesState = {
  banks: [],
  dashboard: [],
  lines: [],
  loading: false,
  saving: false,
  error: null,
};

/** Bank credit lines (castelletto): the utilisation dashboard per bank and the maintenance of the facilities. */
export const CreditLinesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CollectionRemittancesApiService), treasury = inject(TreasuryApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [banks, dashboard, lines] = await Promise.all([
          firstValueFrom(treasury.getBankAccounts()),
          firstValueFrom(api.getCreditLinesDashboard()),
          firstValueFrom(api.listCreditLines()),
        ]);
        patchState(store, { banks: banks.data, dashboard: dashboard.data, lines: lines.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    };

    return {
      load,
      async save(id: string | null, payload: CrCreditLinePayload): Promise<CrOutcome> {
        patchState(store, { saving: true, error: null });
        try {
          await firstValueFrom(id === null ? api.createCreditLine(payload) : api.updateCreditLine(id, payload));
          patchState(store, { saving: false });
          await load();
          return CR_OK;
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { saving: false, error: outcome.errorKey });
          return outcome;
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

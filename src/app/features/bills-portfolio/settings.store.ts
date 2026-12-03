import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BillsPortfolioApiService,
  BpAccountDefault,
  BpAccountDefaultPayload,
  BpCastelletto,
  BpStampRule,
  BpStampRulePayload,
} from '@core';
import { BP_OK, BpOutcome, failureOf } from './bills-portfolio.util';

export interface SettingsState {
  castelletto: BpCastelletto[];
  stampRules: BpStampRule[];
  accounts: BpAccountDefault[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: SettingsState = {
  castelletto: [],
  stampRules: [],
  accounts: [],
  loading: false,
  saving: false,
  error: null,
};

/** Configuration of the portfolio (Mod 229): the castelletto ceiling of the banks, the stamp duty rules and the ledger accounts of the postings. */
export const SettingsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(BillsPortfolioApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [castelletto, rules, accounts] = await Promise.all([
          firstValueFrom(api.getCastelletto()),
          firstValueFrom(api.getStampRules()),
          firstValueFrom(api.getAccountDefaults()),
        ]);
        patchState(store, {
          castelletto: castelletto.data,
          stampRules: rules.data,
          accounts: accounts.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<BpOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await load();
        return BP_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { saving: false, error: outcome.errorKey });
        return outcome;
      }
    };

    return {
      load,
      setCeiling(bankAccountId: string, amount: number): Promise<BpOutcome> {
        return write(() => firstValueFrom(api.setCeiling(bankAccountId, amount)));
      },
      saveStampRule(id: string | null, payload: BpStampRulePayload): Promise<BpOutcome> {
        return write(() => firstValueFrom(api.saveStampRule(id, payload)));
      },
      saveAccount(role: string, payload: BpAccountDefaultPayload): Promise<BpOutcome> {
        return write(() => firstValueFrom(api.saveAccountDefault(role, payload)));
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

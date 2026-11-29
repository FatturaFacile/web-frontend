import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BeCountry,
  BeekeepingApiService,
  BeTaxProfile,
  BeTaxProfilePayload,
  BeTaxQuote,
  BeTaxQuotePayload,
} from '@core';
import { attempt, BeResult } from './beekeeping.attempt';
import { failureOf } from './beekeeping.util';

export interface TaxState {
  profile: BeTaxProfile | null;
  quote: BeTaxQuote | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: TaxState = {
  profile: null,
  quote: null,
  loading: false,
  saving: false,
  error: null,
};

/** The agricultural tax profile (Art. 34 DPR 633/72, Swiss reduced rate) and the VAT quote of apiculture products. */
export const TaxStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(BeekeepingApiService)) => ({
    async loadProfile(country: BeCountry): Promise<void> {
      patchState(store, { loading: true, error: null, quote: null });
      try {
        patchState(store, {
          profile: (await firstValueFrom(api.getTaxProfile(country))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
      }
    },
    async saveProfile(payload: BeTaxProfilePayload): Promise<BeResult<BeTaxProfile>> {
      patchState(store, { saving: true });
      const result = await attempt(
        async () => (await firstValueFrom(api.saveTaxProfile(payload))).data,
      );
      patchState(store, { saving: false, profile: result.value ?? store.profile() });
      return result;
    },
    // Not named `quote`: that would shadow the `quote` state signal.
    async requestQuote(payload: BeTaxQuotePayload): Promise<BeResult<BeTaxQuote>> {
      patchState(store, { saving: true });
      const result = await attempt(async () => (await firstValueFrom(api.quoteTax(payload))).data);
      patchState(store, { saving: false, quote: result.value });
      return result;
    },
  })),
);

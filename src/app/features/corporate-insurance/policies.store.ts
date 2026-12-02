import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CiPageMeta,
  CiPolicy,
  CiPolicyFilters,
  CiPolicyPayload,
  CiTaxPresets,
  CorporateInsuranceApiService,
} from '@core';
import { attempt, CiOutcome, failureOf } from './corporate-insurance.util';

export interface PoliciesState {
  rows: CiPolicy[];
  meta: CiPageMeta | null;
  filters: CiPolicyFilters;
  presets: CiTaxPresets | null;
  loading: boolean;
  error: string | null;
}

const initialState: PoliciesState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: 20 },
  presets: null,
  loading: false,
  error: null,
};

/** The policy register: the list with its filters and server paging, and the tax presets of the dictionaries. */
export const PoliciesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listPolicies(store.filters()));
        if (ticket === sequence) {
          patchState(store, { rows: response.data, meta: response.meta, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    return {
      load,
      async init(): Promise<void> {
        const presets = attempt(() => firstValueFrom(api.getDictionaries()));
        await load();
        const { value } = await presets;
        if (value !== null) {
          patchState(store, { presets: value.data.catalogs.tax_presets });
        }
      },
      async setFilters(change: Partial<CiPolicyFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      async resetFilters(): Promise<void> {
        patchState(store, { filters: { page: 1, per_page: store.filters().per_page } });
        await load();
      },
      async save(id: string | null, payload: CiPolicyPayload): Promise<CiOutcome> {
        const { outcome } = await attempt(() =>
          firstValueFrom(id === null ? api.createPolicy(payload) : api.updatePolicy(id, payload)),
        );
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      async remove(id: string): Promise<CiOutcome> {
        const { outcome } = await attempt(() => firstValueFrom(api.deletePolicy(id)));
        if (outcome.ok) {
          await load();
        } else {
          patchState(store, { error: outcome.errorKey });
        }
        return outcome;
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

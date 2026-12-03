import { computed, inject } from '@angular/core';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import {
  ClmCancellationRadarPayload,
  ClmContractAgreement,
  ClmContractFilters,
  ClmDraftContractRequest,
  ClmRadarBucket,
} from '@domain/clm/clm-contract.models';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export interface ClmRepositoryState {
  contracts: ClmContractAgreement[];
  total: number;
  filters: ClmContractFilters;
  radar: ClmCancellationRadarPayload | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ClmRepositoryState = {
  contracts: [],
  total: 0,
  filters: { page: 1, per_page: 25 },
  radar: null,
  loading: false,
  saving: false,
  error: null,
};

export const ClmRepositoryStore = signalStore(
  withState(initialState),
  withComputed(({ radar, filters }) => ({
    criticalCount: computed(() => radar()?.buckets.critical_30.count ?? 0),
    warningCount: computed(() => radar()?.buckets.warning_60.count ?? 0),
    watchCount: computed(() => radar()?.buckets.watch_90.count ?? 0),
    overdueObligationsCount: computed(() => radar()?.overdue_obligations_count ?? 0),
    activeRadarBucket: computed(() => filters().radar_bucket ?? ''),
  })),
  withMethods((store, api = inject(ClmContractsApiService)) => {
    const loadContracts = async (overrides?: Partial<ClmContractFilters>): Promise<void> => {
      const nextFilters: ClmContractFilters = { ...store.filters(), ...overrides };
      patchState(store, { filters: nextFilters, loading: true, error: null });
      try {
        const res = await firstValueFrom(api.listContracts(nextFilters));
        patchState(store, {
          contracts: res.data,
          total: res.meta?.total ?? res.data.length,
          loading: false,
        });
      } catch {
        patchState(store, { loading: false, error: 'CLM.ERR.LOAD_FAILED' });
      }
    };

    const loadRadar = async (): Promise<void> => {
      try {
        const res = await firstValueFrom(api.getCancellationRadar());
        patchState(store, { radar: res.data });
      } catch {
        // Radar failure does not block repository grid.
      }
    };

    return {
      loadAll: async (overrides?: Partial<ClmContractFilters>): Promise<void> => {
        await Promise.all([loadContracts(overrides), loadRadar()]);
      },
      loadContracts,
      loadRadar,
      toggleRadarBucket: async (bucket: ClmRadarBucket | ''): Promise<void> => {
        const nextBucket = store.filters().radar_bucket === bucket ? '' : bucket;
        await loadContracts({ radar_bucket: nextBucket, page: 1 });
      },
      resetFilters: async (): Promise<void> => {
        await loadContracts({
          status: '',
          category: '',
          counterparty_type: '',
          indexation_rule: '',
          radar_bucket: '',
          search: '',
          page: 1,
        });
      },
      draftContract: async (payload: ClmDraftContractRequest): Promise<ClmContractAgreement | null> => {
        patchState(store, { saving: true, error: null });
        try {
          const res = await firstValueFrom(api.draftContract(payload));
          patchState(store, { saving: false });
          await Promise.all([loadContracts(), loadRadar()]);
          return res.data;
        } catch {
          patchState(store, { saving: false, error: 'CLM.ERR.ACTION_FAILED' });
          return null;
        }
      },
    };
  }),
);

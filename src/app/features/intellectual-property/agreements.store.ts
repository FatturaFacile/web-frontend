import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IpAgreement,
  IpAgreementStatus,
  IpDirection,
  IpPageMeta,
} from '@core';
import { failureOf } from './intellectual-property.util';

export interface AgreementsState {
  rows: IpAgreement[];
  meta: IpPageMeta | null;
  direction: IpDirection | null;
  status: IpAgreementStatus | null;
  search: string;
  page: number;
  loading: boolean;
  error: string | null;
}

export const AGREEMENTS_PAGE_SIZE = 20;

export const AgreementsStore = signalStore(
  withState<AgreementsState>({
    rows: [],
    meta: null,
    direction: null,
    status: null,
    search: '',
    page: 1,
    loading: false,
    error: null,
  }),
  withComputed(({ rows, meta }) => ({
    hasRows: computed(() => rows().length > 0),
    total: computed(() => meta()?.total ?? 0),
  })),
  withMethods((store, api = inject(IntellectualPropertyApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.listAgreements({
            direction: store.direction(),
            status: store.status(),
            q: store.search().trim() === '' ? null : store.search().trim(),
            page: store.page(),
            per_page: AGREEMENTS_PAGE_SIZE,
          }),
        );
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
      async setFilters(
        change: Partial<Pick<AgreementsState, 'direction' | 'status' | 'search'>>,
      ): Promise<void> {
        patchState(store, { ...change, page: 1 });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { page });
        await load();
      },
      async resetFilters(): Promise<void> {
        patchState(store, { direction: null, status: null, search: '', page: 1 });
        await load();
      },
    };
  }),
);

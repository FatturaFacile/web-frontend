import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { IntellectualPropertyApiService, IpFamily, IpPageMeta, IpStatus, IpType } from '@core';
import { failureOf } from './intellectual-property.util';

export interface FamiliesState {
  rows: IpFamily[];
  meta: IpPageMeta | null;
  ipType: IpType | null;
  status: IpStatus | null;
  search: string;
  page: number;
  loading: boolean;
  error: string | null;
}

export const FAMILIES_PAGE_SIZE = 20;

export const FamiliesStore = signalStore(
  withState<FamiliesState>({
    rows: [],
    meta: null,
    ipType: null,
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
          api.listFamilies({
            ip_type: store.ipType(),
            status: store.status(),
            q: store.search().trim() === '' ? null : store.search().trim(),
            page: store.page(),
            per_page: FAMILIES_PAGE_SIZE,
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
      /** Changes a filter and goes back to the first page. */
      async setFilters(
        change: Partial<Pick<FamiliesState, 'ipType' | 'status' | 'search'>>,
      ): Promise<void> {
        patchState(store, { ...change, page: 1 });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { page });
        await load();
      },
      async resetFilters(): Promise<void> {
        patchState(store, { ipType: null, status: null, search: '', page: 1 });
        await load();
      },
    };
  }),
);

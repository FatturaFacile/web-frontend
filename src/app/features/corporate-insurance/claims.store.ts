import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CiClaim,
  CiClaimDirection,
  CiClaimFilters,
  CiClaimPayload,
  CiPageMeta,
  CiPolicy,
  CorporateInsuranceApiService,
} from '@core';
import { attempt, CiOutcome, failureOf } from './corporate-insurance.util';

export type ClaimsTab = 'all' | 'active' | 'passive';
export type ClaimsView = 'table' | 'board';

export interface ClaimsState {
  rows: CiClaim[];
  meta: CiPageMeta | null;
  filters: CiClaimFilters;
  tab: ClaimsTab;
  view: ClaimsView;
  /** Active policies a new dossier can be opened on. */
  policies: CiPolicy[];
  loading: boolean;
  error: string | null;
}

const TABLE_PAGE_SIZE = 20;
/** The board shows every dossier of the filter, so it asks for the biggest page the API gives. */
const BOARD_PAGE_SIZE = 100;

const initialState: ClaimsState = {
  rows: [],
  meta: null,
  filters: { page: 1, per_page: TABLE_PAGE_SIZE },
  tab: 'all',
  view: 'table',
  policies: [],
  loading: false,
  error: null,
};

export function directionOfTab(tab: ClaimsTab): CiClaimDirection | null {
  switch (tab) {
    case 'active':
      return 'ACTIVE_DAMAGE_SUFFERED';
    case 'passive':
      return 'PASSIVE_THIRD_PARTY_LIABILITY';
    default:
      return null;
  }
}

/** The claim dossiers: the table or the board with the tabs by direction, the filters and the active policies of the form. */
export const ClaimsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CorporateInsuranceApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.listClaims({
            ...store.filters(),
            direction: directionOfTab(store.tab()),
            per_page: store.view() === 'board' ? BOARD_PAGE_SIZE : TABLE_PAGE_SIZE,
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
      async init(): Promise<void> {
        const policies = attempt(() =>
          firstValueFrom(api.listPolicies({ status: 'ACTIVE', per_page: 100 })),
        );
        await load();
        const { value } = await policies;
        patchState(store, { policies: value?.data ?? [] });
      },
      async setTab(tab: ClaimsTab): Promise<void> {
        patchState(store, { tab, filters: { ...store.filters(), page: 1 } });
        await load();
      },
      async setView(view: ClaimsView): Promise<void> {
        patchState(store, { view, filters: { ...store.filters(), page: 1 } });
        await load();
      },
      async setFilters(change: Partial<CiClaimFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page: 1, ...change } });
        await load();
      },
      async setPage(page: number): Promise<void> {
        patchState(store, { filters: { ...store.filters(), page } });
        await load();
      },
      async save(
        id: string | null,
        payload: CiClaimPayload,
      ): Promise<{ outcome: CiOutcome; claim: CiClaim | null }> {
        const { outcome, value } = await attempt(() =>
          firstValueFrom(id === null ? api.createClaim(payload) : api.updateClaim(id, payload)),
        );
        if (outcome.ok) {
          await load();
        }
        return { outcome, claim: value?.data ?? null };
      },
      async remove(id: string): Promise<CiOutcome> {
        const { outcome } = await attempt(() => firstValueFrom(api.deleteClaim(id)));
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

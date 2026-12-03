import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  RcCenterNode,
  RcCenterPayload,
  RcDictionary,
  RcPeriod,
  RcPnl,
  RcPnlOverviewRow,
  ResponsibilityCentersApiService,
} from '@core';
import { RC_OK, RcOutcome, rcFailureOf, yearPeriod } from './responsibility-centers.util';

export interface CentersState {
  dictionary: RcDictionary | null;
  tree: RcCenterNode[];
  overview: RcPnlOverviewRow[];
  selectedId: string | null;
  pnl: RcPnl | null;
  period: RcPeriod;
  loading: boolean;
  loadingPnl: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: CentersState = {
  dictionary: null,
  tree: [],
  overview: [],
  selectedId: null,
  pnl: null,
  period: yearPeriod(),
  loading: false,
  loadingPnl: false,
  saving: false,
  error: null,
};

/** The responsibility center hierarchy, the P&L overview of all centers and the scorecard of the selected center. */
export const CentersStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ResponsibilityCentersApiService)) => {
    let pnlSequence = 0;

    const fail = (error: unknown): RcOutcome => {
      const outcome = rcFailureOf(error);
      patchState(store, { error: outcome.errorKey });
      return outcome;
    };

    const loadOverview = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.getPnlOverview(store.period()));
        patchState(store, { overview: response.data });
      } catch (error) {
        fail(error);
      }
    };

    const loadPnl = async (): Promise<void> => {
      const id = store.selectedId();
      if (id === null) {
        patchState(store, { pnl: null });
        return;
      }
      const ticket = ++pnlSequence;
      patchState(store, { loadingPnl: true });
      try {
        const response = await firstValueFrom(api.getPnl(id, store.period()));
        if (ticket === pnlSequence) {
          patchState(store, { pnl: response.data, loadingPnl: false });
        }
      } catch (error) {
        if (ticket === pnlSequence) {
          patchState(store, { loadingPnl: false });
          fail(error);
        }
      }
    };

    const loadTree = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getTree());
        patchState(store, { tree: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false });
        fail(error);
      }
    };

    const refresh = async (): Promise<void> => {
      await Promise.all([loadTree(), loadOverview(), loadPnl()]);
    };

    const write = async (call: () => Promise<unknown>): Promise<RcOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        await refresh();
        return RC_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return fail(error);
      }
    };

    return {
      refresh,
      async init(): Promise<void> {
        try {
          const dictionary = await firstValueFrom(api.getDictionary());
          patchState(store, { dictionary: dictionary.data });
        } catch (error) {
          fail(error);
        }
        await refresh();
      },
      async select(id: string | null): Promise<void> {
        patchState(store, { selectedId: id, pnl: null });
        await loadPnl();
      },
      async setPeriod(period: RcPeriod): Promise<void> {
        patchState(store, { period });
        await Promise.all([loadOverview(), loadPnl()]);
      },
      save(id: string | null, payload: RcCenterPayload): Promise<RcOutcome> {
        return write(() =>
          firstValueFrom(id === null ? api.createCenter(payload) : api.updateCenter(id, payload)),
        );
      },
      async remove(id: string): Promise<RcOutcome> {
        const wasSelected = store.selectedId() === id;
        if (wasSelected) {
          patchState(store, { selectedId: null, pnl: null });
        }
        const outcome = await write(() => firstValueFrom(api.deleteCenter(id)));
        if (!outcome.ok && wasSelected) {
          patchState(store, { selectedId: id });
          await loadPnl();
        }
        return outcome;
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

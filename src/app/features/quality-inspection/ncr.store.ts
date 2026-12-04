import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  QiDispositionPayload,
  QiNcr,
  QiNcrFilters,
  QiNcrPayload,
  QiNcrUpdatePayload,
  QiPageMeta,
  QualityInspectionApiService,
} from '@core';
import { failureOf, groupNcrsByStatus, QI_OK, QiOutcome } from './quality-inspection.util';

export interface NcrState {
  ncrs: QiNcr[];
  meta: QiPageMeta | null;
  filters: QiNcrFilters;
  /** The NCR of the detail drawer, as the API holds it after the last write. */
  selected: QiNcr | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** The NCR board: the cards per status, the detail drawer, the COPQ costs, the disposition and the close. */
export const NcrStore = signalStore(
  withState<NcrState>({
    ncrs: [],
    meta: null,
    filters: { per_page: 100 },
    selected: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    columns: computed(() => groupNcrsByStatus(store.ncrs())),
  })),
  withMethods((store, api = inject(QualityInspectionApiService)) => {
    const load = async (filters?: QiNcrFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listNcrs(active));
        patchState(store, { ncrs: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    /** Runs a write that answers the updated NCR: the drawer and the board card follow it. */
    const writeNcr = async (call: () => Promise<{ data: QiNcr }>): Promise<QiOutcome> => {
      patchState(store, { saving: true });
      try {
        const updated = (await call()).data;
        patchState(store, {
          saving: false,
          selected: updated,
          ncrs: store.ncrs().some((ncr) => ncr.id === updated.id)
            ? store.ncrs().map((ncr) => (ncr.id === updated.id ? updated : ncr))
            : [updated, ...store.ncrs()],
        });

        return QI_OK;
      } catch (error) {
        patchState(store, { saving: false });

        return failureOf(error);
      }
    };

    return {
      load,

      async open(id: string): Promise<void> {
        const known = store.ncrs().find((ncr) => ncr.id === id) ?? null;
        patchState(store, { selected: known, error: null });
        try {
          patchState(store, { selected: (await firstValueFrom(api.getNcr(id))).data });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },

      close(): void {
        patchState(store, { selected: null });
      },

      create: (payload: QiNcrPayload): Promise<QiOutcome> =>
        writeNcr(() => firstValueFrom(api.createNcr(payload))),

      update: (id: string, payload: QiNcrUpdatePayload): Promise<QiOutcome> =>
        writeNcr(() => firstValueFrom(api.updateNcr(id, payload))),

      disposition: (id: string, payload: QiDispositionPayload): Promise<QiOutcome> =>
        writeNcr(() => firstValueFrom(api.dispositionNcr(id, payload))),

      closeNcr: (id: string): Promise<QiOutcome> =>
        writeNcr(() => firstValueFrom(api.closeNcr(id))),

      /** Opens an 8D investigation for the NCR and reloads it (the NCR then lists the investigation); answers its id. */
      async startEightD(
        ncr: QiNcr,
        title: string,
      ): Promise<QiOutcome & { eightDId: string | null }> {
        patchState(store, { saving: true });
        try {
          const eightD = (await firstValueFrom(api.createEightD({ title, ncr_ids: [ncr.id] })))
            .data;
          patchState(store, { saving: false });
          patchState(store, { selected: (await firstValueFrom(api.getNcr(ncr.id))).data });

          return { ...QI_OK, eightDId: eightD.id };
        } catch (error) {
          patchState(store, { saving: false });

          return { ...failureOf(error), eightDId: null };
        }
      },
    };
  }),
);

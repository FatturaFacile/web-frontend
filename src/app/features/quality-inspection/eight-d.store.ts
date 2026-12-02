import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  QiActionPayload,
  QiActionUpdatePayload,
  QiEightD,
  QiEightDCreatePayload,
  QiEightDFilters,
  QiEightDUpdatePayload,
  QiNcr,
  QiPageMeta,
  QiVerifyPayload,
  QualityInspectionApiService,
} from '@core';
import { failureOf, groupEightDByDiscipline, QI_OK, QiOutcome } from './quality-inspection.util';

export interface EightDState {
  items: QiEightD[];
  meta: QiPageMeta | null;
  filters: QiEightDFilters;
  /** The investigation of the workspace, as the API holds it after the last write. */
  current: QiEightD | null;
  /** The NCRs that can still be linked (open or dispositioned). */
  linkableNcrs: QiNcr[];
  loading: boolean;
  loadingCurrent: boolean;
  saving: boolean;
  error: string | null;
}

/** The 8D board and workspace: disciplines D1-D8, the D3 / D5 / D7 tasks, the advance and the D8 verification. */
export const EightDStore = signalStore(
  withState<EightDState>({
    items: [],
    meta: null,
    filters: { per_page: 100 },
    current: null,
    linkableNcrs: [],
    loading: false,
    loadingCurrent: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    columns: computed(() => groupEightDByDiscipline(store.items())),
  })),
  withMethods((store, api = inject(QualityInspectionApiService)) => {
    const load = async (filters?: QiEightDFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listEightD(active));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    /** Runs a write that answers the updated investigation and keeps it as the current one. */
    const writeEightD = async (call: () => Promise<{ data: QiEightD }>): Promise<QiOutcome> => {
      patchState(store, { saving: true });
      try {
        const updated = (await call()).data;
        patchState(store, {
          saving: false,
          current: updated,
          items: store.items().map((item) => (item.id === updated.id ? updated : item)),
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
        patchState(store, { loadingCurrent: true, error: null, current: null });
        try {
          patchState(store, {
            current: (await firstValueFrom(api.getEightD(id))).data,
            loadingCurrent: false,
          });
        } catch (error) {
          patchState(store, { loadingCurrent: false, error: failureOf(error).errorKey });
        }
      },

      async loadLinkableNcrs(): Promise<void> {
        try {
          const [open, dispositioned] = await Promise.all([
            firstValueFrom(api.listNcrs({ status: 'open', per_page: 100 })),
            firstValueFrom(api.listNcrs({ status: 'dispositioned', per_page: 100 })),
          ]);
          patchState(store, { linkableNcrs: [...open.data, ...dispositioned.data] });
        } catch {
          patchState(store, { linkableNcrs: [] });
        }
      },

      /** Opens an investigation for NCRs; answers its id so the screen can open the workspace. */
      async create(payload: QiEightDCreatePayload): Promise<QiOutcome & { id: string | null }> {
        patchState(store, { saving: true });
        try {
          const created = (await firstValueFrom(api.createEightD(payload))).data;
          patchState(store, { saving: false });
          await load();

          return { ...QI_OK, id: created.id };
        } catch (error) {
          patchState(store, { saving: false });

          return { ...failureOf(error), id: null };
        }
      },

      update: (id: string, payload: QiEightDUpdatePayload): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.updateEightD(id, payload))),

      linkNcr: (id: string, ncrId: string): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.linkEightDNcr(id, ncrId))),

      addAction: (id: string, payload: QiActionPayload): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.addEightDAction(id, payload))),

      updateAction: (
        id: string,
        actionId: string,
        payload: QiActionUpdatePayload,
      ): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.updateEightDAction(id, actionId, payload))),

      removeAction: (id: string, actionId: string): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.removeEightDAction(id, actionId))),

      /** Moves to the next discipline; an incomplete one is refused with `QI.ERR.discipline_incomplete`. */
      advance: (id: string): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.advanceEightD(id))),

      verify: (id: string, payload: QiVerifyPayload): Promise<QiOutcome> =>
        writeEightD(() => firstValueFrom(api.verifyEightD(id, payload))),
    };
  }),
);

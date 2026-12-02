import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  QiAqlPlan,
  QiAqlQuery,
  QiControlPlan,
  QiControlPlanFilters,
  QiControlPlanPayload,
  QiPageMeta,
  QualityInspectionApiService,
} from '@core';
import { failureOf, QI_OK, QiOutcome } from './quality-inspection.util';

export interface ControlPlansState {
  plans: QiControlPlan[];
  meta: QiPageMeta | null;
  filters: QiControlPlanFilters;
  /** The ISO 2859-1 plan shown next to the AQL fields of the designer. */
  aqlPreview: QiAqlPlan | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** The control plan designer: the list with its filters, the writes and the live AQL plan preview. */
export const ControlPlansStore = signalStore(
  withState<ControlPlansState>({
    plans: [],
    meta: null,
    filters: { per_page: 50 },
    aqlPreview: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withMethods((store, api = inject(QualityInspectionApiService)) => {
    const load = async (filters?: QiControlPlanFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listControlPlans(active));
        patchState(store, { plans: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<QiOutcome> => {
      patchState(store, { saving: true });
      try {
        await call();
        patchState(store, { saving: false });
        await load();

        return QI_OK;
      } catch (error) {
        patchState(store, { saving: false });

        return failureOf(error);
      }
    };

    return {
      load,

      create: (payload: QiControlPlanPayload): Promise<QiOutcome> =>
        write(() => firstValueFrom(api.createControlPlan(payload))),

      /** The code of a plan never changes: the update leaves it out. */
      update: (id: string, payload: QiControlPlanPayload): Promise<QiOutcome> => {
        const { code: _code, ...rest } = payload;

        return write(() => firstValueFrom(api.updateControlPlan(id, rest)));
      },

      remove: (id: string): Promise<QiOutcome> =>
        write(() => firstValueFrom(api.deleteControlPlan(id))),

      newVersion: (id: string): Promise<QiOutcome> =>
        write(() => firstValueFrom(api.newControlPlanVersion(id))),

      /** Loads the sampling plan of a lot size, AQL and level; an unsupported combination clears the preview. */
      async previewAql(query: QiAqlQuery): Promise<void> {
        try {
          patchState(store, { aqlPreview: (await firstValueFrom(api.previewAql(query))).data });
        } catch {
          patchState(store, { aqlPreview: null });
        }
      },

      clearAqlPreview(): void {
        patchState(store, { aqlPreview: null });
      },
    };
  }),
);

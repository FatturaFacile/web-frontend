import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BeApiaryLock,
  BeekeepingApiService,
  BeTreatment,
  BeTreatmentPayload,
  BeVarroaCount,
  BeVarroaCountPayload,
} from '@core';
import { attempt, BeResult } from './beekeeping.attempt';
import { failureOf } from './beekeeping.util';

export interface VarroaState {
  treatments: BeTreatment[];
  counts: BeVarroaCount[];
  locks: BeApiaryLock[];
  apiaryId: string | null;
  year: number;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: VarroaState = {
  treatments: [],
  counts: [],
  locks: [],
  apiaryId: null,
  year: new Date().getFullYear(),
  loading: false,
  saving: false,
  error: null,
};

/** The veterinary treatment register: treatments, the withdrawal locks of an apiary and the mite drop counts. */
export const VarroaStore = signalStore(
  withState(initialState),
  withComputed(({ treatments }) => ({
    activeTreatments: computed(() =>
      treatments().filter((treatment) => treatment.withdrawal_active),
    ),
  })),
  withMethods((store, api = inject(BeekeepingApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const apiaryId = store.apiaryId();
        const [treatments, locks] = await Promise.all([
          firstValueFrom(api.listTreatments({ apiary_id: apiaryId, year: store.year() })),
          apiaryId ? firstValueFrom(api.getApiaryLocks(apiaryId)) : Promise.resolve(null),
        ]);
        if (ticket === sequence) {
          patchState(store, {
            treatments: treatments.data,
            locks: locks?.data ?? [],
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const run = async <T>(call: () => Promise<T>): Promise<BeResult<T>> => {
      patchState(store, { saving: true });
      const result = await attempt(call);
      patchState(store, { saving: false });
      return result;
    };

    const loadCounts = async (hiveId: string | null): Promise<void> => {
      try {
        patchState(store, { counts: (await firstValueFrom(api.listVarroaCounts(hiveId))).data });
      } catch (error) {
        patchState(store, { error: (await failureOf(error)).errorKey });
      }
    };

    return {
      load,
      loadCounts,
      async setFilters(filters: { apiaryId?: string | null; year?: number }): Promise<void> {
        patchState(store, {
          apiaryId: filters.apiaryId === undefined ? store.apiaryId() : filters.apiaryId,
          year: filters.year ?? store.year(),
        });
        await load();
      },
      async register(payload: BeTreatmentPayload): Promise<BeResult<BeTreatment>> {
        const result = await run(
          async () => (await firstValueFrom(api.createTreatment(payload))).data,
        );
        if (result.ok) {
          await load();
        }
        return result;
      },
      async addCount(payload: BeVarroaCountPayload): Promise<BeResult<BeVarroaCount>> {
        const result = await run(
          async () => (await firstValueFrom(api.createVarroaCount(payload))).data,
        );
        if (result.ok) {
          await loadCounts(payload.hive_id);
        }
        return result;
      },
      downloadRegister(locale: string): Promise<BeResult<Blob>> {
        return run(() =>
          firstValueFrom(
            api.downloadDocument('varroa-register', {
              year: store.year(),
              apiary_id: store.apiaryId(),
              locale,
            }),
          ),
        );
      },
    };
  }),
);

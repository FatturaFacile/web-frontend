import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BeApiary,
  BeApiaryPayload,
  BeDashboard,
  BeHive,
  BeHivePayload,
  BeInspection,
  BeInspectionPayload,
  BeLookups,
  BeMapData,
  BeekeepingApiService,
} from '@core';
import { attempt, BeResult } from './beekeeping.attempt';
import { failureOf } from './beekeeping.util';

export interface BeekeepingState {
  lookups: BeLookups | null;
  dashboard: BeDashboard | null;
  apiaries: BeApiary[];
  hives: BeHive[];
  map: BeMapData | null;
  hiveFilterApiaryId: string | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: BeekeepingState = {
  lookups: null,
  dashboard: null,
  apiaries: [],
  hives: [],
  map: null,
  hiveFilterApiaryId: null,
  loading: false,
  saving: false,
  error: null,
};

/** Apiaries, hives, inspections and the map: the state shared by the dashboard and the hive registry. */
export const BeekeepingStore = signalStore(
  withState(initialState),
  withComputed(({ hives, apiaries }) => ({
    lockedHives: computed(() => hives().filter((hive) => hive.withdrawal_lock !== null)),
    alertedHives: computed(() => hives().filter((hive) => hive.alerts.length > 0)),
    apiaryOptions: computed(() =>
      apiaries().map((apiary) => ({ value: apiary.id, label: `${apiary.code} · ${apiary.name}` })),
    ),
  })),
  withMethods((store, api = inject(BeekeepingApiService)) => {
    let hiveSequence = 0;

    const run = async <T>(call: () => Promise<T>): Promise<BeResult<T>> => {
      patchState(store, { saving: true });
      const result = await attempt(call);
      patchState(store, { saving: false });
      return result;
    };

    const loadHives = async (
      apiaryId: string | null = store.hiveFilterApiaryId(),
    ): Promise<void> => {
      const ticket = ++hiveSequence;
      patchState(store, { loading: true, error: null, hiveFilterApiaryId: apiaryId });
      try {
        const response = await firstValueFrom(api.listHives({ apiary_id: apiaryId }));
        if (ticket === hiveSequence) {
          patchState(store, { hives: response.data, loading: false });
        }
      } catch (error) {
        if (ticket === hiveSequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const loadApiaries = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listApiaries());
        patchState(store, { apiaries: response.data });
      } catch (error) {
        patchState(store, { error: (await failureOf(error)).errorKey });
      }
    };

    return {
      async loadLookups(): Promise<void> {
        if (store.lookups() !== null) {
          return;
        }
        try {
          patchState(store, { lookups: (await firstValueFrom(api.getLookups())).data });
        } catch (error) {
          patchState(store, { error: (await failureOf(error)).errorKey });
        }
      },
      loadApiaries,
      loadHives,
      async loadOverview(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const [dashboard, map, apiaries] = await Promise.all([
            firstValueFrom(api.getDashboard()),
            firstValueFrom(api.getMap()),
            firstValueFrom(api.listApiaries()),
          ]);
          patchState(store, {
            dashboard: dashboard.data,
            map: map.data,
            apiaries: apiaries.data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      },
      async saveApiary(id: string | null, payload: BeApiaryPayload): Promise<BeResult<BeApiary>> {
        const result = await run(
          async () =>
            (await firstValueFrom(id ? api.updateApiary(id, payload) : api.createApiary(payload)))
              .data,
        );
        if (result.ok) {
          await loadApiaries();
        }
        return result;
      },
      async deleteApiary(id: string): Promise<BeResult<null>> {
        const result = await run(async () => (await firstValueFrom(api.deleteApiary(id))).data);
        if (result.ok) {
          await loadApiaries();
        }
        return result;
      },
      async saveHive(id: string | null, payload: BeHivePayload): Promise<BeResult<BeHive>> {
        const result = await run(
          async () =>
            (await firstValueFrom(id ? api.updateHive(id, payload) : api.createHive(payload))).data,
        );
        if (result.ok) {
          await loadHives();
        }
        return result;
      },
      async deleteHive(id: string): Promise<BeResult<null>> {
        const result = await run(async () => (await firstValueFrom(api.deleteHive(id))).data);
        if (result.ok) {
          await loadHives();
        }
        return result;
      },
      async inspect(hiveId: string, payload: BeInspectionPayload): Promise<BeResult<BeInspection>> {
        const result = await run(
          async () => (await firstValueFrom(api.createInspection(hiveId, payload))).data,
        );
        if (result.ok) {
          await loadHives();
        }
        return result;
      },
      async inspectMany(
        apiaryId: string,
        hiveIds: string[],
        payload: BeInspectionPayload,
      ): Promise<BeResult<BeInspection[]>> {
        const result = await run(
          async () =>
            (
              await firstValueFrom(
                api.createBatchInspection({ ...payload, apiary_id: apiaryId, hive_ids: hiveIds }),
              )
            ).data,
        );
        if (result.ok) {
          await loadHives();
        }
        return result;
      },
      async history(hiveId: string): Promise<BeInspection[]> {
        try {
          return (await firstValueFrom(api.listInspections(hiveId))).data;
        } catch {
          return [];
        }
      },
      async downloadQrSheet(apiaryId: string | null, locale: string): Promise<BeResult<Blob>> {
        return run(() =>
          firstValueFrom(api.downloadDocument('hive-qr-sheet', { apiary_id: apiaryId, locale })),
        );
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdventureParksApiService,
  ApDailyCheck,
  ApDailyCheckPayload,
  ApInspection,
  ApInspectionPayload,
  ApLookups,
  ApPpe,
  ApPpeAlerts,
  ApPpeBatchPayload,
  ApPpeFilters,
} from '@core';
import { AP_OK, ApOutcome, failureOf, todayParam } from './adventure-parks.util';

export interface PpeState {
  items: ApPpe[];
  lookups: ApLookups | null;
  alerts: ApPpeAlerts | null;
  dailyCheck: ApDailyCheck | null;
  inspections: ApInspection[];
  filters: ApPpeFilters;
  loading: boolean;
  error: string | null;
}

/** The PPE registry (EN 15567 / EN 365): the equipment with its lifecycle, the inspections, the alerts and the daily check. */
export const PpeStore = signalStore(
  withState<PpeState>({
    items: [],
    lookups: null,
    alerts: null,
    dailyCheck: null,
    inspections: [],
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed(({ items }) => ({
    blockedCount: computed(() => items().filter((item) => !item.is_assignable).length),
  })),
  withMethods((store, api = inject(AdventureParksApiService)) => {
    let sequence = 0;

    const load = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listPpe(store.filters()));
        if (ticket === sequence) {
          patchState(store, { items: response.data, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: failureOf(error).errorKey });
        }
      }
    };

    const loadAlerts = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.getPpeAlerts());
        patchState(store, { alerts: response.data });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    const write = async (call: () => Promise<void>): Promise<ApOutcome> => {
      try {
        await call();
        return AP_OK;
      } catch (error) {
        return failureOf(error);
      }
    };

    return {
      load,
      loadAlerts,
      async loadLookups(): Promise<void> {
        try {
          patchState(store, { lookups: (await firstValueFrom(api.getLookups())).data });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      async setFilters(change: Partial<ApPpeFilters>): Promise<void> {
        patchState(store, { filters: { ...store.filters(), ...change } });
        await load();
      },
      async loadDailyCheck(date: string = todayParam()): Promise<void> {
        try {
          patchState(store, { dailyCheck: (await firstValueFrom(api.getDailyCheck(date))).data });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      async loadInspections(ppeId: string): Promise<void> {
        patchState(store, { inspections: [] });
        try {
          patchState(store, {
            inspections: (await firstValueFrom(api.listInspections(ppeId))).data,
          });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      recordInspection(ppeId: string, payload: ApInspectionPayload): Promise<ApOutcome> {
        return write(async () => {
          await firstValueFrom(api.createInspection(ppeId, payload));
          await Promise.all([load(), loadAlerts()]);
        });
      },
      createBatch(payload: ApPpeBatchPayload): Promise<ApOutcome> {
        return write(async () => {
          await firstValueFrom(api.createPpeBatch(payload));
          await Promise.all([load(), loadAlerts()]);
        });
      },
      saveDailyCheck(payload: ApDailyCheckPayload): Promise<ApOutcome> {
        return write(async () => {
          patchState(store, {
            dailyCheck: (await firstValueFrom(api.saveDailyCheck(payload))).data,
          });
          await loadAlerts();
        });
      },
    };
  }),
);

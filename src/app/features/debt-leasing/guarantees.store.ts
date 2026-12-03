import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DebtLeasingApiService,
  DlAlert,
  DlAlertCheckResult,
  DlCommission,
  DlCommissionForecast,
  DlFacility,
  DlFacilityPayload,
  DlGuarantee,
  DlGuaranteePayload,
  DlListFilters,
  DlPageMeta,
  DlTransitionPayload,
} from '@core';
import { DL_OK, DlOutcome, failureOf } from './debt-leasing.util';

export interface GuaranteesState {
  guarantees: DlGuarantee[];
  meta: DlPageMeta | null;
  filters: DlListFilters;
  facilities: DlFacility[];
  alerts: DlAlert[];
  forecast: DlCommissionForecast | null;
  commissionsOf: DlGuarantee | null;
  commissions: DlCommission[];
  lastCheck: DlAlertCheckResult | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** Bank guarantees and sureties: register, facilities (castelletto), commissions, release / escussion workflow and the alerts. */
export const GuaranteesStore = signalStore(
  withState<GuaranteesState>({
    guarantees: [],
    meta: null,
    filters: {},
    facilities: [],
    alerts: [],
    forecast: null,
    commissionsOf: null,
    commissions: [],
    lastCheck: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    /** Forecast of the commissions grouped by month, in month order. */
    forecastMonths: computed(() =>
      Object.entries(store.forecast()?.by_month ?? {})
        .map(([month, amount]) => ({ month, amount }))
        .sort((a, b) => a.month.localeCompare(b.month)),
    ),
  })),
  withMethods((store, api = inject(DebtLeasingApiService)) => {
    const load = async (filters?: DlListFilters): Promise<void> => {
      const active = filters ?? store.filters();
      patchState(store, { filters: active, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listGuarantees(active));
        patchState(store, {
          guarantees: response.data,
          meta: response.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    const loadFacilities = async (): Promise<void> => {
      try {
        patchState(store, { facilities: (await firstValueFrom(api.listFacilities())).data });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    const loadAlerts = async (): Promise<void> => {
      try {
        patchState(store, { alerts: (await firstValueFrom(api.listAlerts())).data });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    const loadForecast = async (from?: string, to?: string): Promise<void> => {
      try {
        patchState(store, {
          forecast: (await firstValueFrom(api.getCommissionForecast(from, to))).data,
        });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    const loadAll = async (): Promise<void> => {
      await Promise.all([load(), loadFacilities(), loadAlerts(), loadForecast()]);
    };

    const openCommissions = async (guarantee: DlGuarantee | null): Promise<void> => {
      patchState(store, { commissionsOf: guarantee, commissions: [] });
      if (guarantee === null) {
        return;
      }
      try {
        patchState(store, {
          commissions: (await firstValueFrom(api.getGuaranteeCommissions(guarantee.id))).data,
        });
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      }
    };

    /** A write that changes guarantees: reloads everything the figures of the page depend on. */
    const write = async (call: () => Promise<unknown>): Promise<DlOutcome> => {
      patchState(store, { saving: true });
      try {
        await call();
        patchState(store, { saving: false });
        await loadAll();
        const open = store.commissionsOf();
        if (open !== null) {
          await openCommissions(store.guarantees().find((row) => row.id === open.id) ?? open);
        }
        return DL_OK;
      } catch (error) {
        patchState(store, { saving: false });
        return failureOf(error);
      }
    };

    return {
      load,
      loadAll,
      loadFacilities,
      loadAlerts,
      loadForecast,
      openCommissions,
      saveGuarantee: (payload: DlGuaranteePayload, id?: string): Promise<DlOutcome> =>
        write(() =>
          firstValueFrom(id ? api.updateGuarantee(id, payload) : api.createGuarantee(payload)),
        ),
      saveFacility: (payload: DlFacilityPayload, id?: string): Promise<DlOutcome> =>
        write(() =>
          firstValueFrom(id ? api.updateFacility(id, payload) : api.createFacility(payload)),
        ),
      /** The original deed was returned: the commissions stop. */
      release: (id: string, payload: DlTransitionPayload): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.releaseGuarantee(id, payload))),
      /** Escussion: the beneficiary called the guarantee, in full or for part of it. */
      call: (id: string, payload: DlTransitionPayload): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.callGuarantee(id, payload))),
      postCommission: (id: string, eventDate?: string): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.postCommission(id, eventDate))),
      acknowledge: (id: string): Promise<DlOutcome> =>
        write(() => firstValueFrom(api.acknowledgeAlert(id))),
      /** Runs the daily check now (expiry, renewal notice, release and facility alerts). */
      checkNow: async (): Promise<DlOutcome> => {
        patchState(store, { saving: true });
        try {
          const response = await firstValueFrom(api.checkAlerts());
          patchState(store, { saving: false, lastCheck: response.data });
          await loadAll();
          return DL_OK;
        } catch (error) {
          patchState(store, { saving: false });
          return failureOf(error);
        }
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  PrivateSecurityApiService,
  PsAlarm,
  PsAlarmClosePayload,
  PsAlarmFilters,
  PsAlarmPayload,
  PsAlert,
  PsBillingQuery,
  PsBillingResult,
  PsContract,
  PsContractPayload,
  PsDashboard,
  PsEligibility,
  PsEligibilityQuery,
  PsGuard,
  PsGuardFilters,
  PsGuardPayload,
  PsLicensePayload,
  PsMatrixRow,
  PsPageMeta,
  PsPatrolProgressRow,
  PsScan,
  PsScanFilters,
  PsShift,
  PsShiftPayload,
  PsShiftStatus,
  PsSite,
  PsSitePayload,
  PsTour,
  PsTourPayload,
} from '@core';
import {
  addDays,
  attempt,
  failureOf,
  isoDate,
  PS_OK,
  PsOutcome,
  weekStart,
} from './private-security.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

export interface PsLookupState {
  guards: PsGuard[];
  sites: PsSite[];
  tours: PsTour[];
  contracts: PsContract[];
  loaded: boolean;
}

/** The guards, sites, tours and contracts of the selects of every screen, loaded once. */
export const PsLookupStore = signalStore(
  { providedIn: 'root' },
  withState<PsLookupState>({ guards: [], sites: [], tours: [], contracts: [], loaded: false }),
  withComputed((store) => ({
    activeGuards: computed(() => store.guards().filter((guard) => guard.is_active)),
    activeSites: computed(() => store.sites().filter((site) => site.is_active)),
    activeContracts: computed(() => store.contracts().filter((c) => c.status === 'active')),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [guards, sites, tours, contracts] = await Promise.all([
          firstValueFrom(api.listGuards({ per_page: 200 })),
          firstValueFrom(api.listSites()),
          firstValueFrom(api.listTours()),
          firstValueFrom(api.listContracts({ per_page: 200 })),
        ]);
        patchState(store, {
          guards: guards.data,
          sites: sites.data,
          tours: tours.data,
          contracts: contracts.data,
          loaded: true,
        });
      } catch {
        patchState(store, { guards: [], sites: [], tours: [], contracts: [], loaded: false });
      }
    },
  })),
);

// --- Operations room ---

export interface PsOperationsState {
  dashboard: PsDashboard | null;
  loading: boolean;
  error: PsOutcome | null;
}

export const PsOperationsStore = signalStore(
  withState<PsOperationsState>({ dashboard: null, loading: false, error: null }),
  withComputed((store) => ({
    kpis: computed(() => store.dashboard()?.kpis ?? null),
    alerts: computed(() => store.dashboard()?.open_alerts ?? []),
    activeShifts: computed(() => store.dashboard()?.active_shifts ?? []),
    criticalAlerts: computed(() =>
      (store.dashboard()?.open_alerts ?? []).filter((alert) => alert.severity === 'critical'),
    ),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService)) => {
    const load = async (silent = false): Promise<void> => {
      patchState(store, { loading: !silent, error: null });
      try {
        const response = await firstValueFrom(api.getDashboard());
        patchState(store, { dashboard: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      acknowledgeAlert: async (alert: PsAlert, notes: string | null): Promise<PsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.acknowledgeAlert(alert.id, notes)));
        if (outcome.ok) {
          await load(true);
        }
        return outcome;
      },
      acknowledgeManDown: async (shiftId: string, notes: string | null): Promise<PsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.acknowledgeManDown(shiftId, notes)));
        if (outcome.ok) {
          await load(true);
        }
        return outcome;
      },
    };
  }),
);

// --- Guards and documents ---

export interface PsGuardsState {
  guards: PsGuard[];
  meta: PsPageMeta | null;
  matrix: PsMatrixRow[];
  selected: PsGuard | null;
  filters: PsGuardFilters;
  loading: boolean;
  error: PsOutcome | null;
}

export const PsGuardsStore = signalStore(
  withState<PsGuardsState>({
    guards: [],
    meta: null,
    matrix: [],
    selected: null,
    filters: { per_page: 100 },
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    blocked: computed(() => store.guards().filter((guard) => guard.compliance_level === 'blocked')),
    expiringSoon: computed(() =>
      store.guards().filter((guard) => guard.compliance_level === 'expiring_soon'),
    ),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService), lookups = inject(PsLookupStore)) => {
    const load = async (filters: PsGuardFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listGuards(filters));
        patchState(store, { guards: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { guards: [], loading: false, error: failureOf(error) });
      }
    };

    const refreshSelected = async (): Promise<void> => {
      const current = store.selected();
      if (current === null) {
        return;
      }
      const response = await firstValueFrom(api.getGuard(current.id));
      patchState(store, { selected: response.data });
    };

    return {
      load,
      loadMatrix: async (): Promise<void> => {
        try {
          const response = await firstValueFrom(api.getComplianceMatrix());
          patchState(store, { matrix: response.data });
        } catch {
          patchState(store, { matrix: [] });
        }
      },
      select: async (id: string | null): Promise<void> => {
        if (id === null) {
          patchState(store, { selected: null });
          return;
        }
        try {
          const response = await firstValueFrom(api.getGuard(id));
          patchState(store, { selected: response.data });
        } catch (error) {
          patchState(store, { selected: null, error: failureOf(error) });
        }
      },
      saveGuard: (payload: PsGuardPayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.saveGuard(payload, id));
          patchState(store, {
            guards: upsert(store.guards(), response.data),
            selected: store.selected()?.id === response.data.id ? response.data : store.selected(),
          });
          await lookups.load(true);
        }),
      deleteGuard: (id: string): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteGuard(id));
          patchState(store, {
            guards: store.guards().filter((guard) => guard.id !== id),
            selected: null,
          });
          await lookups.load(true);
        }),
      saveLicense: (
        guardId: string,
        payload: PsLicensePayload,
        licenseId: string | null = null,
      ): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveLicense(guardId, payload, licenseId));
          await refreshSelected();
          await load();
        }),
      deleteLicense: (guardId: string, licenseId: string): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteLicense(guardId, licenseId));
          await refreshSelected();
          await load();
        }),
    };
  }),
);

// --- Shifts ---

export interface PsShiftsState {
  shifts: PsShift[];
  weekStart: string;
  guardId: string | null;
  siteId: string | null;
  loading: boolean;
  error: PsOutcome | null;
}

export const PsShiftsStore = signalStore(
  withState<PsShiftsState>({
    shifts: [],
    weekStart: isoDate(weekStart(new Date())),
    guardId: null,
    siteId: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    weekEnd: computed(() => isoDate(addDays(new Date(`${store.weekStart()}T00:00:00`), 6))),
    manDown: computed(() => store.shifts().filter((shift) => shift.man_down_alert_active)),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.listShifts({
            from: store.weekStart(),
            to: isoDate(addDays(new Date(`${store.weekStart()}T00:00:00`), 6)),
            guard_id: store.guardId() ?? undefined,
            site_id: store.siteId() ?? undefined,
            per_page: 200,
          }),
        );
        patchState(store, { shifts: response.data, loading: false });
      } catch (error) {
        patchState(store, { shifts: [], loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      moveWeek: async (weeks: number): Promise<void> => {
        patchState(store, {
          weekStart: isoDate(addDays(new Date(`${store.weekStart()}T00:00:00`), weeks * 7)),
        });
        await load();
      },
      setFilters: async (guardId: string | null, siteId: string | null): Promise<void> => {
        patchState(store, { guardId, siteId });
        await load();
      },
      saveShift: (payload: PsShiftPayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveShift(payload, id));
          await load();
        }),
      deleteShift: (id: string): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteShift(id));
          patchState(store, { shifts: store.shifts().filter((shift) => shift.id !== id) });
        }),
      changeStatus: (id: string, status: PsShiftStatus, notes: string | null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.changeShiftStatus(id, status, notes));
          patchState(store, { shifts: upsert(store.shifts(), response.data) });
        }),
      triggerManDown: (id: string): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.triggerManDown(id));
          patchState(store, { shifts: upsert(store.shifts(), response.data) });
        }),
      acknowledgeManDown: (id: string, notes: string | null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.acknowledgeManDown(id, notes));
          patchState(store, { shifts: upsert(store.shifts(), response.data) });
        }),
      /** The eligibility of a guard for a service, as the API computes it: null when the call itself fails. */
      checkEligibility: async (
        guardId: string,
        query: PsEligibilityQuery,
      ): Promise<PsEligibility | null> => {
        try {
          return (await firstValueFrom(api.checkEligibility(guardId, query))).data;
        } catch {
          return null;
        }
      },
    };
  }),
);

// --- Patrols ---

export interface PsPatrolsState {
  tours: PsTour[];
  scans: PsScan[];
  scanMeta: PsPageMeta | null;
  scanFilters: PsScanFilters;
  progress: PsPatrolProgressRow[];
  loading: boolean;
  error: PsOutcome | null;
}

export const PsPatrolsStore = signalStore(
  withState<PsPatrolsState>({
    tours: [],
    scans: [],
    scanMeta: null,
    scanFilters: { per_page: 50 },
    progress: [],
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    anomalies: computed(() =>
      store
        .scans()
        .filter((scan) => ['out_of_sequence', 'geofence_mismatch', 'missed'].includes(scan.scan_status)),
    ),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService), lookups = inject(PsLookupStore)) => {
    const loadScans = async (filters: PsScanFilters = store.scanFilters()): Promise<void> => {
      patchState(store, { loading: true, error: null, scanFilters: filters });
      try {
        const response = await firstValueFrom(api.listScans(filters));
        patchState(store, { scans: response.data, scanMeta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { scans: [], loading: false, error: failureOf(error) });
      }
    };

    const loadTours = async (): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listTours());
        patchState(store, { tours: response.data });
      } catch (error) {
        patchState(store, { tours: [], error: failureOf(error) });
      }
    };

    return {
      loadTours,
      loadScans,
      saveTour: (payload: PsTourPayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveTour(payload, id));
          await loadTours();
          await lookups.load(true);
        }),
      deleteTour: (id: string): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteTour(id));
          patchState(store, { tours: store.tours().filter((tour) => tour.id !== id) });
          await lookups.load(true);
        }),
      loadProgress: async (shiftId: string | null): Promise<void> => {
        if (shiftId === null) {
          patchState(store, { progress: [] });
          return;
        }
        try {
          const response = await firstValueFrom(api.getPatrolProgress(shiftId));
          patchState(store, { progress: response.data });
        } catch {
          patchState(store, { progress: [] });
        }
      },
      /** Runs the missed checkpoint evaluation; the answer is how many checkpoints were reported, null on failure. */
      evaluateMissed: async (): Promise<{ outcome: PsOutcome; missed: number }> => {
        try {
          const response = await firstValueFrom(api.evaluateMissedCheckpoints());
          await loadScans();
          return { outcome: PS_OK, missed: Number(response.meta?.['missed'] ?? response.data.length) };
        } catch (error) {
          return { outcome: failureOf(error), missed: 0 };
        }
      },
    };
  }),
);

// --- Alarm interventions ---

export interface PsAlarmsState {
  alarms: PsAlarm[];
  meta: PsPageMeta | null;
  filters: PsAlarmFilters;
  selected: PsAlarm | null;
  loading: boolean;
  error: PsOutcome | null;
}

export const PsAlarmsStore = signalStore(
  withState<PsAlarmsState>({
    alarms: [],
    meta: null,
    filters: { per_page: 50 },
    selected: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    open: computed(() => store.alarms().filter((alarm) => alarm.intervention_closed_at === null)),
    breached: computed(() => store.alarms().filter((alarm) => alarm.sla_met === false)),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService)) => {
    const keep = (alarm: PsAlarm): void => {
      patchState(store, {
        alarms: upsert(store.alarms(), alarm),
        selected: store.selected()?.id === alarm.id ? alarm : store.selected(),
      });
    };

    return {
      load: async (filters: PsAlarmFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, error: null, filters });
        try {
          const response = await firstValueFrom(api.listAlarms(filters));
          patchState(store, { alarms: response.data, meta: response.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { alarms: [], loading: false, error: failureOf(error) });
        }
      },
      /** Opens a report with the signature, which the list leaves out. */
      select: async (id: string | null): Promise<void> => {
        if (id === null) {
          patchState(store, { selected: null });
          return;
        }
        try {
          patchState(store, { selected: (await firstValueFrom(api.getAlarm(id))).data });
        } catch (error) {
          patchState(store, { selected: null, error: failureOf(error) });
        }
      },
      saveAlarm: (payload: PsAlarmPayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.saveAlarm(payload, id));
          keep(response.data);
          if (id === null) {
            patchState(store, { selected: response.data });
          }
        }),
      dispatch: (
        id: string,
        guardId: string,
        dispatchedAt: string | null,
        shiftId: string | null,
      ): Promise<PsOutcome> =>
        attempt(async () => {
          keep((await firstValueFrom(api.dispatchAlarm(id, guardId, dispatchedAt, shiftId))).data);
        }),
      arrive: (id: string, arrivedAt: string | null): Promise<PsOutcome> =>
        attempt(async () => {
          keep((await firstValueFrom(api.arriveAlarm(id, arrivedAt))).data);
        }),
      close: (id: string, payload: PsAlarmClosePayload): Promise<PsOutcome> =>
        attempt(async () => {
          keep((await firstValueFrom(api.closeAlarm(id, payload))).data);
        }),
      sign: (id: string, signature: string, signerName: string): Promise<PsOutcome> =>
        attempt(async () => {
          keep((await firstValueFrom(api.signAlarm(id, signature, signerName))).data);
        }),
    };
  }),
);

// --- Contracts and sites ---

export interface PsContractsState {
  contracts: PsContract[];
  sites: PsSite[];
  loading: boolean;
  error: PsOutcome | null;
}

export const PsContractsStore = signalStore(
  withState<PsContractsState>({ contracts: [], sites: [], loading: false, error: null }),
  withMethods((store, api = inject(PrivateSecurityApiService), lookups = inject(PsLookupStore)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [contracts, sites] = await Promise.all([
          firstValueFrom(api.listContracts({ per_page: 200 })),
          firstValueFrom(api.listSites()),
        ]);
        patchState(store, { contracts: contracts.data, sites: sites.data, loading: false });
      } catch (error) {
        patchState(store, { contracts: [], sites: [], loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      saveContract: (payload: PsContractPayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.saveContract(payload, id));
          patchState(store, { contracts: upsert(store.contracts(), response.data) });
          await lookups.load(true);
        }),
      deleteContract: (id: string): Promise<PsOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteContract(id));
          patchState(store, { contracts: store.contracts().filter((contract) => contract.id !== id) });
          await lookups.load(true);
        }),
      saveSite: (payload: PsSitePayload, id: string | null = null): Promise<PsOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.saveSite(payload, id));
          patchState(store, { sites: upsert(store.sites(), response.data) });
          await lookups.load(true);
        }),
    };
  }),
);

// --- Billing ---

export interface PsBillingState {
  preview: PsBillingResult | null;
  generated: PsBillingResult | null;
  loading: boolean;
  error: PsOutcome | null;
}

export const PsBillingStore = signalStore(
  withState<PsBillingState>({ preview: null, generated: null, loading: false, error: null }),
  withComputed((store) => ({
    readyPlans: computed(() =>
      (store.preview()?.contracts ?? []).filter((plan) => plan.status === 'ready'),
    ),
  })),
  withMethods((store, api = inject(PrivateSecurityApiService)) => ({
    requestPreview: async (query: PsBillingQuery): Promise<PsOutcome> => {
      patchState(store, { loading: true, error: null, generated: null });
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(api.previewBilling(query));
        patchState(store, { preview: response.data });
      });
      patchState(store, { loading: false, error: outcome.ok ? null : outcome });
      return outcome;
    },
    generate: async (query: PsBillingQuery): Promise<PsOutcome> => {
      patchState(store, { loading: true, error: null });
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(api.generateBilling(query));
        patchState(store, { generated: response.data });
      });
      patchState(store, { loading: false, error: outcome.ok ? null : outcome });
      return outcome;
    },
    reset: (): void => patchState(store, { preview: null, generated: null, error: null }),
  })),
);

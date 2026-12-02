import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ScAnesthesiaRecord,
  ScAvailability,
  ScBillingProfile,
  ScBillingProfilePayload,
  ScBoard,
  ScBookingPayload,
  ScCatalogs,
  ScChecklist,
  ScChecklistAnswer,
  ScChecklistPhase,
  ScClaim,
  ScCountsPayload,
  ScDashboard,
  ScDictionary,
  ScDoctorPortal,
  ScDrug,
  ScDrugPayload,
  ScExportFile,
  ScExportOptions,
  ScFeeOverviewRow,
  ScFeeSplit,
  ScFlowType,
  ScImplantLog,
  ScImplantPayload,
  ScKit,
  ScKitCycle,
  ScMasterEntity,
  ScMasterRecord,
  ScPageMeta,
  ScPayerInput,
  ScProcedure,
  ScProcedureFilters,
  ScRoom,
  ScSchedulePayload,
  ScSettlement,
  ScSplitResult,
  ScStaff,
  ScSterilizePayload,
  SurgeryClinicApiService,
} from '@core';
import { attempt, SC_OK, ScOutcome, failureOf, todayIso } from './surgery-clinic.util';

// --- Lookups (dictionary catalogs and the master data the selects need) ---

export interface ScLookupState {
  dictionary: ScDictionary | null;
  rooms: ScRoom[];
  staff: ScStaff[];
  kits: ScKit[];
  loaded: boolean;
}

/** Catalogs of the dictionary and the active rooms, staff and kits, loaded once. */
export const SurgeryLookupStore = signalStore(
  { providedIn: 'root' },
  withState<ScLookupState>({ dictionary: null, rooms: [], staff: [], kits: [], loaded: false }),
  withComputed((store) => ({
    catalogs: computed<ScCatalogs | null>(() => {
      const catalogs = store.dictionary()?.catalogs;

      return catalogs && 'tariff_codes' in catalogs ? (catalogs as ScCatalogs) : null;
    }),
    operatingRooms: computed(() =>
      store.rooms().filter((room) => room.room_type === 'operating_room' && room.is_active),
    ),
    recoveryBeds: computed(() =>
      store.rooms().filter((room) => room.room_type === 'recovery_bed' && room.is_active),
    ),
    staffOf: computed(
      () =>
        (role: string): ScStaff[] =>
          store.staff().filter((member) => member.is_active && member.role === role),
    ),
  })),
  withMethods((store, api = inject(SurgeryClinicApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [dictionary, rooms, staff, kits] = await Promise.all([
          firstValueFrom(api.getDictionary()),
          firstValueFrom(api.listMaster<ScRoom>('rooms')),
          firstValueFrom(api.listMaster<ScStaff>('staff')),
          firstValueFrom(api.listMaster<ScKit>('kits')),
        ]);
        patchState(store, {
          dictionary: dictionary.data,
          rooms: rooms.data,
          staff: staff.data,
          kits: kits.data,
          loaded: true,
        });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- Dashboard and procedure list ---

export interface ScDashboardState {
  dashboard: ScDashboard | null;
  procedures: ScProcedure[];
  meta: ScPageMeta | null;
  loading: boolean;
  error: ScOutcome | null;
}

export const SurgeryDashboardStore = signalStore(
  withState<ScDashboardState>({
    dashboard: null,
    procedures: [],
    meta: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => ({
    load: async (filters: ScProcedureFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [dashboard, procedures] = await Promise.all([
          firstValueFrom(api.getDashboard()),
          firstValueFrom(api.listProcedures(filters)),
        ]);
        patchState(store, {
          dashboard: dashboard.data,
          procedures: procedures.data,
          meta: procedures.meta ?? null,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
  })),
);

// --- Synoptic board and booking ---

export interface ScBoardState {
  board: ScBoard | null;
  date: string;
  availability: ScAvailability | null;
  loading: boolean;
  checking: boolean;
  error: ScOutcome | null;
}

export const SurgeryBoardStore = signalStore(
  withState<ScBoardState>({
    board: null,
    date: todayIso(),
    availability: null,
    loading: false,
    checking: false,
    error: null,
  }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => {
    const load = async (date: string | null = null): Promise<void> => {
      const day = date ?? store.date();
      patchState(store, { loading: true, error: null, date: day });
      try {
        const board = await firstValueFrom(api.getBoard(day));
        patchState(store, { board: board.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Real-time availability preview of a booking (nothing is saved). */
      checkAvailability: async (
        payload: ScBookingPayload,
        ignoreProcedureId: string | null = null,
      ): Promise<void> => {
        patchState(store, { checking: true });
        try {
          const result = await firstValueFrom(api.checkAvailability(payload, ignoreProcedureId));
          patchState(store, { availability: result.data, checking: false });
        } catch (error) {
          patchState(store, { checking: false, availability: null, error: failureOf(error) });
        }
      },
      clearAvailability: (): void => patchState(store, { availability: null }),
      schedule: async (payload: ScSchedulePayload): Promise<ScOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.scheduleProcedure(payload)));
        if (outcome.ok) {
          await load();
        }

        return outcome;
      },
      reschedule: async (id: string, payload: Partial<ScBookingPayload>): Promise<ScOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.rescheduleProcedure(id, payload)));
        if (outcome.ok) {
          await load();
        }

        return outcome;
      },
      cancel: async (id: string, reason: string | null): Promise<ScOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.cancelProcedure(id, reason)));
        if (outcome.ok) {
          await load();
        }

        return outcome;
      },
    };
  }),
);

// --- Operating room registry of one procedure ---

export interface ScProcedureState {
  procedure: ScProcedure | null;
  checklists: ScChecklist[];
  implants: ScImplantLog[];
  drugs: ScDrug[];
  register: ScDrug[];
  lastImplant: ScImplantLog | null;
  loading: boolean;
  busy: boolean;
  error: ScOutcome | null;
}

export const SurgeryProcedureStore = signalStore(
  withState<ScProcedureState>({
    procedure: null,
    checklists: [],
    implants: [],
    drugs: [],
    register: [],
    lastImplant: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    checklistOf: computed(
      () =>
        (phase: ScChecklistPhase): ScChecklist | undefined =>
          store.checklists().find((checklist) => checklist.phase === phase),
    ),
  })),
  withMethods((store, api = inject(SurgeryClinicApiService)) => {
    const reload = async (id: string): Promise<void> => {
      const [procedure, checklists, implants, drugs] = await Promise.all([
        firstValueFrom(api.getProcedure(id)),
        firstValueFrom(api.getChecklists(id)),
        firstValueFrom(api.listImplants(id)),
        firstValueFrom(api.listDrugs(id)),
      ]);
      patchState(store, {
        procedure: procedure.data,
        checklists: checklists.data,
        implants: implants.data,
        drugs: drugs.data,
      });
    };

    /** Runs a write on the open procedure, then refreshes the whole registry. */
    const write = async (work: () => Promise<unknown>): Promise<ScOutcome> => {
      const id = store.procedure()?.id;
      patchState(store, { busy: true });
      const outcome = await attempt(work);
      if (outcome.ok && id) {
        try {
          await reload(id);
        } catch (error) {
          patchState(store, { busy: false, error: failureOf(error) });

          return outcome;
        }
      }
      patchState(store, { busy: false });

      return outcome;
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await reload(id);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      advance: (target: 'checked_in' | 'in_surgery' | 'completed'): Promise<ScOutcome> =>
        write(() => firstValueFrom(api.advanceProcedure(store.procedure()?.id ?? '', target))),
      signPhase: (phase: ScChecklistPhase, items: ScChecklistAnswer[]): Promise<ScOutcome> =>
        write(() =>
          firstValueFrom(api.completeChecklist(store.procedure()?.id ?? '', phase, items)),
        ),
      recordCounts: (payload: ScCountsPayload): Promise<ScOutcome> =>
        write(() => firstValueFrom(api.recordCounts(store.procedure()?.id ?? '', payload))),
      saveAnesthesia: (record: ScAnesthesiaRecord): Promise<ScOutcome> =>
        write(() => firstValueFrom(api.saveAnesthesia(store.procedure()?.id ?? '', record))),
      logDrug: (payload: ScDrugPayload): Promise<ScOutcome> =>
        write(() => firstValueFrom(api.logDrug(store.procedure()?.id ?? '', payload))),
      logImplant: async (payload: ScImplantPayload): Promise<ScOutcome> => {
        const outcome = await write(async () => {
          const log = await firstValueFrom(api.logImplant(store.procedure()?.id ?? '', payload));
          patchState(store, { lastImplant: log.data });
        });
        if (!outcome.ok) {
          patchState(store, { lastImplant: null });
        }

        return outcome;
      },
      loadRegister: async (from: string | null = null, to: string | null = null): Promise<void> => {
        try {
          const register = await firstValueFrom(api.getNarcoticsRegister(from, to));
          patchState(store, { register: register.data });
        } catch (error) {
          patchState(store, { error: failureOf(error) });
        }
      },
    };
  }),
);

// --- Billing center of one procedure ---

export interface ScBillingState {
  procedure: ScProcedure | null;
  claims: ScClaim[];
  preview: ScSplitResult | null;
  profile: ScBillingProfile | null;
  files: ScExportFile[];
  loading: boolean;
  busy: boolean;
  error: ScOutcome | null;
}

export const SurgeryBillingStore = signalStore(
  withState<ScBillingState>({
    procedure: null,
    claims: [],
    preview: null,
    profile: null,
    files: [],
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => {
    const loadClaims = async (id: string): Promise<void> => {
      const [procedure, claims] = await Promise.all([
        firstValueFrom(api.getProcedure(id)),
        firstValueFrom(api.listClaims(id)),
      ]);
      patchState(store, { procedure: procedure.data, claims: claims.data });
    };
    const procedureId = (): string => store.procedure()?.id ?? '';

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null, files: [], preview: null });
        try {
          const profile = await firstValueFrom(api.getBillingProfile());
          patchState(store, { profile: profile.data });
          await loadClaims(id);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      /** Live breakdown of the amount between the payers; a refusal is shown, the previous breakdown stays. */
      previewSplit: async (payers: ScPayerInput[]): Promise<ScOutcome> => {
        const outcome = await attempt(async () => {
          const result = await firstValueFrom(api.previewBilling(procedureId(), payers));
          patchState(store, { preview: result.data });
        });

        return outcome;
      },
      saveSplit: async (payers: ScPayerInput[]): Promise<ScOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.splitBilling(procedureId(), payers));
          await loadClaims(procedureId());
        });
        patchState(store, { busy: false });

        return outcome;
      },
      invoice: async (payerContacts: Record<string, string>): Promise<ScOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.invoiceClaims(procedureId(), payerContacts));
          await loadClaims(procedureId());
        });
        patchState(store, { busy: false });

        return outcome;
      },
      generate: async (flow: ScFlowType, options: ScExportOptions): Promise<ScOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const files = await firstValueFrom(api.exportFlow(procedureId(), flow, options));
          patchState(store, { files: files.data });
          await loadClaims(procedureId());
        });
        patchState(store, { busy: false });

        return outcome;
      },
      saveProfile: async (payload: ScBillingProfilePayload): Promise<ScOutcome> =>
        attempt(async () => {
          const profile = await firstValueFrom(api.saveBillingProfile(payload));
          patchState(store, { profile: profile.data });
        }),
      calculateFees: async (): Promise<ScOutcome> =>
        attempt(() => firstValueFrom(api.calculateFees(procedureId()))),
      downloadPayload: (claimId: string) => api.downloadPayload(claimId),
    };
  }),
);

// --- Fees administration ---

export interface ScFeesState {
  overview: ScFeeOverviewRow[];
  splits: ScFeeSplit[];
  settlements: ScSettlement[];
  loading: boolean;
  busy: boolean;
  error: ScOutcome | null;
}

export const SurgeryFeesStore = signalStore(
  withState<ScFeesState>({
    overview: [],
    splits: [],
    settlements: [],
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => {
    const load = async (filters: Record<string, string | null> = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [overview, splits, settlements] = await Promise.all([
          firstValueFrom(api.getFeeOverview()),
          firstValueFrom(api.listFeeSplits({ per_page: 100, ...filters })),
          firstValueFrom(api.listSettlements()),
        ]);
        patchState(store, {
          overview: overview.data,
          splits: splits.data,
          settlements: settlements.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };
    const run = async (work: () => Promise<unknown>): Promise<ScOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(work);
      if (outcome.ok) {
        await load();
      }
      patchState(store, { busy: false });

      return outcome;
    };

    return {
      load,
      reconcile: (): Promise<ScOutcome> => run(() => firstValueFrom(api.reconcileFees())),
      settle: (staffId: string): Promise<ScOutcome> =>
        run(() => firstValueFrom(api.settleFees(staffId))),
      calculate: (procedureId: string): Promise<ScOutcome> =>
        run(() => firstValueFrom(api.calculateFees(procedureId))),
    };
  }),
);

// --- Master data ---

export interface ScMasterState {
  entity: ScMasterEntity;
  records: ScMasterRecord[];
  cycles: ScKitCycle[];
  loading: boolean;
  error: ScOutcome | null;
}

export const SurgeryMasterStore = signalStore(
  withState<ScMasterState>({
    entity: 'rooms',
    records: [],
    cycles: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => {
    const load = async (entity: ScMasterEntity | null = null): Promise<void> => {
      const target = entity ?? store.entity();
      patchState(store, { entity: target, loading: true, error: null, records: [] });
      try {
        const list = await firstValueFrom(api.listMaster<ScMasterRecord>(target));
        patchState(store, { records: list.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };
    const run = async (work: () => Promise<unknown>): Promise<ScOutcome> => {
      const outcome = await attempt(work);
      if (outcome.ok) {
        await load();
      }

      return outcome;
    };

    return {
      load,
      save: (payload: Record<string, unknown>, id: string | null): Promise<ScOutcome> =>
        run(() => firstValueFrom(api.saveMaster(store.entity(), payload, id))),
      remove: (id: string): Promise<ScOutcome> =>
        run(() => firstValueFrom(api.deleteMaster(store.entity(), id))),
      sterilize: (id: string, payload: ScSterilizePayload): Promise<ScOutcome> =>
        run(() => firstValueFrom(api.sterilizeKit(id, payload))),
      loadCycles: async (id: string): Promise<void> => {
        try {
          const cycles = await firstValueFrom(api.listKitCycles(id));
          patchState(store, { cycles: cycles.data });
        } catch (error) {
          patchState(store, { error: failureOf(error) });
        }
      },
    };
  }),
);

// --- Doctor portal ---

export interface ScPortalState {
  portal: ScDoctorPortal | null;
  loading: boolean;
  error: ScOutcome | null;
}

export const SurgeryPortalStore = signalStore(
  withState<ScPortalState>({ portal: null, loading: false, error: null }),
  withMethods((store, api = inject(SurgeryClinicApiService)) => ({
    load: async (staffMemberId: string | null = null): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [portal] = await Promise.all([
          firstValueFrom(api.getDoctorPortal(staffMemberId)),
          firstValueFrom(api.getDoctorDictionary()),
        ]);
        patchState(store, { portal: portal.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
  })),
);

export { SC_OK };

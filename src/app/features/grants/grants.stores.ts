import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  GrAuditorPayload,
  GrBalance,
  GrCatalogs,
  GrDashboard,
  GrDeferredIncome,
  GrDictionary,
  GrDossier,
  GrDossierPayload,
  GrGsePayload,
  GrInterconnectionPayload,
  GrInvoiceCheck,
  GrInvoiceFilters,
  GrMatrixRow,
  GrMilestone,
  GrPageMeta,
  GrPartnerPayment,
  GrPartnerPaymentPayload,
  GrProject,
  GrProjectFilters,
  GrProjectPayload,
  GrQuota,
  GrRegularizationDocument,
  GrScanPayload,
  GrSignatureRole,
  GrSimulation,
  GrTimesheetPayload,
  GrantsApiService,
} from '@core';
import { attempt, GrOutcome, failureOf } from './grants.util';

// --- Lookups ---

export interface GrLookupState {
  dictionary: GrDictionary | null;
  loaded: boolean;
}

/** Catalogs of the dictionary (Innosuisse caps, F24 codes, partners, project types), loaded once. */
export const GrantsLookupStore = signalStore(
  { providedIn: 'root' },
  withState<GrLookupState>({ dictionary: null, loaded: false }),
  withComputed((store) => ({
    catalogs: computed<GrCatalogs | null>(() => store.dictionary()?.catalogs ?? null),
  })),
  withMethods((store, api = inject(GrantsApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const dictionary = await firstValueFrom(api.getDictionary());
        patchState(store, { dictionary: dictionary.data, loaded: true });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- Dashboard ---

export interface GrDashboardState {
  dashboard: GrDashboard | null;
  loading: boolean;
  error: GrOutcome | null;
}

/** Cruscotto finanza agevolata: KPI cards, five pillar traffic light of every asset, Swiss balances. */
export const GrantsDashboardStore = signalStore(
  withState<GrDashboardState>({ dashboard: null, loading: false, error: null }),
  withMethods((store, api = inject(GrantsApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getDashboard());
        patchState(store, { dashboard: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
  })),
);

// --- Projects ---

export interface GrProjectsState {
  items: GrProject[];
  meta: GrPageMeta | null;
  filters: GrProjectFilters;
  loading: boolean;
  error: GrOutcome | null;
}

export const GrantsProjectsStore = signalStore(
  withState<GrProjectsState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withMethods((store, api = inject(GrantsApiService)) => {
    const load = async (filters: GrProjectFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listProjects(filters));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      save: async (payload: GrProjectPayload, id?: string): Promise<GrOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.saveProject(payload, id)));
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      remove: async (id: string): Promise<GrOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.deleteProject(id)));
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
    };
  }),
);

// --- Dossier and calculator ---

export interface GrDossierState {
  dossier: GrDossier | null;
  simulation: GrSimulation | null;
  loading: boolean;
  error: GrOutcome | null;
}

/** One Transizione 5.0 dossier: the calculator, the GSE steps, the auditor certification and the closure. */
export const GrantsDossierStore = signalStore(
  withState<GrDossierState>({ dossier: null, simulation: null, loading: false, error: null }),
  withComputed((store) => ({
    pillars: computed(() => store.dossier()?.compliance_pillars_state?.pillars ?? null),
    isClosed: computed(() => store.dossier()?.status === 'closed'),
  })),
  withMethods((store, api = inject(GrantsApiService)) => {
    const adopt = (dossier: GrDossier): void => patchState(store, { dossier });
    const write = async (work: () => Promise<GrDossier>): Promise<GrOutcome> =>
      attempt(async () => adopt(await work()));

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.getDossier(id));
          patchState(store, { dossier: response.data, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      loadForProject: async (projectId: string): Promise<void> => {
        patchState(store, { loading: true, error: null, dossier: null });
        try {
          const list = await firstValueFrom(api.listDossiers({ project_id: projectId }));
          patchState(store, { dossier: list.data[0] ?? null, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      simulate: async (payload: GrDossierPayload): Promise<GrOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.simulate(payload));
          patchState(store, { simulation: response.data });
        }),
      create: (projectId: string, payload: GrDossierPayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.createDossier(projectId, payload))).data),
      update: (id: string, payload: GrDossierPayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.updateDossier(id, payload))).data),
      exAnte: (id: string, payload: GrGsePayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.exAnte(id, payload))).data),
      interconnection: (id: string, payload: GrInterconnectionPayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.interconnection(id, payload))).data),
      exPost: (id: string, payload: GrGsePayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.exPost(id, payload))).data),
      auditor: (id: string, payload: GrAuditorPayload): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.auditorCertification(id, payload))).data),
      close: (id: string): Promise<GrOutcome> =>
        write(async () => (await firstValueFrom(api.closeDossier(id))).data),
    };
  }),
);

// --- FatturaPA compliance inspector ---

export interface GrInspectorState {
  items: GrInvoiceCheck[];
  meta: GrPageMeta | null;
  filters: GrInvoiceFilters;
  selected: GrInvoiceCheck | null;
  loading: boolean;
  error: GrOutcome | null;
}

export const GrantsInspectorStore = signalStore(
  withState<GrInspectorState>({
    items: [],
    meta: null,
    filters: {},
    selected: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    openCount: computed(
      () =>
        store
          .items()
          .filter((item) =>
            ['missing_cup', 'missing_clause', 'missing_both'].includes(item.compliance_status),
          ).length,
    ),
  })),
  withMethods((store, api = inject(GrantsApiService)) => {
    const load = async (filters: GrInvoiceFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listInvoiceChecks(filters));
        patchState(store, { items: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };
    const adopt = async (check: GrInvoiceCheck): Promise<void> => {
      patchState(store, { selected: check });
      await load();
    };

    return {
      load,
      select: (check: GrInvoiceCheck | null): void => patchState(store, { selected: check }),
      scan: (payload: GrScanPayload): Promise<GrOutcome> =>
        attempt(async () => adopt((await firstValueFrom(api.scanInvoice(payload))).data)),
      draft: (
        id: string,
        type: GrRegularizationDocument,
        notes: string | null,
      ): Promise<GrOutcome> =>
        attempt(async () =>
          adopt((await firstValueFrom(api.draftRegularization(id, type, notes))).data),
        ),
      complete: (id: string, notes: string | null): Promise<GrOutcome> =>
        attempt(async () =>
          adopt((await firstValueFrom(api.completeRegularization(id, notes))).data),
        ),
    };
  }),
);

// --- Timesheets ---

export interface GrTimesheetState {
  rows: GrMatrixRow[];
  balance: GrBalance | null;
  milestones: GrMilestone[];
  payments: GrPartnerPayment[];
  loading: boolean;
  error: GrOutcome | null;
}

export const GrantsTimesheetStore = signalStore(
  withState<GrTimesheetState>({
    rows: [],
    balance: null,
    milestones: [],
    payments: [],
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    totalEligibleCost: computed(() =>
      store.rows().reduce((sum, row) => sum + row.total_eligible_cost, 0),
    ),
    blockedCount: computed(() => store.rows().filter((row) => !row.double_dipping_verified).length),
  })),
  withMethods((store, api = inject(GrantsApiService)) => {
    let period: { projectId: string; year: number; month: number } | null = null;

    const reload = async (): Promise<void> => {
      if (!period) {
        return;
      }
      const current = period;
      patchState(store, { loading: true, error: null });
      try {
        const [matrix, balance] = await Promise.all([
          firstValueFrom(api.getMatrix(current.projectId, current.year, current.month)),
          firstValueFrom(api.getBalance(current.projectId)),
        ]);
        patchState(store, { rows: matrix.data, balance: balance.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };
    const after = async (work: () => Promise<unknown>): Promise<GrOutcome> => {
      const outcome = await attempt(work);
      if (outcome.ok) {
        await reload();
      }
      return outcome;
    };

    return {
      open: async (projectId: string, year: number, month: number): Promise<void> => {
        period = { projectId, year, month };
        await reload();
      },
      loadSwiss: async (projectId: string): Promise<void> => {
        try {
          const [milestones, payments] = await Promise.all([
            firstValueFrom(api.listMilestones(projectId)),
            firstValueFrom(api.listPartnerPayments(projectId)),
          ]);
          patchState(store, { milestones: milestones.data, payments: payments.data });
        } catch (error) {
          patchState(store, { error: failureOf(error) });
        }
      },
      save: (payload: GrTimesheetPayload, id?: string): Promise<GrOutcome> =>
        after(() => firstValueFrom(api.saveTimesheet(payload, id))),
      submit: (id: string): Promise<GrOutcome> =>
        after(() => firstValueFrom(api.submitTimesheet(id))),
      sign: (id: string, role: GrSignatureRole): Promise<GrOutcome> =>
        after(() => firstValueFrom(api.signTimesheet(id, role))),
      certify: (id: string): Promise<GrOutcome> =>
        after(() => firstValueFrom(api.certifyTimesheet(id))),
      remove: (id: string): Promise<GrOutcome> =>
        after(() => firstValueFrom(api.deleteTimesheet(id))),
      addPayment: async (
        projectId: string,
        payload: GrPartnerPaymentPayload,
      ): Promise<GrOutcome> => {
        const outcome = await attempt(() =>
          firstValueFrom(api.addPartnerPayment(projectId, payload)),
        );
        if (outcome.ok) {
          const [payments, balance] = await Promise.all([
            firstValueFrom(api.listPartnerPayments(projectId)),
            firstValueFrom(api.getBalance(projectId)),
          ]);
          patchState(store, { payments: payments.data, balance: balance.data });
        }
        return outcome;
      },
    };
  }),
);

// --- OIC 16 schedule and F24 quotas ---

export interface GrScheduleState {
  deferred: GrDeferredIncome[];
  quotas: GrQuota[];
  loading: boolean;
  error: GrOutcome | null;
}

export const GrantsScheduleStore = signalStore(
  withState<GrScheduleState>({ deferred: [], quotas: [], loading: false, error: null }),
  withComputed((store) => ({
    totalRecognized: computed(() =>
      store.deferred().reduce((sum, row) => sum + row.grant_revenue_recognized_amount, 0),
    ),
    availableCeiling: computed(() =>
      store
        .quotas()
        .filter((quota) => quota.unlock_condition_met)
        .reduce((sum, quota) => sum + quota.available_balance, 0),
    ),
    lockedCeiling: computed(() =>
      store
        .quotas()
        .filter((quota) => !quota.unlock_condition_met)
        .reduce((sum, quota) => sum + quota.available_balance, 0),
    ),
  })),
  withMethods((store, api = inject(GrantsApiService)) => {
    const load = async (dossierId: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [deferred, quotas] = await Promise.all([
          firstValueFrom(api.getDeferredIncome(dossierId)),
          firstValueFrom(api.listQuotas({ dossier_id: dossierId })),
        ]);
        patchState(store, { deferred: deferred.data, quotas: quotas.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      sync: (dossierId: string, firstYear: number | null): Promise<GrOutcome> =>
        attempt(async () => {
          const response = await firstValueFrom(api.syncDossier(dossierId, firstYear));
          patchState(store, {
            deferred: response.data.deferred_income,
            quotas: response.data.quotas,
          });
        }),
      utilize: async (dossierId: string, quotaId: string, amount: number): Promise<GrOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.utilizeQuota(quotaId, amount)));
        if (outcome.ok) {
          await load(dossierId);
        }
        return outcome;
      },
    };
  }),
);

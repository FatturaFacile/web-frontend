import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  MspAdjustmentPayload,
  MspApiService,
  MspAsset,
  MspAssetFilters,
  MspAssetPayload,
  MspAssetStatus,
  MspCloudFilters,
  MspCloudPayload,
  MspCloudSubscription,
  MspContract,
  MspContractFilters,
  MspContractPayload,
  MspDashboard,
  MspDeduction,
  MspDistributorInvoice,
  MspDistributorInvoicePayload,
  MspFinding,
  MspFixPayload,
  MspLedgerFilters,
  MspPageMeta,
  MspPendingBillingGroup,
  MspReconciliationRun,
  MspReleaseNote,
  MspReleaseNotePayload,
  MspRenewContractPayload,
  MspRenewalPreview,
  MspRenewalProposal,
  MspSeatChangePayload,
  MspSeatEvent,
  MspSlaCredit,
  MspSlaCreditPayload,
  MspSlaMatrix,
  MspSlaMatrixPayload,
  MspSlaScanResult,
  MspSlaTicketFilters,
  MspTicketSla,
  MspTopUpPayload,
} from '@core';
import { attempt, failureOf, MspOutcome } from './msp.util';

/** Replaces the item with the same id, or puts the new one first. */
export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

export interface MspLookupState {
  slaMatrices: MspSlaMatrix[];
  loaded: boolean;
}

/** The SLA matrices the selects of the forms offer, loaded once. */
export const MspLookupStore = signalStore(
  { providedIn: 'root' },
  withState<MspLookupState>({ slaMatrices: [], loaded: false }),
  withComputed((store) => ({
    activeMatrices: computed(() => store.slaMatrices().filter((matrix) => matrix.is_active)),
  })),
  withMethods((store, api = inject(MspApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const matrices = (await firstValueFrom(api.listSlaMatrices())).data;
        patchState(store, { slaMatrices: matrices, loaded: true });
      } catch {
        patchState(store, { slaMatrices: [], loaded: false });
      }
    },
  })),
);

// --- Dashboard ---

export interface MspDashboardState {
  dashboard: MspDashboard | null;
  loading: boolean;
  snapshotting: boolean;
  error: MspOutcome | null;
}

export const MspDashboardStore = signalStore(
  withState<MspDashboardState>({
    dashboard: null,
    loading: false,
    snapshotting: false,
    error: null,
  }),
  withMethods((store, api = inject(MspApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const dashboard = (await firstValueFrom(api.getDashboard())).data;
        patchState(store, { dashboard, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Stores today's KPI figures in the history that feeds the trend chart, then reads the dashboard again. */
      takeSnapshot: async (): Promise<MspOutcome> => {
        patchState(store, { snapshotting: true });
        const outcome = await attempt(() => firstValueFrom(api.takeKpiSnapshot()));
        patchState(store, { snapshotting: false });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
    };
  }),
);

// --- Contracts list ---

export interface MspContractsState {
  items: MspContract[];
  meta: MspPageMeta | null;
  loading: boolean;
  error: MspOutcome | null;
}

export const MspContractsStore = signalStore(
  withState<MspContractsState>({ items: [], meta: null, loading: false, error: null }),
  withMethods((store, api = inject(MspApiService)) => ({
    load: async (filters: MspContractFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listContracts(filters));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { items: [], meta: null, loading: false, error: failureOf(error) });
      }
    },
    save: (payload: MspContractPayload, id: string | null): Promise<MspOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveContract(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<MspOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteContract(id));
        patchState(store, { items: store.items().filter((contract) => contract.id !== id) });
      }),
    activate: (id: string): Promise<MspOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.activateContract(id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
  })),
);

// --- Contract detail: Monte Ore ledger, adjustments and renewal ---

export interface MspContractDetailState {
  contract: MspContract | null;
  ledger: MspDeduction[];
  ledgerMeta: MspPageMeta | null;
  proposals: MspRenewalProposal[];
  renewal: MspRenewalPreview | null;
  loading: boolean;
  ledgerLoading: boolean;
  error: MspOutcome | null;
}

export const MspContractDetailStore = signalStore(
  withState<MspContractDetailState>({
    contract: null,
    ledger: [],
    ledgerMeta: null,
    proposals: [],
    renewal: null,
    loading: false,
    ledgerLoading: false,
    error: null,
  }),
  withMethods((store, api = inject(MspApiService)) => {
    const loadLedger = async (id: string, filters: MspLedgerFilters = {}): Promise<void> => {
      patchState(store, { ledgerLoading: true });
      try {
        const page = await firstValueFrom(api.listLedger(id, filters));
        patchState(store, {
          ledger: page.data,
          ledgerMeta: page.meta ?? null,
          ledgerLoading: false,
        });
      } catch (error) {
        patchState(store, { ledger: [], ledgerLoading: false, error: failureOf(error) });
      }
    };

    /** The balance and the ledger change together: both are read again after every write. */
    const refresh = async (id: string, filters: MspLedgerFilters = {}): Promise<void> => {
      try {
        patchState(store, { contract: (await firstValueFrom(api.getContract(id))).data });
      } catch {
        // The write succeeded; the header is refreshed on the next load.
      }
      await loadLedger(id, filters);
    };

    const loadRenewal = async (id: string): Promise<void> => {
      const [preview, proposals] = await Promise.allSettled([
        firstValueFrom(api.getRenewalPreview(id)),
        firstValueFrom(api.listRenewalProposals(id)),
      ]);
      patchState(store, {
        renewal: preview.status === 'fulfilled' ? preview.value.data : null,
        proposals: proposals.status === 'fulfilled' ? proposals.value.data : [],
      });
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const contract = (await firstValueFrom(api.getContract(id))).data;
          patchState(store, { contract, loading: false });
        } catch (error) {
          patchState(store, { contract: null, loading: false, error: failureOf(error) });
          return;
        }
        await Promise.all([loadLedger(id), loadRenewal(id)]);
      },
      loadLedger,
      reverse: (id: string, deductionId: string, reason: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.reverseDeduction(deductionId, reason));
          await refresh(id);
        }),
      adjust: (id: string, payload: MspAdjustmentPayload): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.createAdjustment(id, payload));
          await refresh(id);
          await loadRenewal(id);
        }),
      topUp: (id: string, payload: MspTopUpPayload): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.createTopUp(id, payload));
          await refresh(id);
          await loadRenewal(id);
        }),
      activate: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          patchState(store, { contract: (await firstValueFrom(api.activateContract(id))).data });
        }),
      cancel: (id: string, reason: string | null): Promise<MspOutcome> =>
        attempt(async () => {
          patchState(store, {
            contract: (await firstValueFrom(api.cancelContract(id, reason))).data,
          });
        }),
      generateRenewalQuote: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          const proposal = (await firstValueFrom(api.createRenewalProposal(id))).data;
          patchState(store, { proposals: upsert(store.proposals(), proposal) });
        }),
      /** Renews the contract into a new one; the id of the new contract is returned so the page can link to it. */
      renew: async (
        id: string,
        payload: MspRenewContractPayload,
      ): Promise<{ outcome: MspOutcome; newId: string | null }> => {
        let newId: string | null = null;
        const outcome = await attempt(async () => {
          newId = (await firstValueFrom(api.renewContract(id, payload))).data.id;
        });
        return { outcome, newId };
      },
      setContract: (contract: MspContract): void => patchState(store, { contract }),
    };
  }),
);

// --- SLA ---

export interface MspSlaState {
  matrices: MspSlaMatrix[];
  tickets: MspTicketSla[];
  ticketsMeta: MspPageMeta | null;
  credits: MspSlaCredit[];
  scan: MspSlaScanResult | null;
  loading: boolean;
  scanning: boolean;
  error: MspOutcome | null;
}

export const MspSlaStore = signalStore(
  withState<MspSlaState>({
    matrices: [],
    tickets: [],
    ticketsMeta: null,
    credits: [],
    scan: null,
    loading: false,
    scanning: false,
    error: null,
  }),
  withMethods((store, api = inject(MspApiService), lookup = inject(MspLookupStore)) => {
    const loadTickets = async (filters: MspSlaTicketFilters = {}): Promise<void> => {
      try {
        const page = await firstValueFrom(api.listSlaTickets(filters));
        patchState(store, { tickets: page.data, ticketsMeta: page.meta ?? null });
      } catch (error) {
        patchState(store, { tickets: [], ticketsMeta: null, error: failureOf(error) });
      }
    };

    return {
      load: async (filters: MspSlaTicketFilters = {}): Promise<void> => {
        patchState(store, { loading: true, error: null });
        const [matrices, credits] = await Promise.allSettled([
          firstValueFrom(api.listSlaMatrices()),
          firstValueFrom(api.listSlaCredits()),
        ]);
        patchState(store, {
          matrices: matrices.status === 'fulfilled' ? matrices.value.data : [],
          credits: credits.status === 'fulfilled' ? credits.value.data : [],
          error: matrices.status === 'rejected' ? failureOf(matrices.reason) : null,
        });
        await loadTickets(filters);
        patchState(store, { loading: false });
      },
      loadTickets,
      /** Runs the warning and breach scan now, then reads the monitor again. */
      scanNow: async (filters: MspSlaTicketFilters = {}): Promise<MspOutcome> => {
        patchState(store, { scanning: true });
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.scanSla())).data;
          patchState(store, { scan: result });
        });
        patchState(store, { scanning: false });
        if (outcome.ok) {
          await loadTickets(filters);
        }
        return outcome;
      },
      saveMatrix: (payload: MspSlaMatrixPayload, id: string | null): Promise<MspOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveSlaMatrix(payload, id))).data;
          patchState(store, { matrices: upsert(store.matrices(), saved) });
          await lookup.load(true);
        }),
      deleteMatrix: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteSlaMatrix(id));
          patchState(store, { matrices: store.matrices().filter((matrix) => matrix.id !== id) });
          await lookup.load(true);
        }),
      computeCredit: (payload: MspSlaCreditPayload): Promise<MspOutcome> =>
        attempt(async () => {
          const credit = (await firstValueFrom(api.computeSlaCredit(payload))).data;
          patchState(store, { credits: upsert(store.credits(), credit) });
        }),
      applyCredit: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          const credit = (await firstValueFrom(api.applySlaCredit(id))).data;
          patchState(store, { credits: upsert(store.credits(), credit) });
        }),
      waiveCredit: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          const credit = (await firstValueFrom(api.waiveSlaCredit(id))).data;
          patchState(store, { credits: upsert(store.credits(), credit) });
        }),
    };
  }),
);

// --- Cloud subscriptions, seat requests and billing ---

export interface MspCloudState {
  items: MspCloudSubscription[];
  meta: MspPageMeta | null;
  pendingEvents: MspSeatEvent[];
  seatHistory: MspSeatEvent[];
  billing: MspPendingBillingGroup[];
  loading: boolean;
  billingLoading: boolean;
  error: MspOutcome | null;
}

export const MspCloudStore = signalStore(
  withState<MspCloudState>({
    items: [],
    meta: null,
    pendingEvents: [],
    seatHistory: [],
    billing: [],
    loading: false,
    billingLoading: false,
    error: null,
  }),
  withComputed((store) => ({
    billingTotal: computed(() => store.billing().reduce((sum, group) => sum + group.total_net, 0)),
  })),
  withMethods((store, api = inject(MspApiService)) => {
    const loadPending = async (): Promise<void> => {
      try {
        const page = await firstValueFrom(api.listSeatEvents({ status: 'pending_approval' }));
        patchState(store, { pendingEvents: page.data });
      } catch {
        patchState(store, { pendingEvents: [] });
      }
    };

    const loadBilling = async (): Promise<void> => {
      patchState(store, { billingLoading: true });
      try {
        const billing = (await firstValueFrom(api.listPendingBilling())).data;
        patchState(store, { billing, billingLoading: false });
      } catch (error) {
        patchState(store, { billing: [], billingLoading: false, error: failureOf(error) });
      }
    };

    return {
      load: async (filters: MspCloudFilters = {}): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const page = await firstValueFrom(api.listSubscriptions(filters));
          patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { items: [], meta: null, loading: false, error: failureOf(error) });
        }
        await Promise.all([loadPending(), loadBilling()]);
      },
      loadPending,
      loadBilling,
      save: (payload: MspCloudPayload, id: string | null): Promise<MspOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.saveSubscription(payload, id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      cancel: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          const saved = (await firstValueFrom(api.cancelSubscription(id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
        }),
      loadSeatHistory: async (id: string): Promise<void> => {
        try {
          patchState(store, { seatHistory: (await firstValueFrom(api.listSeatEventsOf(id))).data });
        } catch {
          patchState(store, { seatHistory: [] });
        }
      },
      changeSeats: (id: string, payload: MspSeatChangePayload): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.changeSeats(id, payload));
          const saved = (await firstValueFrom(api.getSubscription(id))).data;
          patchState(store, { items: upsert(store.items(), saved) });
          patchState(store, { seatHistory: (await firstValueFrom(api.listSeatEventsOf(id))).data });
          await Promise.all([loadPending(), loadBilling()]);
        }),
      decideSeatEvent: (id: string, approve: boolean): Promise<MspOutcome> =>
        attempt(async () => {
          await (approve
            ? firstValueFrom(api.approveSeatEvent(id))
            : firstValueFrom(api.rejectSeatEvent(id)));
          const page = await firstValueFrom(api.listSubscriptions({ per_page: 100 }));
          patchState(store, { items: page.data, meta: page.meta ?? null });
          await Promise.all([loadPending(), loadBilling()]);
        }),
      /** Stages the seat fees of the periods that ended and returns how many lines were created (in the outcome-free count). */
      generateRecurring: async (): Promise<{ outcome: MspOutcome; staged: number }> => {
        let staged = 0;
        const outcome = await attempt(async () => {
          staged = (await firstValueFrom(api.generateRecurring())).data.staged;
          await loadBilling();
        });
        return { outcome, staged };
      },
      createInvoice: (customerId: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.createDraftInvoice({ customer_id: customerId }));
          await loadBilling();
        }),
    };
  }),
);

// --- Distributor reconciliation ---

export interface MspReconciliationState {
  invoices: MspDistributorInvoice[];
  invoice: MspDistributorInvoice | null;
  runs: MspReconciliationRun[];
  run: MspReconciliationRun | null;
  loading: boolean;
  running: boolean;
  error: MspOutcome | null;
}

export const MspReconciliationStore = signalStore(
  withState<MspReconciliationState>({
    invoices: [],
    invoice: null,
    runs: [],
    run: null,
    loading: false,
    running: false,
    error: null,
  }),
  withComputed((store) => ({
    findings: computed<MspFinding[]>(() => store.run()?.findings ?? []),
  })),
  withMethods((store, api = inject(MspApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      const [invoices, runs] = await Promise.allSettled([
        firstValueFrom(api.listDistributorInvoices()),
        firstValueFrom(api.listReconciliationRuns()),
      ]);
      patchState(store, {
        invoices: invoices.status === 'fulfilled' ? invoices.value.data : [],
        runs: runs.status === 'fulfilled' ? runs.value.data : [],
        loading: false,
        error:
          invoices.status === 'rejected'
            ? failureOf(invoices.reason)
            : runs.status === 'rejected'
              ? failureOf(runs.reason)
              : null,
      });
    },
    openInvoice: async (id: string): Promise<void> => {
      try {
        patchState(store, { invoice: (await firstValueFrom(api.getDistributorInvoice(id))).data });
      } catch (error) {
        patchState(store, { invoice: null, error: failureOf(error) });
      }
    },
    createInvoice: (payload: MspDistributorInvoicePayload): Promise<MspOutcome> =>
      attempt(async () => {
        const created = (await firstValueFrom(api.createDistributorInvoice(payload))).data;
        patchState(store, { invoices: upsert(store.invoices(), created), invoice: created });
      }),
    deleteInvoice: (id: string): Promise<MspOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteDistributorInvoice(id));
        patchState(store, {
          invoices: store.invoices().filter((invoice) => invoice.id !== id),
          invoice: store.invoice()?.id === id ? null : store.invoice(),
        });
      }),
    mapLine: (lineId: string, customerId: string): Promise<MspOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.mapDistributorLine(lineId, { customer_id: customerId }));
        const current = store.invoice();
        if (current) {
          patchState(store, {
            invoice: (await firstValueFrom(api.getDistributorInvoice(current.id))).data,
          });
        }
      }),
    reconcile: async (invoiceId: string, minMarginPercent: number | null): Promise<MspOutcome> => {
      patchState(store, { running: true });
      const outcome = await attempt(async () => {
        const run = (
          await firstValueFrom(
            api.runReconciliation({
              distributor_invoice_id: invoiceId,
              min_margin_percent: minMarginPercent,
            }),
          )
        ).data;
        patchState(store, { run, runs: upsert(store.runs(), run) });
      });
      patchState(store, { running: false });
      return outcome;
    },
    openRun: async (id: string): Promise<void> => {
      try {
        patchState(store, { run: (await firstValueFrom(api.getReconciliationRun(id))).data });
      } catch (error) {
        patchState(store, { error: failureOf(error) });
      }
    },
    /** Quick fix of a finding: the run is read again so the totals and the leakage follow. */
    fix: (findingId: string, payload: MspFixPayload): Promise<MspOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.fixFinding(findingId, payload));
        const current = store.run();
        if (current) {
          patchState(store, {
            run: (await firstValueFrom(api.getReconciliationRun(current.id))).data,
          });
        }
      }),
  })),
);

// --- CMDB ---

export interface MspAssetsState {
  items: MspAsset[];
  meta: MspPageMeta | null;
  detail: MspAsset | null;
  loading: boolean;
  error: MspOutcome | null;
}

export const MspAssetsStore = signalStore(
  withState<MspAssetsState>({ items: [], meta: null, detail: null, loading: false, error: null }),
  withMethods((store, api = inject(MspApiService)) => {
    const syncDetail = (asset: MspAsset): void => {
      patchState(store, {
        items: upsert(store.items(), asset),
        detail: store.detail()?.id === asset.id ? asset : store.detail(),
      });
    };

    return {
      load: async (filters: MspAssetFilters = {}): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const page = await firstValueFrom(api.listAssets(filters));
          patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { items: [], meta: null, loading: false, error: failureOf(error) });
        }
      },
      open: async (id: string): Promise<void> => {
        try {
          patchState(store, { detail: (await firstValueFrom(api.getAsset(id))).data });
        } catch (error) {
          patchState(store, { detail: null, error: failureOf(error) });
        }
      },
      closeDetail: (): void => patchState(store, { detail: null }),
      save: (payload: MspAssetPayload, id: string | null): Promise<MspOutcome> =>
        attempt(async () => {
          syncDetail((await firstValueFrom(api.saveAsset(payload, id))).data);
        }),
      remove: (id: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteAsset(id));
          patchState(store, {
            items: store.items().filter((asset) => asset.id !== id),
            detail: store.detail()?.id === id ? null : store.detail(),
          });
        }),
      transition: (id: string, status: MspAssetStatus): Promise<MspOutcome> =>
        attempt(async () => {
          syncDetail((await firstValueFrom(api.transitionAsset(id, status))).data);
        }),
      link: (id: string, type: 'ticket' | 'contract', linkedId: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.linkAsset(id, { type, id: linkedId }));
          syncDetail((await firstValueFrom(api.getAsset(id))).data);
        }),
      unlink: (id: string, type: 'ticket' | 'contract', linkedId: string): Promise<MspOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.unlinkAsset(id, type, linkedId));
          syncDetail((await firstValueFrom(api.getAsset(id))).data);
        }),
    };
  }),
);

// --- Release notes ---

export interface MspReleaseNotesState {
  items: MspReleaseNote[];
  loading: boolean;
  error: MspOutcome | null;
}

export const MspReleaseNotesStore = signalStore(
  withState<MspReleaseNotesState>({ items: [], loading: false, error: null }),
  withMethods((store, api = inject(MspApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listReleaseNotes())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { items: [], loading: false, error: failureOf(error) });
      }
    },
    save: (payload: MspReleaseNotePayload, id: string | null): Promise<MspOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveReleaseNote(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<MspOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteReleaseNote(id));
        patchState(store, { items: store.items().filter((note) => note.id !== id) });
      }),
    publish: (id: string): Promise<MspOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.publishReleaseNote(id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
  })),
);

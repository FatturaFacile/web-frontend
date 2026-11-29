import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  NotaryApiService,
  NtAmlPayload,
  NtArchiveReturn,
  NtArchiveReturnPayload,
  NtAsset,
  NtBillingKind,
  NtCatalogs,
  NtChecklistItem,
  NtDashboard,
  NtDictionary,
  NtDossier,
  NtDossierDetail,
  NtDossierFilters,
  NtDossierPayload,
  NtDossierStatus,
  NtEscrow,
  NtInterestPayload,
  NtMovement,
  NtMui,
  NtMuiDebitPayload,
  NtMuiRegisterPayload,
  NtMuiTranscribePayload,
  NtPageMeta,
  NtParty,
  NtPaymentPayload,
  NtQuote,
  NtQuotePayload,
  NtReconciliation,
  NtReleasePayload,
  NtRepertoryEntry,
  NtRepertoryFilters,
} from '@core';
import { attempt, downloadAs, NT_OK, NtOutcome, failureOf } from './notary.util';

// --- Lookups ---

export interface NtLookupState {
  dictionary: NtDictionary | null;
  loaded: boolean;
}

/** Catalogs of the dictionary (enumerations, cantons, transitions), loaded once. */
export const NotaryLookupStore = signalStore(
  { providedIn: 'root' },
  withState<NtLookupState>({ dictionary: null, loaded: false }),
  withComputed((store) => ({
    catalogs: computed<NtCatalogs | null>(() => store.dictionary()?.catalogs ?? null),
  })),
  withMethods((store, api = inject(NotaryApiService)) => ({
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

export interface NtDashboardState {
  dashboard: NtDashboard | null;
  loading: boolean;
  error: NtOutcome | null;
}

export const NotaryDashboardStore = signalStore(
  withState<NtDashboardState>({ dashboard: null, loading: false, error: null }),
  withMethods((store, api = inject(NotaryApiService)) => ({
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

// --- Simulator ---

export interface NtSimulatorState {
  quote: NtQuote | null;
  loading: boolean;
  error: NtOutcome | null;
}

/** Live quote of the simulator; the last answer wins when the inputs change faster than the API answers. */
export const NotarySimulatorStore = signalStore(
  withState<NtSimulatorState>({ quote: null, loading: false, error: null }),
  withMethods((store, api = inject(NotaryApiService)) => {
    let sequence = 0;

    return {
      requestQuote: async (payload: NtQuotePayload): Promise<void> => {
        const current = ++sequence;
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.quote(payload));
          if (current === sequence) {
            patchState(store, { quote: response.data, loading: false });
          }
        } catch (error) {
          if (current === sequence) {
            patchState(store, { quote: null, loading: false, error: failureOf(error) });
          }
        }
      },
      clear: (): void => {
        sequence++;
        patchState(store, { quote: null, loading: false, error: null });
      },
      /** Opens a dossier from the simulator inputs and, when asked, the quote of its fees. */
      convert: async (
        payload: NtDossierPayload,
        withQuote: boolean,
      ): Promise<{ outcome: NtOutcome; dossierId: string | null }> => {
        try {
          const created = await firstValueFrom(api.saveDossier(payload));
          if (withQuote) {
            await firstValueFrom(api.createQuote(created.data.id));
          }
          return { outcome: NT_OK, dossierId: created.data.id };
        } catch (error) {
          return { outcome: failureOf(error), dossierId: null };
        }
      },
    };
  }),
);

// --- Dossiers ---

export interface NtDossiersState {
  dossiers: NtDossier[];
  meta: NtPageMeta | null;
  filters: NtDossierFilters;
  loading: boolean;
  error: NtOutcome | null;
}

export const NotaryDossiersStore = signalStore(
  withState<NtDossiersState>({
    dossiers: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(NotaryApiService)) => ({
    load: async (filters: NtDossierFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listDossiers(filters));
        patchState(store, { dossiers: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    create: async (payload: NtDossierPayload): Promise<NtOutcome & { id: string | null }> => {
      try {
        const response = await firstValueFrom(api.saveDossier(payload));
        return { ...NT_OK, id: response.data.id };
      } catch (error) {
        return { ...failureOf(error), id: null };
      }
    },
  })),
);

// --- One dossier ---

export interface NtDossierState {
  dossier: NtDossierDetail | null;
  loading: boolean;
  error: NtOutcome | null;
  busy: boolean;
}

/** The dossier on screen and every write on it: each write replaces the dossier with the one the API answers. */
export const NotaryDossierStore = signalStore(
  withState<NtDossierState>({ dossier: null, loading: false, error: null, busy: false }),
  withComputed((store) => ({
    stipulated: computed(() =>
      ['stipulated', 'registered_mui', 'transcribed', 'archived'].includes(
        store.dossier()?.status ?? 'draft',
      ),
    ),
    latestMui: computed(() => store.dossier()?.mui_submissions.at(-1) ?? null),
  })),
  withMethods((store, api = inject(NotaryApiService)) => {
    const reload = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.getDossier(id));
      patchState(store, { dossier: response.data });
    };

    /** Runs a write on the dossier and reads it again, so that its state follows the API. */
    const write = async (work: () => Promise<unknown>): Promise<NtOutcome> => {
      const current = store.dossier();
      patchState(store, { busy: true });
      const outcome = await attempt(async () => {
        await work();
        if (current) {
          await reload(current.id);
        }
      });
      patchState(store, { busy: false });
      return outcome;
    };

    const id = (): string => store.dossier()?.id ?? '';

    return {
      load: async (dossierId: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await reload(dossierId);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error), dossier: null });
        }
      },
      saveDossier: (payload: Partial<NtDossierPayload>) =>
        write(() => firstValueFrom(api.saveDossier(payload, id()))),
      saveParties: (parties: NtParty[]) => write(() => firstValueFrom(api.saveParties(id(), parties))),
      saveAssets: (assets: NtAsset[]) => write(() => firstValueFrom(api.saveAssets(id(), assets))),
      saveChecklist: (items: NtChecklistItem[]) =>
        write(() => firstValueFrom(api.saveChecklist(id(), items))),
      saveAml: (payload: NtAmlPayload) => write(() => firstValueFrom(api.saveAml(id(), payload))),
      transition: (status: NtDossierStatus) =>
        write(() => firstValueFrom(api.transition(id(), status))),
      stipulate: (collected: boolean, stipulationAt: string | null = null) =>
        write(() =>
          firstValueFrom(api.stipulate(id(), { collected, stipulation_at: stipulationAt })),
        ),
      generateMui: () => write(() => firstValueFrom(api.generateMui(id()))),
      transmitMui: (muiId: string) => write(() => firstValueFrom(api.transmitMui(muiId))),
      registerMui: (muiId: string, payload: NtMuiRegisterPayload) =>
        write(() => firstValueFrom(api.registerMui(muiId, payload))),
      transcribeMui: (muiId: string, payload: NtMuiTranscribePayload) =>
        write(() => firstValueFrom(api.transcribeMui(muiId, payload))),
      rejectMui: (muiId: string, reason: string) =>
        write(() => firstValueFrom(api.rejectMui(muiId, reason))),
      voltura: (muiId: string, reference: string) =>
        write(() => firstValueFrom(api.voltura(muiId, reference))),
      downloadXml: async (muiId: string, filename: string): Promise<NtOutcome> =>
        attempt(async () => {
          const xml = await firstValueFrom(api.getMuiXml(muiId));
          downloadAs(xml, filename, 'application/xml');
        }),
      createBilling: (kind: NtBillingKind) =>
        write(() =>
          firstValueFrom(kind === 'quote' ? api.createQuote(id()) : api.createInvoice(id())),
        ),
    };
  }),
);

// --- Repertory and archive returns ---

export interface NtRepertoryState {
  entries: NtRepertoryEntry[];
  meta: NtPageMeta | null;
  filters: NtRepertoryFilters;
  returns: NtArchiveReturn[];
  loading: boolean;
  error: NtOutcome | null;
}

export const NotaryRepertoryStore = signalStore(
  withState<NtRepertoryState>({
    entries: [],
    meta: null,
    filters: {},
    returns: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(NotaryApiService)) => ({
    load: async (filters: NtRepertoryFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listRepertory(filters));
        patchState(store, { entries: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    loadReturns: async (year?: number): Promise<void> => {
      try {
        const response = await firstValueFrom(api.listArchiveReturns(year));
        patchState(store, { returns: response.data });
      } catch (error) {
        patchState(store, { error: failureOf(error) });
      }
    },
    generateReturn: async (payload: NtArchiveReturnPayload): Promise<NtOutcome> => {
      const outcome = await attempt(async () => {
        const response = await firstValueFrom(api.generateArchiveReturn(payload));
        const others = store.returns().filter((item) => item.id !== response.data.id);
        patchState(store, { returns: [response.data, ...others] });
      });
      return outcome;
    },
    exportReturn: async (item: NtArchiveReturn): Promise<NtOutcome> =>
      attempt(async () => {
        const blob = await firstValueFrom(api.exportArchiveReturn(item.id));
        downloadAs(blob, `archive-return-${item.year}-${`${item.month}`.padStart(2, '0')}.csv`);
      }),
  })),
);

// --- Dedicated account and escrow ledger ---

export interface NtLedgerState {
  reconciliation: NtReconciliation | null;
  escrows: NtEscrow[];
  movements: NtMovement[];
  /** MUI submissions of the dossier chosen for a debit. */
  submissions: NtMui[];
  loading: boolean;
  error: NtOutcome | null;
}

export const NotaryLedgerStore = signalStore(
  withState<NtLedgerState>({
    reconciliation: null,
    escrows: [],
    movements: [],
    submissions: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(NotaryApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [reconciliation, escrows, movements] = await Promise.all([
          firstValueFrom(api.getReconciliation()),
          firstValueFrom(api.listEscrows()),
          firstValueFrom(api.listMovements()),
        ]);
        patchState(store, {
          reconciliation: reconciliation.data,
          escrows: escrows.data,
          movements: movements.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    /** Runs a write and reads the ledger again: balances and escrows follow the API. */
    const write = async (work: () => Promise<unknown>): Promise<NtOutcome> => {
      const outcome = await attempt(work);
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      loadSubmissions: async (dossierId: string): Promise<void> => {
        try {
          const response = await firstValueFrom(api.getDossier(dossierId));
          patchState(store, { submissions: response.data.mui_submissions });
        } catch {
          patchState(store, { submissions: [] });
        }
      },
      registerPayment: (payload: NtPaymentPayload) =>
        write(() => firstValueFrom(api.registerPayment(payload))),
      matchMuiDebit: (payload: NtMuiDebitPayload) =>
        write(() => firstValueFrom(api.matchMuiDebit(payload))),
      releaseEscrow: (id: string, payload: NtReleasePayload) =>
        write(() => firstValueFrom(api.releaseEscrow(id, payload))),
      accrueInterest: (payload: NtInterestPayload) =>
        write(() => firstValueFrom(api.accrueInterest(payload))),
      remitInterest: (payload: NtInterestPayload) =>
        write(() => firstValueFrom(api.remitInterest(payload))),
    };
  }),
);

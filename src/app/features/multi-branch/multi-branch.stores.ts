import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AllocatedNumber,
  AllocateNumberPayload,
  Art36Settlement,
  BranchFilters,
  BranchPnl,
  BranchPnlQuery,
  CompanyBranch,
  CompanyBranchPayload,
  GeoPriceList,
  GeoPriceListFilters,
  GeoPriceListOverride,
  GeoPriceListPayload,
  InternalTransfer,
  InternalTransferPayload,
  MultiBranchApiService,
  ResolvedPrice,
  ResolvePricePayload,
  SectionalSequence,
  SectionalSequencePayload,
  SequenceFilters,
  SequencePreview,
  SequencePreviewPayload,
  SettlementQuery,
  VatActivity,
  VatActivityPayload,
} from '@core';
import { BranchProblem, problemOf } from './multi-branch.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface BranchOutcome<T = null> {
  ok: boolean;
  problem: BranchProblem | null;
  value: T | null;
}

async function attempt<T>(work: () => Promise<T>): Promise<BranchOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Branches ---

export interface BranchesState {
  items: CompanyBranch[];
  activities: VatActivity[];
  loading: boolean;
  error: BranchProblem | null;
}

export const BranchesStore = signalStore(
  withState<BranchesState>({ items: [], activities: [], loading: false, error: null }),
  withComputed((store) => ({
    headquarters: computed(() => store.items().find((branch) => branch.is_headquarters) ?? null),
  })),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    load: async (filters: BranchFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listBranches({ per_page: 100, ...filters }))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    loadActivities: async (): Promise<void> => {
      try {
        patchState(store, { activities: (await firstValueFrom(api.listActivities())).data });
      } catch {
        patchState(store, { activities: [] });
      }
    },
    save: (payload: CompanyBranchPayload, id?: string): Promise<BranchOutcome<CompanyBranch>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveBranch(payload, id))).data;
        const items = saved.is_headquarters
          ? store
              .items()
              .map((branch) =>
                branch.id === saved.id ? branch : { ...branch, is_headquarters: false },
              )
          : store.items();
        patchState(store, { items: upsert(items, saved) });
        return saved;
      }),
    remove: (id: string): Promise<BranchOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteBranch(id));
        patchState(store, { items: store.items().filter((branch) => branch.id !== id) });
        return null;
      }),
  })),
);

// --- Sequences ---

export interface SequencesState {
  items: SectionalSequence[];
  branches: CompanyBranch[];
  activities: VatActivity[];
  preview: SequencePreview | null;
  allocated: AllocatedNumber | null;
  loading: boolean;
  error: BranchProblem | null;
}

export const SequencesStore = signalStore(
  withState<SequencesState>({
    items: [],
    branches: [],
    activities: [],
    preview: null,
    allocated: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    load: async (filters: SequenceFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listSequences({ per_page: 100, ...filters }))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    loadLookups: async (): Promise<void> => {
      try {
        patchState(store, {
          branches: (await firstValueFrom(api.listBranches({ per_page: 100 }))).data,
        });
      } catch {
        patchState(store, { branches: [] });
      }
      try {
        patchState(store, { activities: (await firstValueFrom(api.listActivities())).data });
      } catch {
        patchState(store, { activities: [] });
      }
    },
    save: (
      payload: Partial<SectionalSequencePayload>,
      id?: string,
    ): Promise<BranchOutcome<SectionalSequence>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveSequence(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }),
    remove: (id: string): Promise<BranchOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteSequence(id));
        patchState(store, { items: store.items().filter((sequence) => sequence.id !== id) });
        return null;
      }),
    previewPattern: async (payload: SequencePreviewPayload): Promise<void> => {
      try {
        patchState(store, { preview: (await firstValueFrom(api.previewSequence(payload))).data });
      } catch {
        patchState(store, { preview: null });
      }
    },
    allocate: (payload: AllocateNumberPayload): Promise<BranchOutcome<AllocatedNumber>> =>
      attempt(async () => {
        const allocated = (await firstValueFrom(api.allocateNumber(payload))).data;
        patchState(store, {
          allocated,
          items: store
            .items()
            .map((sequence) =>
              sequence.id === allocated.sequence_id
                ? {
                    ...sequence,
                    current_last_number: allocated.number,
                    last_issued_document_date: allocated.document_date,
                    last_formatted_number: allocated.formatted_number,
                  }
                : sequence,
            ),
        });
        return allocated;
      }),
  })),
);

// --- Geographic price lists ---

export interface GeoPriceListsState {
  items: GeoPriceList[];
  branches: CompanyBranch[];
  simulation: ResolvedPrice | null;
  simulationError: BranchProblem | null;
  loading: boolean;
  error: BranchProblem | null;
}

export const GeoPriceListsStore = signalStore(
  withState<GeoPriceListsState>({
    items: [],
    branches: [],
    simulation: null,
    simulationError: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    load: async (filters: GeoPriceListFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listGeoPriceLists({ per_page: 100, ...filters }))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    loadBranches: async (): Promise<void> => {
      try {
        patchState(store, {
          branches: (await firstValueFrom(api.listBranches({ per_page: 100 }))).data,
        });
      } catch {
        patchState(store, { branches: [] });
      }
    },
    get: (id: string): Promise<BranchOutcome<GeoPriceList>> =>
      attempt(async () => (await firstValueFrom(api.getGeoPriceList(id))).data),
    save: (
      payload: Partial<GeoPriceListPayload>,
      id?: string,
    ): Promise<BranchOutcome<GeoPriceList>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveGeoPriceList(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }),
    saveOverrides: (
      id: string,
      overrides: GeoPriceListOverride[],
    ): Promise<BranchOutcome<GeoPriceList>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.syncOverrides(id, overrides))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }),
    remove: (id: string): Promise<BranchOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteGeoPriceList(id));
        patchState(store, { items: store.items().filter((list) => list.id !== id) });
        return null;
      }),
    simulate: async (payload: ResolvePricePayload): Promise<void> => {
      patchState(store, { simulation: null, simulationError: null });
      try {
        patchState(store, { simulation: (await firstValueFrom(api.resolvePrice(payload))).data });
      } catch (error) {
        patchState(store, { simulationError: problemOf(error) });
      }
    },
  })),
);

// --- Art. 36 ---

export interface Art36State {
  activities: VatActivity[];
  transfers: InternalTransfer[];
  settlement: Art36Settlement | null;
  loading: boolean;
  error: BranchProblem | null;
}

export const Art36Store = signalStore(
  withState<Art36State>({
    activities: [],
    transfers: [],
    settlement: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    activeActivities: computed(() => store.activities().filter((activity) => activity.is_active)),
  })),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [activities, transfers] = await Promise.all([
          firstValueFrom(api.listActivities()),
          firstValueFrom(api.listTransfers()),
        ]);
        patchState(store, {
          activities: activities.data,
          transfers: transfers.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    saveActivity: (
      payload: Partial<VatActivityPayload>,
      id?: string,
    ): Promise<BranchOutcome<VatActivity>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveActivity(payload, id))).data;
        const others = saved.is_main_activity
          ? store
              .activities()
              .map((row) => (row.id === saved.id ? row : { ...row, is_main_activity: false }))
          : store.activities();
        patchState(store, { activities: upsert(others, saved) });
        return saved;
      }),
    removeActivity: (id: string): Promise<BranchOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteActivity(id));
        patchState(store, {
          activities: store.activities().filter((activity) => activity.id !== id),
        });
        return null;
      }),
    issueTransfer: (payload: InternalTransferPayload): Promise<BranchOutcome<InternalTransfer>> =>
      attempt(async () => {
        const transfer = (await firstValueFrom(api.issueTransfer(payload))).data;
        patchState(store, { transfers: [transfer, ...store.transfers()] });
        return transfer;
      }),
    loadSettlement: async (query: SettlementQuery): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          settlement: (await firstValueFrom(api.getSettlement(query))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, settlement: null, error: problemOf(error) });
      }
    },
  })),
);

// --- Branch P&L ---

export interface PnlState {
  pnl: BranchPnl | null;
  branches: CompanyBranch[];
  loading: boolean;
  error: BranchProblem | null;
}

export const BranchPnlStore = signalStore(
  withState<PnlState>({ pnl: null, branches: [], loading: false, error: null }),
  withComputed((store) => ({
    revenueSeries: computed(() => (store.pnl()?.rows ?? []).map((row) => row.revenue)),
  })),
  withMethods((store, api = inject(MultiBranchApiService)) => ({
    loadBranches: async (): Promise<void> => {
      try {
        patchState(store, {
          branches: (await firstValueFrom(api.listBranches({ per_page: 100 }))).data,
        });
      } catch {
        patchState(store, { branches: [] });
      }
    },
    load: async (query: BranchPnlQuery): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          pnl: (await firstValueFrom(api.getProfitAndLoss(query))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, pnl: null, error: problemOf(error) });
      }
    },
  })),
);

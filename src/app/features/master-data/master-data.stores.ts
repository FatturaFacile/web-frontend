import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  MasterDataApiService,
  MdmBatchPayload,
  MdmCandidate,
  MdmCandidateFilters,
  MdmMergeAudit,
  MdmMergePreviewPartner,
  MdmPageMeta,
  MdmResolvePayload,
} from '@core';
import {
  conflictRows,
  defaultChoices,
  failureOf,
  fieldResolutions,
  MDM_OK,
  MdmOutcome,
  takeAllFrom,
} from './master-data.util';

export const MDM_PAGE_SIZE = 25;

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Deduplication queue ---

export interface MdmCandidatesState {
  items: MdmCandidate[];
  meta: MdmPageMeta | null;
  filters: MdmCandidateFilters;
  loading: boolean;
  error: MdmOutcome | null;
  /** Candidate being resolved (its buttons are disabled). */
  busyId: string | null;
  batchBusy: boolean;
}

export const MdmCandidatesStore = signalStore(
  withState<MdmCandidatesState>({
    items: [],
    meta: null,
    filters: { resolution_action: 'Pending', per_page: MDM_PAGE_SIZE, page: 1 },
    loading: false,
    error: null,
    busyId: null,
    batchBusy: false,
  }),
  withComputed((store) => ({
    isEmpty: computed(() => !store.loading() && store.items().length === 0),
  })),
  withMethods((store, api = inject(MasterDataApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listCandidates(store.filters()));
        patchState(store, { items: page.items, meta: page.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Changes the filters (back to the first page unless the page itself changes) and reloads. */
      setFilters: async (patch: Partial<MdmCandidateFilters>): Promise<void> => {
        patchState(store, { filters: { ...store.filters(), page: 1, ...patch } });
        await load();
      },
      /** Records the decision of the reviewer and replaces the candidate (or reloads after a merge: other candidates change too). */
      resolve: async (id: string, payload: MdmResolvePayload): Promise<MdmOutcome> => {
        patchState(store, { busyId: id });
        try {
          const resolved = await firstValueFrom(api.resolveCandidate(id, payload));
          patchState(store, { busyId: null });
          if (payload.action === 'Merge') {
            await load();
          } else if (store.filters().resolution_action === 'Pending') {
            patchState(store, { items: store.items().filter((item) => item.id !== id) });
          } else {
            patchState(store, { items: upsert(store.items(), resolved) });
          }

          return MDM_OK;
        } catch (error) {
          patchState(store, { busyId: null });

          return failureOf(error);
        }
      },
      /** Queues the registry enrichment and the duplicate scan of every partner. */
      startBatch: async (payload: MdmBatchPayload = {}): Promise<MdmOutcome> => {
        patchState(store, { batchBusy: true });
        try {
          await firstValueFrom(api.startBatch(payload));
          patchState(store, { batchBusy: false });

          return MDM_OK;
        } catch (error) {
          patchState(store, { batchBusy: false });

          return failureOf(error);
        }
      },
    };
  }),
);

// --- Merge history ---

export interface MdmAuditsState {
  items: MdmMergeAudit[];
  meta: MdmPageMeta | null;
  page: number;
  loading: boolean;
  error: MdmOutcome | null;
}

export const MdmAuditsStore = signalStore(
  withState<MdmAuditsState>({ items: [], meta: null, page: 1, loading: false, error: null }),
  withMethods((store, api = inject(MasterDataApiService)) => ({
    load: async (page = store.page()): Promise<void> => {
      patchState(store, { loading: true, error: null, page });
      try {
        const result = await firstValueFrom(api.listMergeAudits({ page, per_page: MDM_PAGE_SIZE }));
        patchState(store, { items: result.items, meta: result.meta, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
  })),
);

// --- Merge wizard ---

export type MdmWizardStep = 0 | 1 | 2;

export interface MdmWizardState {
  step: MdmWizardStep;
  partners: MdmMergePreviewPartner[];
  survivorId: string | null;
  /** field => id of the partner whose value the survivor keeps. */
  choices: Record<string, string>;
  acknowledged: boolean;
  loading: boolean;
  merging: boolean;
  error: MdmOutcome | null;
  result: MdmMergeAudit[] | null;
}

const initialWizard: MdmWizardState = {
  step: 0,
  partners: [],
  survivorId: null,
  choices: {},
  acknowledged: false,
  loading: false,
  merging: false,
  error: null,
  result: null,
};

/** State of the side-by-side merge wizard: select the master, resolve the conflicts field by field, confirm and execute. */
export const MdmWizardStore = signalStore(
  withState<MdmWizardState>(initialWizard),
  withComputed((store) => {
    const rows = computed(() => conflictRows(store.partners()));
    const survivor = computed(() => store.partners().find((p) => p.partner.id === store.survivorId()) ?? null);
    const absorbed = computed(() => store.partners().filter((p) => p.partner.id !== store.survivorId()));
    const resolutions = computed(() => fieldResolutions(rows(), store.choices(), store.survivorId() ?? ''));

    return {
      rows,
      survivor,
      absorbed,
      resolutions,
      conflicts: computed(() => rows().filter((row) => row.conflict)),
      canMerge: computed(() => store.partners().length >= 2 && store.survivorId() !== null),
      movedTotals: computed(() => {
        const totals = { invoices: 0, orders: 0, ledger_entries: 0, other: 0 };
        for (const entry of absorbed()) {
          totals.invoices += entry.linked_documents.invoices;
          totals.orders += entry.linked_documents.orders;
          totals.ledger_entries += entry.linked_documents.ledger_entries;
          totals.other += entry.linked_documents.other;
        }

        return totals;
      }),
    };
  }),
  withMethods((store, api = inject(MasterDataApiService)) => {
    const rechoose = (survivorId: string): void => {
      patchState(store, { survivorId, choices: defaultChoices(store.rows(), survivorId) });
    };

    return {
      reset: (): void => patchState(store, initialWizard),
      /** Loads the partners side by side; the first one is the master until the user picks another. */
      load: async (partnerIds: readonly string[]): Promise<void> => {
        patchState(store, { ...initialWizard, loading: true });
        try {
          const partners = await firstValueFrom(api.mergePreview(partnerIds));
          patchState(store, { partners, loading: false });
          if (partners.length > 0) {
            rechoose(partners[0].partner.id);
          }
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      selectSurvivor: (partnerId: string): void => {
        if (store.partners().some((p) => p.partner.id === partnerId)) {
          rechoose(partnerId);
        }
      },
      choose: (field: string, partnerId: string): void =>
        patchState(store, { choices: { ...store.choices(), [field]: partnerId } }),
      takeAll: (partnerId: string): void =>
        patchState(store, { choices: takeAllFrom(store.rows(), partnerId, store.choices()) }),
      setAcknowledged: (acknowledged: boolean): void => patchState(store, { acknowledged }),
      goTo: (step: MdmWizardStep): void => patchState(store, { step, error: null }),
      /** Runs the atomic merge; the outcome carries the refusal of the API and nothing has changed then. */
      execute: async (): Promise<MdmOutcome> => {
        const survivorId = store.survivorId();
        if (survivorId === null || store.partners().length < 2) {
          return { ok: false, message: null, status: null };
        }
        patchState(store, { merging: true, error: null });
        try {
          const result = await firstValueFrom(
            api.merge({
              survivor_partner_id: survivorId,
              absorbed_partner_ids: store.absorbed().map((p) => p.partner.id),
              field_resolutions: store.resolutions(),
            }),
          );
          patchState(store, { merging: false, result });

          return MDM_OK;
        } catch (error) {
          const outcome = failureOf(error);
          patchState(store, { merging: false, error: outcome });

          return outcome;
        }
      },
    };
  }),
);

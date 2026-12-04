import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  FxpBreachProposal,
  FxpClauseLocale,
  FxpClausePreview,
  FxpCorridorEvaluation,
  FxpCorridorPayload,
  FxpCorridorRule,
  FxpDictionary,
  FxpDocumentType,
  FxpGeneratePayload,
  FxpGenerateSummary,
  FxpItemFilters,
  FxpItemPayload,
  FxpItemUpdatePayload,
  FxpMarginDocument,
  FxpPageMeta,
  FxpPriceList,
  FxpPriceListFilters,
  FxpPriceListItem,
  FxpPriceListPayload,
  FxpRepricePreview,
  FxpRepriceResult,
  FxpRoundingPreview,
  FxpRoundingPreviewPayload,
  FxpRoundingProfile,
  FxpRoundingProfileFilters,
  FxpRoundingProfilePayload,
  FxPricingApiService,
  FxpSpotRate,
  FxpFxSource,
  InventoryApiService,
  PriceListItem,
} from '@core';
import {
  attempt,
  failureOf,
  FXP_OK,
  FxpOutcome,
  isBlocked,
  isMarginRefusal,
  marginByLine,
} from './fx-pricing.util';

// --- Lookups ---

export interface FxpLookupState {
  dictionary: FxpDictionary | null;
  loaded: boolean;
  /** Active rounding profiles of the company and the shipped ones (the select of the price list form). */
  profiles: FxpRoundingProfile[];
  /** The base price lists of the catalog a currency list can be pegged to. */
  basePriceLists: PriceListItem[];
}

/** Enumerations, defaults and permissions of the dictionary, loaded once; plus the lists the selects of the forms offer. */
export const FxPricingLookupStore = signalStore(
  { providedIn: 'root' },
  withState<FxpLookupState>({
    dictionary: null,
    loaded: false,
    profiles: [],
    basePriceLists: [],
  }),
  withComputed((store) => ({
    enums: computed(() => store.dictionary()?.enums ?? null),
    defaults: computed(() => store.dictionary()?.defaults ?? null),
    companyCurrency: computed(() => store.dictionary()?.company_currency ?? null),
    /** Whether the user may unlock a document below the minimum margin. */
    canApproveOverride: computed(
      () => store.dictionary()?.permissions.approve_margin_override ?? false,
    ),
    /** Minimum length of the reason of an unlock (the dictionary default of the API). */
    overrideMinLength: computed(() => store.dictionary()?.defaults.override_reason_min_length ?? 0),
  })),
  withMethods(
    (store, api = inject(FxPricingApiService), inventory = inject(InventoryApiService)) => ({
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
      loadProfiles: async (): Promise<void> => {
        try {
          const response = await firstValueFrom(
            api.listRoundingProfiles({ active: true, per_page: 100 }),
          );
          patchState(store, { profiles: response.data });
        } catch {
          patchState(store, { profiles: [] });
        }
      },
      loadBasePriceLists: async (): Promise<void> => {
        try {
          const response = await firstValueFrom(inventory.getPriceLists());
          patchState(store, { basePriceLists: response.data });
        } catch {
          patchState(store, { basePriceLists: [] });
        }
      },
    }),
  ),
);

// --- Price lists ---

export interface FxpListsState {
  lists: FxpPriceList[];
  meta: FxpPageMeta | null;
  filters: FxpPriceListFilters;
  loading: boolean;
  error: FxpOutcome | null;
}

/** The currency price lists with their corridor status, filters and paging. */
export const FxPricingListsStore = signalStore(
  withState<FxpListsState>({ lists: [], meta: null, filters: {}, loading: false, error: null }),
  withComputed((store) => ({
    /** Lists whose corridor has a pending repricing proposal. */
    withProposal: computed(() => store.lists().filter((list) => list.pending_proposal !== null)),
  })),
  withMethods((store, api = inject(FxPricingApiService)) => {
    const read = async (filters: FxpPriceListFilters): Promise<void> => {
      const response = await firstValueFrom(api.listPriceLists(filters));
      patchState(store, { lists: response.data, meta: response.meta ?? null });
    };

    return {
      load: async (filters: FxpPriceListFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, error: null, filters });
        try {
          await read(filters);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      /** Creates (`id` null) or replaces a price list; the list is read again on success. */
      save: async (
        payload: FxpPriceListPayload,
        id: string | null = null,
      ): Promise<FxpOutcome & { id: string | null }> => {
        try {
          const response = await firstValueFrom(api.savePriceList(payload, id));
          await read(store.filters());
          return { ...FXP_OK, id: response.data.id };
        } catch (error) {
          return { ...failureOf(error), id: null };
        }
      },
      remove: async (id: string): Promise<FxpOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deletePriceList(id));
          await read(store.filters());
        }),
      dismissProposal: async (proposalId: string): Promise<FxpOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.dismissProposal(proposalId));
          await read(store.filters());
        }),
      /** Reads the page again without the loading state (a repricing changed a list). */
      refresh: async (): Promise<void> => {
        try {
          await read(store.filters());
        } catch {
          // The screen keeps what it shows.
        }
      },
    };
  }),
);

// --- One price list ---

export interface FxpDetailState {
  list: FxpPriceList | null;
  items: FxpPriceListItem[];
  itemsMeta: FxpPageMeta | null;
  itemFilters: FxpItemFilters;
  proposals: FxpBreachProposal[];
  clause: FxpClausePreview | null;
  clauseLocale: FxpClauseLocale | null;
  lastEvaluation: FxpCorridorEvaluation | null;
  loading: boolean;
  itemsLoading: boolean;
  busy: boolean;
  error: FxpOutcome | null;
}

/** The price list on screen: its items with the live margin, the corridor with its proposals and the FX clause preview. */
export const FxPricingDetailStore = signalStore(
  withState<FxpDetailState>({
    list: null,
    items: [],
    itemsMeta: null,
    itemFilters: { per_page: 25 },
    proposals: [],
    clause: null,
    clauseLocale: null,
    lastEvaluation: null,
    loading: false,
    itemsLoading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    corridor: computed<FxpCorridorRule | null>(() => store.list()?.corridor ?? null),
    pendingProposal: computed(() => store.list()?.pending_proposal ?? null),
    overrideCount: computed(() => store.items().filter((item) => item.is_manual_override).length),
  })),
  withMethods((store, api = inject(FxPricingApiService)) => {
    const readList = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.getPriceList(id));
      patchState(store, { list: response.data });
    };

    const readItems = async (id: string, filters: FxpItemFilters): Promise<void> => {
      const response = await firstValueFrom(api.listItems(id, filters));
      patchState(store, {
        items: response.data,
        itemsMeta: response.meta ?? null,
        itemFilters: filters,
      });
    };

    const readProposals = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.listProposals({ price_list_id: id, per_page: 50 }));
      patchState(store, { proposals: response.data });
    };

    /** Runs a write on the list that needs the list read again after it. */
    const write = async (work: (id: string) => Promise<unknown>): Promise<FxpOutcome> => {
      const current = store.list();
      if (!current) {
        return FXP_OK;
      }
      patchState(store, { busy: true });
      const outcome = await attempt(async () => {
        await work(current.id);
      });
      patchState(store, { busy: false });
      return outcome;
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const [list, items, proposals] = await Promise.all([
            firstValueFrom(api.getPriceList(id)),
            firstValueFrom(api.listItems(id, store.itemFilters())),
            firstValueFrom(api.listProposals({ price_list_id: id, per_page: 50 })),
          ]);
          patchState(store, {
            list: list.data,
            items: items.data,
            itemsMeta: items.meta ?? null,
            proposals: proposals.data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, list: null, error: failureOf(error) });
        }
      },
      /** Reads the list, its items and its proposals again (a repricing or a generation changed them) without the loading state. */
      refresh: async (): Promise<void> => {
        const current = store.list();
        if (current) {
          try {
            await Promise.all([
              readList(current.id),
              readItems(current.id, store.itemFilters()),
              readProposals(current.id),
            ]);
          } catch {
            // The screen keeps what it shows.
          }
        }
      },
      loadItems: async (filters: FxpItemFilters = store.itemFilters()): Promise<void> => {
        const current = store.list();
        if (!current) {
          return;
        }
        patchState(store, { itemsLoading: true });
        try {
          await readItems(current.id, filters);
        } catch (error) {
          patchState(store, { error: failureOf(error) });
        }
        patchState(store, { itemsLoading: false });
      },
      addItem: (payload: FxpItemPayload): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.addItem(id, payload));
          await readItems(id, store.itemFilters());
        }),
      /** Inline edit: a changed price becomes a manual override (the API answers the item, its margin is read again with the page). */
      updateItem: (itemId: string, payload: FxpItemUpdatePayload): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.updateItem(id, itemId, payload));
          await readItems(id, store.itemFilters());
        }),
      resetOverride: (itemId: string): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.resetOverride(id, itemId));
          await readItems(id, store.itemFilters());
        }),
      deleteItem: (itemId: string): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.deleteItem(id, itemId));
          await readItems(id, store.itemFilters());
        }),
      generate: async (
        payload: FxpGeneratePayload = {},
      ): Promise<FxpOutcome & { summary: FxpGenerateSummary | null }> => {
        let summary: FxpGenerateSummary | null = null;
        const outcome = await write(async (id) => {
          const response = await firstValueFrom(api.generateItems(id, payload));
          summary = response.data;
          await Promise.all([readItems(id, store.itemFilters()), readList(id)]);
        });
        return { ...outcome, summary };
      },
      saveCorridor: (payload: FxpCorridorPayload): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.saveCorridor(id, payload));
          await readList(id);
        }),
      /** Evaluates the corridor against the latest spot rate now; a new proposal shows up on the list. */
      evaluate: async (): Promise<FxpOutcome & { evaluation: FxpCorridorEvaluation | null }> => {
        let evaluation: FxpCorridorEvaluation | null = null;
        const outcome = await write(async (id) => {
          const response = await firstValueFrom(api.evaluateCorridor(id));
          evaluation = response.data;
          await Promise.all([readList(id), readProposals(id)]);
        });
        patchState(store, { lastEvaluation: evaluation });
        return { ...outcome, evaluation };
      },
      dismissProposal: (proposalId: string): Promise<FxpOutcome> =>
        write(async (id) => {
          await firstValueFrom(api.dismissProposal(proposalId));
          await Promise.all([readList(id), readProposals(id)]);
        }),
      loadClause: async (locale: FxpClauseLocale): Promise<void> => {
        const current = store.list();
        if (!current) {
          return;
        }
        patchState(store, { busy: true, clauseLocale: locale });
        try {
          const response = await firstValueFrom(api.getClausePreview(current.id, locale));
          patchState(store, { clause: response.data, busy: false });
        } catch (error) {
          patchState(store, { clause: null, busy: false, error: failureOf(error) });
        }
      },
    };
  }),
);

// --- Rounding profiles ---

export interface FxpProfilesState {
  profiles: FxpRoundingProfile[];
  meta: FxpPageMeta | null;
  filters: FxpRoundingProfileFilters;
  loading: boolean;
  error: FxpOutcome | null;
}

export const FxPricingProfilesStore = signalStore(
  withState<FxpProfilesState>({
    profiles: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(FxPricingApiService)) => {
    const read = async (filters: FxpRoundingProfileFilters): Promise<void> => {
      const response = await firstValueFrom(api.listRoundingProfiles(filters));
      patchState(store, { profiles: response.data, meta: response.meta ?? null });
    };

    return {
      load: async (filters: FxpRoundingProfileFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, error: null, filters });
        try {
          await read(filters);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      save: async (
        payload: FxpRoundingProfilePayload,
        id: string | null = null,
      ): Promise<FxpOutcome & { id: string | null }> => {
        try {
          const response = await firstValueFrom(api.saveRoundingProfile(payload, id));
          await read(store.filters());
          return { ...FXP_OK, id: response.data.id };
        } catch (error) {
          return { ...failureOf(error), id: null };
        }
      },
      remove: async (id: string): Promise<FxpOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteRoundingProfile(id));
          await read(store.filters());
        }),
    };
  }),
);

// --- Live rounding tester ---

export interface FxpTesterState {
  result: FxpRoundingPreview | null;
  loading: boolean;
  error: FxpOutcome | null;
}

/** The live rounding tester: the last answer wins, an answer that arrives late is dropped. */
export const FxPricingTesterStore = signalStore(
  withState<FxpTesterState>({ result: null, loading: false, error: null }),
  withMethods((store, api = inject(FxPricingApiService)) => {
    let sequence = 0;

    return {
      run: async (payload: FxpRoundingPreviewPayload): Promise<void> => {
        sequence += 1;
        const current = sequence;
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.previewRounding(payload));
          if (current === sequence) {
            patchState(store, { result: response.data, loading: false });
          }
        } catch (error) {
          if (current === sequence) {
            patchState(store, { result: null, loading: false, error: failureOf(error) });
          }
        }
      },
      clear: (): void => {
        sequence += 1;
        patchState(store, { result: null, loading: false, error: null });
      },
    };
  }),
);

// --- Spot rate lookup ---

export interface FxpSpotState {
  spot: FxpSpotRate | null;
  loading: boolean;
  error: FxpOutcome | null;
}

/** The latest spot rate of a pair ("use the latest spot rate" of the price list form and of the wizard). */
export const FxPricingSpotStore = signalStore(
  withState<FxpSpotState>({ spot: null, loading: false, error: null }),
  withMethods((store, api = inject(FxPricingApiService)) => ({
    fetch: async (
      from: string,
      to: string,
      source: FxpFxSource | null = null,
    ): Promise<FxpSpotRate | null> => {
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(api.getSpotRate(from, to, source));
        patchState(store, { spot: response.data, loading: false });
        return response.data;
      } catch (error) {
        patchState(store, { spot: null, loading: false, error: failureOf(error) });
        return null;
      }
    },
    clear: (): void => patchState(store, { spot: null, error: null }),
  })),
);

// --- Guided repricing ---

export type FxpWizardStep = 0 | 1 | 2;

export interface FxpRepricingState {
  list: FxpPriceList | null;
  proposal: FxpBreachProposal | null;
  step: FxpWizardStep;
  newRate: number | null;
  preserveOverrides: boolean;
  preview: FxpRepricePreview | null;
  result: FxpRepriceResult | null;
  loading: boolean;
  applying: boolean;
  error: FxpOutcome | null;
}

/** State of the guided repricing wizard: rate selection, diff of the affected items and confirmation. */
export const FxPricingRepricingStore = signalStore(
  withState<FxpRepricingState>({
    list: null,
    proposal: null,
    step: 0,
    newRate: null,
    preserveOverrides: true,
    preview: null,
    result: null,
    loading: false,
    applying: false,
    error: null,
  }),
  withComputed((store) => ({
    summary: computed(() => store.preview()?.summary ?? null),
    rows: computed(() => store.preview()?.rows ?? []),
    done: computed(() => store.result() !== null),
    canContinue: computed(() => (store.newRate() ?? 0) > 0),
  })),
  withMethods((store, api = inject(FxPricingApiService)) => ({
    /** Opens the wizard on a list: the rate starts at the rate the proposal suggests. */
    open: (list: FxpPriceList, proposal: FxpBreachProposal | null): void => {
      const suggested = proposal?.proposed_new_fx_rate ?? list.pegged_fx_rate;
      const parsed = Number(suggested);
      patchState(store, {
        list,
        proposal,
        step: 0,
        newRate: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
        preserveOverrides: true,
        preview: null,
        result: null,
        loading: false,
        applying: false,
        error: null,
      });
    },
    reset: (): void =>
      patchState(store, {
        list: null,
        proposal: null,
        step: 0,
        newRate: null,
        preserveOverrides: true,
        preview: null,
        result: null,
        loading: false,
        applying: false,
        error: null,
      }),
    setRate: (rate: number | null): void => patchState(store, { newRate: rate, preview: null }),
    back: (): void => patchState(store, { step: 0, error: null }),
    /** Reads the diff of the affected items for the chosen rate and the overrides option. */
    loadPreview: async (): Promise<boolean> => {
      const list = store.list();
      if (!list) {
        return false;
      }
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.previewReprice(list.id, {
            new_fx_rate: store.newRate(),
            preserve_manual_overrides: store.preserveOverrides(),
            proposal_id: null,
          }),
        );
        patchState(store, { preview: response.data, loading: false, step: 1 });
        return true;
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
        return false;
      }
    },
    /** The toggle "preserve manual overrides" asks for the diff again. */
    setPreserve: async (preserve: boolean): Promise<void> => {
      const list = store.list();
      patchState(store, { preserveOverrides: preserve });
      if (!list) {
        return;
      }
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.previewReprice(list.id, {
            new_fx_rate: store.newRate(),
            preserve_manual_overrides: preserve,
            proposal_id: null,
          }),
        );
        patchState(store, { preview: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    toConfirm: (): void => patchState(store, { step: 2, error: null }),
    /** Applies the repricing (with the proposal, which becomes APPLIED) and keeps the result summary. */
    apply: async (): Promise<FxpOutcome> => {
      const list = store.list();
      if (!list) {
        return FXP_OK;
      }
      patchState(store, { applying: true, error: null });
      try {
        const response = await firstValueFrom(
          api.applyReprice(list.id, {
            new_fx_rate: store.newRate(),
            preserve_manual_overrides: store.preserveOverrides(),
            proposal_id: store.proposal()?.id ?? null,
          }),
        );
        patchState(store, { result: response.data, applying: false });
        return FXP_OK;
      } catch (error) {
        const outcome = failureOf(error);
        patchState(store, { applying: false, error: outcome });
        return outcome;
      }
    },
  })),
);

// --- Margin guard of a quote or a sales order ---

export interface FxpGuardState {
  documentType: FxpDocumentType | null;
  documentId: string | null;
  evaluation: FxpMarginDocument | null;
  loading: boolean;
  unlocking: boolean;
  error: FxpOutcome | null;
  /** The module is not available to the user: the document is not guarded here (the API still decides). */
  unavailable: boolean;
}

/**
 * Real-time margin protection of the stored document on screen: evaluated after the load and after each save, it tells the host
 * which actions to disable and what a manager can unlock.
 */
export const FxPricingGuardStore = signalStore(
  withState<FxpGuardState>({
    documentType: null,
    documentId: null,
    evaluation: null,
    loading: false,
    unlocking: false,
    error: null,
    unavailable: false,
  }),
  withComputed((store) => ({
    blocked: computed(() => isBlocked(store.evaluation())),
    blockingAlerts: computed(() => store.evaluation()?.blocking_alerts ?? 0),
    lines: computed(() => store.evaluation()?.lines ?? []),
    byLine: computed(() => marginByLine(store.evaluation())),
  })),
  withMethods((store, api = inject(FxPricingApiService)) => {
    const run = async (type: FxpDocumentType, id: string): Promise<boolean> => {
      patchState(store, { loading: true, error: null, documentType: type, documentId: id });
      try {
        const response = await firstValueFrom(api.evaluateDocument(type, id));
        patchState(store, { evaluation: response.data, loading: false, unavailable: false });
        return true;
      } catch (error) {
        // Without the module (or the right to read it) the document is not guarded here: the API still decides.
        patchState(store, {
          evaluation: null,
          loading: false,
          unavailable: true,
          error: failureOf(error),
        });
        return false;
      }
    };

    /** Evaluates the same document again (after a save or an unlock). */
    const refresh = async (): Promise<boolean> => {
      const type = store.documentType();
      const id = store.documentId();
      return type && id ? run(type, id) : false;
    };

    return {
      evaluate: (type: FxpDocumentType, id: string): Promise<boolean> => run(type, id),
      refresh,
      /** Forgets the document (the host closed it). */
      clear: (): void =>
        patchState(store, {
          documentType: null,
          documentId: null,
          evaluation: null,
          loading: false,
          unavailable: false,
          error: null,
        }),
      /** A manager unlocks the blocked alerts of the document with a reason, then the document is evaluated again. */
      unlock: async (reason: string): Promise<FxpOutcome> => {
        const type = store.documentType();
        const id = store.documentId();
        if (!type || !id) {
          return FXP_OK;
        }
        patchState(store, { unlocking: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.unlockDocument(type, id, reason.trim()));
        });
        patchState(store, { unlocking: false });
        if (outcome.ok) {
          await run(type, id);
        }
        return outcome;
      },
      /**
       * The API refused an approval, an acceptance or a confirmation (HTTP 422 `margin_below_minimum`): the document is evaluated
       * again so that the blocked lines show. Returns whether the error was that refusal (the host then shows the dictionary text
       * `FXP.ERR.margin_below_minimum`).
       */
      handleRefusal: (error: unknown): boolean => {
        if (!isMarginRefusal(error)) {
          return false;
        }
        void refresh();
        return true;
      },
    };
  }),
);

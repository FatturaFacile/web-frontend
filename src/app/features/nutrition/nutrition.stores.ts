import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Subscription } from 'rxjs';
import {
  NuBill,
  NuBillingDocument,
  NuBillingPayload,
  NuBillingProfile,
  NuBillingProfilePayload,
  NuCatalogs,
  NuComparison,
  NuDashboard,
  NuDiaryEntry,
  NuDiaryFilters,
  NuDiarySummary,
  NuDictionary,
  NuFood,
  NuFoodFilters,
  NuHydration,
  NuLogMealPayload,
  NuMealPlan,
  NuMealPlanPayload,
  NuMeasurement,
  NuMeasurementPayload,
  NuMeasurementPreview,
  NuPackage,
  NuPackagePayload,
  NuPageMeta,
  NuRecord,
  NuRecordFilters,
  NuRecordPayload,
  NuShoppingItem,
  NuShoppingList,
  NuSubstitutionPayload,
  NuSubstitutionPreview,
  NuTotals,
  NuTransmissionPayload,
  NuTrend,
  NutritionApiService,
} from '@core';
import {
  aggregateItems,
  attempt,
  downloadAs,
  draftOfItem,
  failureOf,
  itemPayloadOf,
  macroSplitOf,
  NU_OK,
  NuItemDraft,
  NuOutcome,
} from './nutrition.util';

// --- Lookups ---

export interface NuLookupState {
  dictionary: NuDictionary | null;
  loaded: boolean;
}

/** Catalogs of the dictionary (enumerations, PAL levels, cantons, tariff 590), loaded once. */
export const NutritionLookupStore = signalStore(
  { providedIn: 'root' },
  withState<NuLookupState>({ dictionary: null, loaded: false }),
  withComputed((store) => ({
    catalogs: computed<NuCatalogs | null>(() => store.dictionary()?.catalogs ?? null),
  })),
  withMethods((store, api = inject(NutritionApiService)) => ({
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

export interface NuDashboardState {
  dashboard: NuDashboard | null;
  loading: boolean;
  error: NuOutcome | null;
}

export const NutritionDashboardStore = signalStore(
  withState<NuDashboardState>({ dashboard: null, loading: false, error: null }),
  withMethods((store, api = inject(NutritionApiService)) => ({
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

// --- Patients list ---

export interface NuRecordsState {
  records: NuRecord[];
  meta: NuPageMeta | null;
  filters: NuRecordFilters;
  loading: boolean;
  error: NuOutcome | null;
}

export const NutritionRecordsStore = signalStore(
  withState<NuRecordsState>({ records: [], meta: null, filters: {}, loading: false, error: null }),
  withMethods((store, api = inject(NutritionApiService)) => ({
    load: async (filters: NuRecordFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, error: null, filters });
      try {
        const response = await firstValueFrom(api.listRecords(filters));
        patchState(store, { records: response.data, meta: response.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    /** Opens a record (`id` null) or changes one; the list is read again on success. */
    save: async (
      payload: Partial<NuRecordPayload>,
      id: string | null = null,
    ): Promise<NuOutcome & { id: string | null }> => {
      try {
        const response = await firstValueFrom(api.saveRecord(payload, id));
        const filters = store.filters();
        const list = await firstValueFrom(api.listRecords(filters));
        patchState(store, { records: list.data, meta: list.meta ?? null });
        return { ...NU_OK, id: response.data.id };
      } catch (error) {
        return { ...failureOf(error), id: null };
      }
    },
  })),
);

// --- One patient ---

export interface NuRecordState {
  record: NuRecord | null;
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

/** The patient on screen with the active care package and the latest visit. */
export const NutritionRecordStore = signalStore(
  withState<NuRecordState>({ record: null, loading: false, busy: false, error: null }),
  withMethods((store, api = inject(NutritionApiService)) => {
    const read = async (id: string): Promise<void> => {
      const response = await firstValueFrom(api.getRecord(id));
      patchState(store, { record: response.data });
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await read(id);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, record: null, error: failureOf(error) });
        }
      },
      /** Reads the patient again (a visit, a package or an invoice changed it) without the loading state. */
      refresh: async (): Promise<void> => {
        const current = store.record();
        if (current) {
          try {
            await read(current.id);
          } catch {
            // The screen keeps what it shows.
          }
        }
      },
      save: async (payload: Partial<NuRecordPayload>): Promise<NuOutcome> => {
        const current = store.record();
        if (!current) {
          return NU_OK;
        }
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.saveRecord(payload, current.id));
          await read(current.id);
        });
        patchState(store, { busy: false });
        return outcome;
      },
      archive: async (): Promise<NuOutcome> => {
        const current = store.record();
        if (!current) {
          return NU_OK;
        }
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.archiveRecord(current.id));
          await read(current.id);
        });
        patchState(store, { busy: false });
        return outcome;
      },
    };
  }),
);

// --- Anthropometry and BIA ---

export interface NuMeasurementsState {
  measurements: NuMeasurement[];
  meta: NuPageMeta | null;
  packages: NuPackage[];
  trend: NuTrend | null;
  comparison: NuComparison | null;
  loading: boolean;
  comparing: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionMeasurementsStore = signalStore(
  withState<NuMeasurementsState>({
    measurements: [],
    meta: null,
    packages: [],
    trend: null,
    comparison: null,
    loading: false,
    comparing: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    points: computed(() => store.trend()?.points ?? []),
    activePackages: computed(() => store.packages().filter((item) => item.status === 'active')),
  })),
  withMethods((store, api = inject(NutritionApiService)) => {
    const load = async (recordId: string, page = 1): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [measurements, packages, trend, comparison] = await Promise.all([
          firstValueFrom(api.listMeasurements(recordId, { page, per_page: 25 })),
          firstValueFrom(api.listPackages(recordId)),
          firstValueFrom(api.getTrend(recordId)),
          firstValueFrom(api.compare(recordId)),
        ]);
        patchState(store, {
          measurements: measurements.data,
          meta: measurements.meta ?? null,
          packages: packages.data,
          trend: trend.data,
          comparison: comparison.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Compares two chosen visits (the latest one against the previous one when none is given). */
      compare: async (
        recordId: string,
        current: string | null,
        previous: string | null,
      ): Promise<NuOutcome> => {
        patchState(store, { comparing: true });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.compare(recordId, current, previous));
          patchState(store, { comparison: response.data });
        });
        patchState(store, { comparing: false });
        return outcome;
      },
      create: async (recordId: string, payload: NuMeasurementPayload): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() =>
          firstValueFrom(api.createMeasurement(recordId, payload)),
        );
        patchState(store, { busy: false });
        if (outcome.ok) {
          await load(recordId);
        }
        return outcome;
      },
      remove: async (recordId: string, id: string): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.deleteMeasurement(id)));
        patchState(store, { busy: false });
        if (outcome.ok) {
          await load(recordId);
        }
        return outcome;
      },
      downloadReport: async (recordId: string, filename: string): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const blob = await firstValueFrom(api.downloadReport(recordId));
          downloadAs(blob, filename, 'application/pdf');
        });
        patchState(store, { busy: false });
        return outcome;
      },
    };
  }),
);

// --- Live calculation of the measurement form ---

export interface NuPreviewState {
  result: NuMeasurementPreview | null;
  loading: boolean;
  error: NuOutcome | null;
}

/** Live calculation: a new request cancels the one still in flight, so the last answer always wins. */
export const NutritionPreviewStore = signalStore(
  withState<NuPreviewState>({ result: null, loading: false, error: null }),
  withMethods((store, api = inject(NutritionApiService)) => {
    let inFlight: Subscription | null = null;

    const cancel = (): void => {
      inFlight?.unsubscribe();
      inFlight = null;
    };

    return {
      preview: (recordId: string, payload: NuMeasurementPayload): void => {
        cancel();
        patchState(store, { loading: true, error: null });
        inFlight = api.previewMeasurement(recordId, payload).subscribe({
          next: (response) => {
            patchState(store, { result: response.data, loading: false });
          },
          error: (error: unknown) => {
            patchState(store, { loading: false, error: failureOf(error) });
          },
        });
      },
      clear: (): void => {
        cancel();
        patchState(store, { result: null, loading: false, error: null });
      },
      cancel,
    };
  }),
);

// --- Meal plans ---

export interface NuPlansState {
  plans: NuMealPlan[];
  plan: NuMealPlan | null;
  /** Working copy of the items of the plan on screen. */
  items: NuItemDraft[];
  dirty: boolean;
  /** Totals confirmed by the API. */
  serverTotals: NuTotals | null;
  foods: NuFood[];
  foodsLoading: boolean;
  substitution: NuSubstitutionPreview | null;
  substituting: boolean;
  shopping: NuShoppingList | null;
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionPlansStore = signalStore(
  withState<NuPlansState>({
    plans: [],
    plan: null,
    items: [],
    dirty: false,
    serverTotals: null,
    foods: [],
    foodsLoading: false,
    substitution: null,
    substituting: false,
    shopping: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => {
    const aggregate = computed(() => aggregateItems(store.items()));
    return {
      aggregate,
      /** Energy distribution of the daily average. */
      split: computed(() => macroSplitOf(aggregate().dailyAverage)),
      locked: computed(() => store.plan()?.status === 'archived'),
    };
  }),
  withMethods((store, api = inject(NutritionApiService)) => {
    const applyPlan = (plan: NuMealPlan): void => {
      patchState(store, {
        plan,
        items: (plan.items ?? []).map(draftOfItem),
        dirty: false,
        shopping: plan.shopping_list ?? null,
      });
    };

    const loadPlans = async (recordId: string): Promise<void> => {
      const response = await firstValueFrom(api.listMealPlans(recordId, { per_page: 50 }));
      patchState(store, { plans: response.data });
    };

    const select = async (planId: string): Promise<void> => {
      patchState(store, { loading: true, error: null, substitution: null });
      try {
        const [plan, totals] = await Promise.all([
          firstValueFrom(api.getMealPlan(planId)),
          firstValueFrom(api.getTotals(planId)),
        ]);
        applyPlan(plan.data);
        patchState(store, { serverTotals: totals.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    /** Runs a write, then reads the plan list and the plan again so that they follow the API. */
    const write = async (recordId: string, work: () => Promise<unknown>): Promise<NuOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(work);
      if (outcome.ok) {
        await attempt(async () => {
          await loadPlans(recordId);
          const current = store.plan();
          if (current) {
            await select(current.id);
          }
        });
      }
      patchState(store, { busy: false });
      return outcome;
    };

    return {
      loadPlans: async (recordId: string, preferredId: string | null = null): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await loadPlans(recordId);
          const plans = store.plans();
          const target =
            plans.find((item) => item.id === preferredId) ??
            plans.find((item) => item.status === 'published') ??
            plans.find((item) => item.status === 'draft') ??
            plans[0];
          patchState(store, { loading: false });
          if (target) {
            await select(target.id);
          } else {
            patchState(store, {
              plan: null,
              items: [],
              serverTotals: null,
              shopping: null,
              dirty: false,
            });
          }
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      select,
      create: async (
        recordId: string,
        payload: NuMealPlanPayload,
      ): Promise<NuOutcome & { id: string | null }> => {
        patchState(store, { busy: true });
        try {
          const response = await firstValueFrom(api.createMealPlan(recordId, payload));
          await loadPlans(recordId);
          await select(response.data.id);
          patchState(store, { busy: false });
          return { ...NU_OK, id: response.data.id };
        } catch (error) {
          patchState(store, { busy: false });
          return { ...failureOf(error), id: null };
        }
      },
      /** Replaces the items of the working copy (the planner edits it, nothing is saved yet). */
      setItems: (items: NuItemDraft[]): void => {
        patchState(store, { items, dirty: true });
      },
      /** Saves the header of the plan and, unless told otherwise, its items. */
      save: (recordId: string, header: NuMealPlanPayload, withItems = true): Promise<NuOutcome> => {
        const current = store.plan();
        if (!current) {
          return Promise.resolve(NU_OK);
        }
        const payload: NuMealPlanPayload = withItems
          ? { ...header, items: store.items().map(itemPayloadOf) }
          : header;
        return write(recordId, () => firstValueFrom(api.updateMealPlan(current.id, payload)));
      },
      /** Publishes to the patient app: the header and the items are saved first (`PUT`), then the plan is published (`POST`). */
      publish: (recordId: string, header: NuMealPlanPayload): Promise<NuOutcome> => {
        const current = store.plan();
        if (!current) {
          return Promise.resolve(NU_OK);
        }
        const payload: NuMealPlanPayload = { ...header, items: store.items().map(itemPayloadOf) };
        return write(recordId, async () => {
          await firstValueFrom(api.updateMealPlan(current.id, payload));
          await firstValueFrom(api.publishMealPlan(current.id));
        });
      },
      archive: (recordId: string): Promise<NuOutcome> => {
        const current = store.plan();
        if (!current) {
          return Promise.resolve(NU_OK);
        }
        return write(recordId, () => firstValueFrom(api.archiveMealPlan(current.id)));
      },
      refreshTotals: async (): Promise<void> => {
        const current = store.plan();
        if (!current) {
          return;
        }
        try {
          const response = await firstValueFrom(api.getTotals(current.id));
          patchState(store, { serverTotals: response.data });
        } catch {
          // The client side totals stay on screen.
        }
      },
      loadFoods: async (filters: NuFoodFilters = {}): Promise<void> => {
        patchState(store, { foodsLoading: true });
        try {
          const response = await firstValueFrom(api.listFoods({ per_page: 50, ...filters }));
          patchState(store, { foods: response.data, foodsLoading: false });
        } catch {
          patchState(store, { foods: [], foodsLoading: false });
        }
      },
      previewSubstitution: async (payload: NuSubstitutionPayload): Promise<NuOutcome> => {
        patchState(store, { substituting: true, substitution: null });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.previewSubstitution(payload));
          patchState(store, { substitution: response.data });
        });
        patchState(store, { substituting: false });
        return outcome;
      },
      clearSubstitution: (): void => {
        patchState(store, { substitution: null });
      },
      loadShopping: async (): Promise<NuOutcome> => {
        const current = store.plan();
        if (!current) {
          return NU_OK;
        }
        return attempt(async () => {
          const response = await firstValueFrom(api.getShoppingList(current.id));
          patchState(store, { shopping: response.data });
        });
      },
      regenerateShopping: async (pantry: string[]): Promise<NuOutcome> => {
        const current = store.plan();
        if (!current) {
          return NU_OK;
        }
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.regenerateShoppingList(current.id, pantry));
          patchState(store, { shopping: response.data });
        });
        patchState(store, { busy: false });
        return outcome;
      },
    };
  }),
);

// --- Food diary ---

export interface NuDiaryState {
  entries: NuDiaryEntry[];
  meta: NuPageMeta | null;
  filters: NuDiaryFilters;
  summary: NuDiarySummary | null;
  /** Hydration target (ml per day) of the published plan, the water bars compare against it. */
  hydrationTarget: number | null;
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionDiaryStore = signalStore(
  withState<NuDiaryState>({
    entries: [],
    meta: null,
    filters: {},
    summary: null,
    hydrationTarget: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(NutritionApiService)) => {
    const loadTarget = async (recordId: string): Promise<void> => {
      try {
        const plans = await firstValueFrom(api.listMealPlans(recordId, { status: 'published' }));
        patchState(store, { hydrationTarget: plans.data[0]?.hydration_target_ml ?? null });
      } catch {
        patchState(store, { hydrationTarget: null });
      }
    };

    const loadSummary = async (recordId: string, from?: string, to?: string): Promise<void> => {
      try {
        const response = await firstValueFrom(api.diarySummary(recordId, from, to));
        patchState(store, { summary: response.data });
      } catch {
        patchState(store, { summary: null });
      }
    };

    return {
      load: async (recordId: string, filters: NuDiaryFilters = store.filters()): Promise<void> => {
        patchState(store, { loading: true, error: null, filters });
        try {
          const [entries] = await Promise.all([
            firstValueFrom(api.listDiary(recordId, { per_page: 25, ...filters })),
            loadSummary(recordId, filters.from, filters.to),
            loadTarget(recordId),
          ]);
          patchState(store, { entries: entries.data, meta: entries.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      /** Marks an entry as reviewed with an optional reply; the entry and the summary follow the API. */
      review: async (recordId: string, id: string, feedback: string | null): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.reviewDiary(id, feedback));
          patchState(store, {
            entries: store.entries().map((entry) => (entry.id === id ? response.data : entry)),
          });
          await loadSummary(recordId, store.filters().from, store.filters().to);
        });
        patchState(store, { busy: false });
        return outcome;
      },
    };
  }),
);

// --- Care packages ---

export interface NuPackagesState {
  packages: NuPackage[];
  /** Visits of the patient: the consumption of a package is derived from them. */
  visits: NuMeasurement[];
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionPackagesStore = signalStore(
  withState<NuPackagesState>({
    packages: [],
    visits: [],
    loading: false,
    busy: false,
    error: null,
  }),
  withMethods((store, api = inject(NutritionApiService)) => {
    const load = async (recordId: string): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [packages, visits] = await Promise.all([
          firstValueFrom(api.listPackages(recordId)),
          firstValueFrom(api.listMeasurements(recordId, { per_page: 100 })),
        ]);
        patchState(store, { packages: packages.data, visits: visits.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    const write = async (recordId: string, work: () => Promise<unknown>): Promise<NuOutcome> => {
      patchState(store, { busy: true });
      const outcome = await attempt(work);
      patchState(store, { busy: false });
      if (outcome.ok) {
        await load(recordId);
      }
      return outcome;
    };

    return {
      load,
      create: (recordId: string, payload: NuPackagePayload) =>
        write(recordId, () => firstValueFrom(api.createPackage(recordId, payload))),
      update: (recordId: string, id: string, payload: Partial<NuPackagePayload>) =>
        write(recordId, () => firstValueFrom(api.updatePackage(id, payload))),
      cancel: (recordId: string, id: string) =>
        write(recordId, () => firstValueFrom(api.cancelPackage(id))),
      scheduleNext: (recordId: string, id: string, date: string) =>
        write(recordId, () => firstValueFrom(api.scheduleNext(id, date))),
      remind: (recordId: string, id: string) =>
        write(recordId, () => firstValueFrom(api.remind(id))),
    };
  }),
);

// --- Healthcare billing ---

export interface NuBillingState {
  profile: NuBillingProfile | null;
  documents: NuBillingDocument[];
  /** Packages of the patient: the ones still active can be billed. */
  packages: NuPackage[];
  bill: NuBill | null;
  previewing: boolean;
  previewError: NuOutcome | null;
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionBillingStore = signalStore(
  withState<NuBillingState>({
    profile: null,
    documents: [],
    packages: [],
    bill: null,
    previewing: false,
    previewError: null,
    loading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    jurisdiction: computed(() => store.profile()?.jurisdiction ?? 'IT'),
  })),
  withMethods((store, api = inject(NutritionApiService)) => {
    let inFlight: Subscription | null = null;

    const loadDocuments = async (recordId: string): Promise<void> => {
      const [documents, packages] = await Promise.all([
        firstValueFrom(api.listDocuments(recordId)),
        firstValueFrom(api.listPackages(recordId)),
      ]);
      patchState(store, { documents: documents.data, packages: packages.data });
    };

    return {
      loadProfile: async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(api.getBillingProfile());
          patchState(store, { profile: response.data, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      saveProfile: async (payload: NuBillingProfilePayload): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          const response = await firstValueFrom(api.saveBillingProfile(payload));
          patchState(store, { profile: response.data });
        });
        patchState(store, { busy: false });
        return outcome;
      },
      loadDocuments: async (recordId: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await loadDocuments(recordId);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      /** Invoice preview; a new request cancels the one in flight. */
      previewBill: (recordId: string, payload: NuBillingPayload): void => {
        inFlight?.unsubscribe();
        patchState(store, { previewing: true, previewError: null });
        inFlight = api.previewBilling(recordId, payload).subscribe({
          next: (response) => {
            patchState(store, { bill: response.data, previewing: false });
          },
          error: (error: unknown) => {
            patchState(store, { bill: null, previewing: false, previewError: failureOf(error) });
          },
        });
      },
      clearPreview: (): void => {
        inFlight?.unsubscribe();
        inFlight = null;
        patchState(store, { bill: null, previewing: false, previewError: null });
      },
      createInvoice: async (
        recordId: string,
        payload: NuBillingPayload,
      ): Promise<NuOutcome & { document: NuBillingDocument | null }> => {
        patchState(store, { busy: true });
        try {
          const response = await firstValueFrom(api.createInvoice(recordId, payload));
          await attempt(() => loadDocuments(recordId));
          patchState(store, { busy: false, bill: null });
          return { ...NU_OK, document: response.data };
        } catch (error) {
          patchState(store, { busy: false });
          return { ...failureOf(error), document: null };
        }
      },
      recordTransmission: async (
        recordId: string,
        id: string,
        payload: NuTransmissionPayload,
      ): Promise<NuOutcome> => {
        patchState(store, { busy: true });
        const outcome = await attempt(async () => {
          await firstValueFrom(api.recordTransmission(id, payload));
          await loadDocuments(recordId);
        });
        patchState(store, { busy: false });
        return outcome;
      },
      downloadXml: async (document: NuBillingDocument): Promise<NuOutcome> =>
        attempt(async () => {
          const xml = await firstValueFrom(api.getDocumentXml(document.id));
          downloadAs(xml, `invoice-${document.id}.xml`, 'application/xml');
        }),
    };
  }),
);

// --- Patient app (portal) ---

export interface NuPortalState {
  recordId: string | null;
  plan: NuMealPlan | null;
  totals: NuTotals | null;
  hydration: NuHydration | null;
  diary: NuDiaryEntry[];
  loading: boolean;
  busy: boolean;
  error: NuOutcome | null;
}

export const NutritionPortalStore = signalStore(
  withState<NuPortalState>({
    recordId: null,
    plan: null,
    totals: null,
    hydration: null,
    diary: [],
    loading: false,
    busy: false,
    error: null,
  }),
  withComputed((store) => ({
    shoppingItems: computed<NuShoppingItem[]>(() => store.plan()?.shopping_list?.items ?? []),
  })),
  withMethods((store, api = inject(NutritionApiService)) => {
    const load = async (recordId: string): Promise<void> => {
      patchState(store, { loading: true, error: null, recordId });
      try {
        const [plan, diary] = await Promise.all([
          firstValueFrom(api.getPatientPlan(recordId)),
          firstValueFrom(api.listPatientDiary(recordId, { per_page: 20 })),
        ]);
        patchState(store, {
          plan: plan.data.meal_plan,
          totals: plan.data.totals,
          hydration: plan.data.hydration,
          diary: diary.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    };

    return {
      load,
      /** Checks or unchecks a line of the shopping list; the list of the answer replaces the one on screen. */
      checkItem: async (foodName: string, checked: boolean): Promise<NuOutcome> => {
        const plan = store.plan();
        if (!plan) {
          return NU_OK;
        }
        return attempt(async () => {
          const response = await firstValueFrom(api.checkShoppingItem(plan.id, foodName, checked));
          patchState(store, { plan: { ...plan, shopping_list: response.data } });
        });
      },
      logMeal: async (payload: NuLogMealPayload, photos: File[]): Promise<NuOutcome> => {
        const recordId = store.recordId();
        if (!recordId) {
          return NU_OK;
        }
        patchState(store, { busy: true });
        const outcome = await attempt(() => firstValueFrom(api.logMeal(recordId, payload, photos)));
        patchState(store, { busy: false });
        if (outcome.ok) {
          await load(recordId);
        }
        return outcome;
      },
    };
  }),
);

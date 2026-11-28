import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  EquineApiService,
  EqBox,
  EqBoxPayload,
  EqCompliance,
  EqCryoMap,
  EqCycle,
  EqCyclePayload,
  EqDiaryEntry,
  EqDiaryFilters,
  EqDiaryPayload,
  EqDictionary,
  EqDossier,
  EqDossierDetail,
  EqDossierFilters,
  EqDossierPayload,
  EqExamPayload,
  EqExpensePayload,
  EqFarrierLogPayload,
  EqFarrierScheduleRow,
  EqFeedingSheetRow,
  EqFoalingPayload,
  EqFoodChainStatus,
  EqInvoiceBatch,
  EqInvoicePayload,
  EqLot,
  EqLotPayload,
  EqMedication,
  EqMedicationPayload,
  EqMedicationPreview,
  EqMedicationPreviewPayload,
  EqPageMeta,
  EqPpe,
  EqPpeCompletePayload,
  EqPpePayload,
  EqPpeReport,
  EqShipment,
  EqShipmentPayload,
  EqShipmentStatus,
  EqSharePayload,
  EqStrawPayload,
  EqSyndicatePreview,
  EqSyndicatePreviewQuery,
  EqVisit,
  EqVisitFilters,
  EqVisitPayload,
} from '@core';
import { attempt, EQ_OK, EqOutcome, failureOf } from './equine.util';

/** Replaces the item with the same id, or puts the new one first. */
function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Lookups ---

export interface EqLookupState {
  dictionary: EqDictionary | null;
  dossiers: EqDossier[];
  loaded: boolean;
}

/** Catalogs of the dictionary (substances, projections, flexion tests...) and the dossiers of the selects, loaded once. */
export const EquineLookupStore = signalStore(
  { providedIn: 'root' },
  withState<EqLookupState>({ dictionary: null, dossiers: [], loaded: false }),
  withComputed((store) => ({
    catalogs: computed(() => store.dictionary()?.catalogs ?? null),
    substances: computed(() => store.dictionary()?.catalogs.substances ?? []),
    projections: computed(() => store.dictionary()?.catalogs.radiographic_projections ?? []),
    flexionTests: computed(() => store.dictionary()?.catalogs.flexion_tests ?? []),
    shoeingTypes: computed(() => store.dictionary()?.catalogs.shoeing_types ?? []),
    pregnancyCheckDays: computed(() => store.dictionary()?.catalogs.pregnancy_check_days ?? []),
    mares: computed(() => store.dossiers().filter((dossier) => dossier.sex === 'MARE')),
    stallions: computed(() => store.dossiers().filter((dossier) => dossier.sex === 'STALLION')),
  })),
  withMethods((store, api = inject(EquineApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [dictionary, dossiers] = await Promise.all([
          firstValueFrom(api.getDictionary()),
          firstValueFrom(api.listDossiers({ per_page: 100 })),
        ]);
        patchState(store, { dictionary: dictionary.data, dossiers: dossiers.data, loaded: true });
      } catch {
        patchState(store, { dictionary: null, dossiers: [], loaded: false });
      }
    },
    refreshDossiers: async (): Promise<void> => {
      try {
        const dossiers = await firstValueFrom(api.listDossiers({ per_page: 100 }));
        patchState(store, { dossiers: dossiers.data });
      } catch {
        patchState(store, { dossiers: [] });
      }
    },
  })),
);

// --- Dashboard ---

export interface EqDashboardState {
  compliance: EqCompliance | null;
  days: number;
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineDashboardStore = signalStore(
  withState<EqDashboardState>({ compliance: null, days: 30, loading: false, error: null }),
  withMethods((store, api = inject(EquineApiService)) => ({
    load: async (days: number = store.days()): Promise<void> => {
      patchState(store, { days, loading: true, error: null });
      try {
        const compliance = (await firstValueFrom(api.getCompliance(days))).data;
        patchState(store, { compliance, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
  })),
);

// --- Dossiers ---

export interface EqDossiersState {
  items: EqDossier[];
  meta: EqPageMeta | null;
  detail: EqDossierDetail | null;
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineDossiersStore = signalStore(
  withState<EqDossiersState>({ items: [], meta: null, detail: null, loading: false, error: null }),
  withMethods((store, api = inject(EquineApiService)) => {
    /** The writes answer with the saved resource, but the 360 view always shows the full dossier the API returns on read. */
    const refresh = async (id: string): Promise<void> => {
      const detail = (await firstValueFrom(api.getDossier(id))).data;
      patchState(store, { detail, items: upsert(store.items(), detail) });
    };

    return {
      load: async (filters: EqDossierFilters = {}): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const page = await firstValueFrom(api.listDossiers({ per_page: 25, ...filters }));
          patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      open: async (id: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, {
            detail: (await firstValueFrom(api.getDossier(id))).data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { detail: null, loading: false, error: failureOf(error) });
        }
      },
      /** Creates a dossier; the answer carries its id so the screen can open the 360 view. */
      create: async (payload: EqDossierPayload): Promise<EqOutcome & { id: string | null }> => {
        try {
          const saved = (await firstValueFrom(api.saveDossier(payload))).data;
          patchState(store, { items: upsert(store.items(), saved) });
          return { ...EQ_OK, id: saved.id };
        } catch (error) {
          return { ...failureOf(error), id: null };
        }
      },
      save: (payload: EqDossierPayload, id: string): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveDossier(payload, id));
          await refresh(id);
        }),
      /** The NON_DPA status is irreversible: the API refuses a revert with `food_chain_locked`. */
      setFoodChain: (id: string, status: EqFoodChainStatus): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.setFoodChain(id, status));
          await refresh(id);
        }),
      saveShares: (id: string, shares: EqSharePayload[]): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveShares(id, shares));
          await refresh(id);
        }),
      close: (): void => patchState(store, { detail: null }),
    };
  }),
);

// --- Clinical: visits, medication, pre-purchase exam ---

export interface EqClinicalState {
  visits: EqVisit[];
  medications: EqMedication[];
  lots: EqLot[];
  preview: EqMedicationPreview | null;
  previewing: boolean;
  previewError: EqOutcome | null;
  ppe: EqPpe | null;
  report: EqPpeReport | null;
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineClinicalStore = signalStore(
  withState<EqClinicalState>({
    visits: [],
    medications: [],
    lots: [],
    preview: null,
    previewing: false,
    previewError: null,
    ppe: null,
    report: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EquineApiService)) => ({
    loadVisits: async (filters: EqVisitFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const visits = (await firstValueFrom(api.listVisits(filters))).data;
        patchState(store, { visits, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error) });
      }
    },
    loadMedications: async (dossierId?: string): Promise<void> => {
      try {
        const medications = (await firstValueFrom(api.listMedications(dossierId))).data;
        patchState(store, { medications });
      } catch (error) {
        patchState(store, { medications: [], error: failureOf(error) });
      }
    },
    loadLots: async (): Promise<void> => {
      try {
        patchState(store, { lots: (await firstValueFrom(api.listLots())).data });
      } catch {
        patchState(store, { lots: [] });
      }
    },
    saveVisit: (payload: EqVisitPayload): Promise<EqOutcome> =>
      attempt(async () => {
        const visit = (await firstValueFrom(api.saveVisit(payload))).data;
        patchState(store, { visits: upsert(store.visits(), visit) });
      }),
    saveLot: (payload: EqLotPayload): Promise<EqOutcome> =>
      attempt(async () => {
        const lot = (await firstValueFrom(api.saveLot(payload))).data;
        patchState(store, { lots: upsert(store.lots(), lot) });
      }),
    /** Asks the API what an administration would do (DPA block, withdrawal, passport annotation) before it is recorded. */
    previewMedication: async (payload: EqMedicationPreviewPayload): Promise<void> => {
      patchState(store, { previewing: true, previewError: null });
      try {
        const preview = (await firstValueFrom(api.previewMedication(payload))).data;
        patchState(store, { preview, previewing: false });
      } catch (error) {
        patchState(store, { preview: null, previewing: false, previewError: failureOf(error) });
      }
    },
    clearPreview: (): void =>
      patchState(store, { preview: null, previewing: false, previewError: null }),
    administer: (payload: EqMedicationPayload): Promise<EqOutcome> =>
      attempt(async () => {
        const medication = (await firstValueFrom(api.administerMedication(payload))).data;
        patchState(store, { medications: upsert(store.medications(), medication) });
        // The lot lost volume: refresh the selector.
        patchState(store, { lots: (await firstValueFrom(api.listLots())).data });
      }),
    /** Saves the progress of the exam (any subset of stages); the API creates the exam on the first save. */
    savePpe: (visitId: string, payload: EqPpePayload): Promise<EqOutcome> =>
      attempt(async () => {
        patchState(store, { ppe: (await firstValueFrom(api.savePpe(visitId, payload))).data });
      }),
    loadReport: async (ppeId: string): Promise<void> => {
      try {
        patchState(store, { report: (await firstValueFrom(api.getPpeReport(ppeId))).data });
      } catch {
        patchState(store, { report: null });
      }
    },
    completePpe: (id: string, payload: EqPpeCompletePayload): Promise<EqOutcome> =>
      attempt(async () => {
        const ppe = (await firstValueFrom(api.completePpe(id, payload))).data;
        patchState(store, { ppe });
        patchState(store, { report: (await firstValueFrom(api.getPpeReport(id))).data });
      }),
    closePpe: (): void => patchState(store, { ppe: null, report: null }),
  })),
);

// --- Reproduction and cryo bank ---

export interface EqReproductionState {
  cycles: EqCycle[];
  selected: EqCycle | null;
  cryoMap: EqCryoMap | null;
  shipments: EqShipment[];
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineReproductionStore = signalStore(
  withState<EqReproductionState>({
    cycles: [],
    selected: null,
    cryoMap: null,
    shipments: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EquineApiService)) => {
    const replaceCycle = (cycle: EqCycle): void =>
      patchState(store, { cycles: upsert(store.cycles(), cycle), selected: cycle });

    return {
      loadCycles: async (mareDossierId?: string): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const cycles = (await firstValueFrom(api.listCycles(mareDossierId))).data;
          patchState(store, { cycles, loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      openCycle: async (id: string): Promise<void> => {
        try {
          patchState(store, { selected: (await firstValueFrom(api.getCycle(id))).data });
        } catch (error) {
          patchState(store, { selected: null, error: failureOf(error) });
        }
      },
      closeCycle: (): void => patchState(store, { selected: null }),
      saveCycle: (payload: EqCyclePayload): Promise<EqOutcome> =>
        attempt(async () => {
          replaceCycle((await firstValueFrom(api.saveCycle(payload))).data);
        }),
      addExam: (cycleId: string, payload: EqExamPayload): Promise<EqOutcome> =>
        attempt(async () => {
          replaceCycle((await firstValueFrom(api.addExam(cycleId, payload))).data);
        }),
      recordFoaling: (cycleId: string, payload: EqFoalingPayload): Promise<EqOutcome> =>
        attempt(async () => {
          replaceCycle((await firstValueFrom(api.recordFoaling(cycleId, payload))).data);
        }),
      loadCryo: async (): Promise<void> => {
        try {
          const [cryoMap, shipments] = await Promise.all([
            firstValueFrom(api.getCryoMap()),
            firstValueFrom(api.listShipments()),
          ]);
          patchState(store, { cryoMap: cryoMap.data, shipments: shipments.data });
        } catch (error) {
          patchState(store, { cryoMap: null, shipments: [], error: failureOf(error) });
        }
      },
      saveStraw: (payload: EqStrawPayload): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveStraw(payload));
          patchState(store, { cryoMap: (await firstValueFrom(api.getCryoMap())).data });
        }),
      saveShipment: (payload: EqShipmentPayload): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveShipment(payload));
          const [cryoMap, shipments] = await Promise.all([
            firstValueFrom(api.getCryoMap()),
            firstValueFrom(api.listShipments()),
          ]);
          patchState(store, { cryoMap: cryoMap.data, shipments: shipments.data });
        }),
      updateShipment: (id: string, status: EqShipmentStatus): Promise<EqOutcome> =>
        attempt(async () => {
          const shipment = (await firstValueFrom(api.updateShipment(id, status))).data;
          patchState(store, { shipments: upsert(store.shipments(), shipment) });
        }),
    };
  }),
);

// --- Stable and farrier ---

export interface EqStableState {
  boxes: EqBox[];
  feedingSheet: EqFeedingSheetRow[];
  diary: EqDiaryEntry[];
  schedule: EqFarrierScheduleRow[];
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineStableStore = signalStore(
  withState<EqStableState>({
    boxes: [],
    feedingSheet: [],
    diary: [],
    schedule: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(EquineApiService)) => {
    const reload = async (): Promise<void> => {
      const [boxes, feedingSheet] = await Promise.all([
        firstValueFrom(api.listBoxes()),
        firstValueFrom(api.getFeedingSheet()),
      ]);
      patchState(store, { boxes: boxes.data, feedingSheet: feedingSheet.data });
    };

    return {
      load: async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          const [boxes, feedingSheet, schedule] = await Promise.all([
            firstValueFrom(api.listBoxes()),
            firstValueFrom(api.getFeedingSheet()),
            firstValueFrom(api.getFarrierSchedule()),
          ]);
          patchState(store, {
            boxes: boxes.data,
            feedingSheet: feedingSheet.data,
            schedule: schedule.data,
            loading: false,
          });
        } catch (error) {
          patchState(store, { loading: false, error: failureOf(error) });
        }
      },
      saveBox: (payload: EqBoxPayload, id: string | null = null): Promise<EqOutcome> =>
        attempt(async () => {
          const box = (await firstValueFrom(api.saveBox(payload, id))).data;
          patchState(store, { boxes: upsert(store.boxes(), box) });
        }),
      /** Puts a horse in a box (null vacates it); the feeding sheet follows the box. */
      assign: (id: string, dossierId: string | null): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.assignBox(id, dossierId));
          await reload();
        }),
      loadDiary: async (filters: EqDiaryFilters = {}): Promise<void> => {
        try {
          patchState(store, { diary: (await firstValueFrom(api.listDiary(filters))).data });
        } catch {
          patchState(store, { diary: [] });
        }
      },
      saveDiaryEntry: (payload: EqDiaryPayload): Promise<EqOutcome> =>
        attempt(async () => {
          const entry = (await firstValueFrom(api.saveDiaryEntry(payload))).data;
          patchState(store, { diary: upsert(store.diary(), entry) });
        }),
      saveFarrierLog: (payload: EqFarrierLogPayload): Promise<EqOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveFarrierLog(payload));
          patchState(store, { schedule: (await firstValueFrom(api.getFarrierSchedule())).data });
        }),
    };
  }),
);

// --- Syndicate billing ---

export interface EqBillingState {
  preview: EqSyndicatePreview | null;
  batch: EqInvoiceBatch | null;
  loading: boolean;
  error: EqOutcome | null;
}

export const EquineBillingStore = signalStore(
  withState<EqBillingState>({ preview: null, batch: null, loading: false, error: null }),
  withMethods((store, api = inject(EquineApiService)) => ({
    loadPreview: async (query: EqSyndicatePreviewQuery): Promise<void> => {
      patchState(store, { loading: true, error: null, batch: null });
      try {
        const preview = (await firstValueFrom(api.getSyndicatePreview(query))).data;
        patchState(store, { preview, loading: false });
      } catch (error) {
        patchState(store, { preview: null, loading: false, error: failureOf(error) });
      }
    },
    saveExpense: (payload: EqExpensePayload, query: EqSyndicatePreviewQuery): Promise<EqOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.saveExpense(payload));
        patchState(store, { preview: (await firstValueFrom(api.getSyndicatePreview(query))).data });
      }),
    /** One invoice per owner: the preview is refreshed afterwards so the billed expenses disappear. */
    generate: (payload: EqInvoicePayload): Promise<EqOutcome> =>
      attempt(async () => {
        const batch = (await firstValueFrom(api.generateInvoices(payload))).data;
        patchState(store, { batch });
        patchState(store, {
          preview: (
            await firstValueFrom(
              api.getSyndicatePreview({
                dossier_id: payload.dossier_id,
                from: payload.from,
                to: payload.to,
              }),
            )
          ).data,
        });
      }),
    reset: (): void => patchState(store, { preview: null, batch: null, error: null }),
  })),
);

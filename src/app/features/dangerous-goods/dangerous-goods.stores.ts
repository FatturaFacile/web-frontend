import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  AdrCatalogFilters,
  AdrDriverCertificate,
  AdrDriverPayload,
  AdrEvaluation,
  AdrLanguage,
  AdrLedgerFilters,
  AdrManualSendPayload,
  AdrMixedLoadingRule,
  AdrPageMeta,
  AdrProfile,
  AdrSdsAudience,
  AdrSdsDelivery,
  AdrSdsRevision,
  AdrSdsUploadPayload,
  AdrSimulationPayload,
  AdrUnEntry,
  AdrUnEntryPayload,
  AdrVehiclePayload,
  AdrVehicleProfile,
  DangerousGoodsApiService,
} from '@core';
import {
  AdrProblem,
  AdrProfileForm,
  isoDate,
  problemOf,
  profileFormOf,
  profilePayloadOf,
  viewOf,
} from './dangerous-goods.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface AdrOutcome {
  ok: boolean;
  problem: AdrProblem | null;
}

export const ADR_OK: AdrOutcome = { ok: true, problem: null };

async function attempt(work: () => Promise<unknown>): Promise<AdrOutcome> {
  try {
    await work();
    return ADR_OK;
  } catch (error) {
    return { ok: false, problem: problemOf(error) };
  }
}

function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- ADR compliance panel of a delivery note ---

export interface AdrPanelState {
  deliveryNoteId: string | null;
  evaluation: AdrEvaluation | null;
  language: AdrLanguage | null;
  drivers: AdrDriverCertificate[];
  vehicles: AdrVehicleProfile[];
  driverId: string | null;
  vehicleId: string | null;
  loading: boolean;
  error: AdrProblem | null;
}

/** 1,000 point gauge, mixed loading check, driver / vehicle check and ADR 5.4.3 instructions of one delivery note. */
export const AdrPanelStore = signalStore(
  withState<AdrPanelState>({
    deliveryNoteId: null,
    evaluation: null,
    language: null,
    drivers: [],
    vehicles: [],
    driverId: null,
    vehicleId: null,
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    view: computed(() => viewOf(store.evaluation())),
    visible: computed(() => store.evaluation()?.has_dangerous_goods === true),
  })),
  withMethods((store, api = inject(DangerousGoodsApiService)) => {
    const apply = (evaluation: AdrEvaluation): void =>
      patchState(store, {
        evaluation,
        driverId: evaluation.driver.certificate_id ?? store.driverId(),
        vehicleId: evaluation.vehicle.vehicle_profile_id ?? store.vehicleId(),
      });

    return {
      load: async (deliveryNoteId: string, language: AdrLanguage | null = null): Promise<void> => {
        patchState(store, { deliveryNoteId, language, loading: true, error: null });
        try {
          const [evaluation, drivers, vehicles] = await Promise.all([
            firstValueFrom(api.getDeliveryNoteSummary(deliveryNoteId, language)),
            firstValueFrom(api.listDrivers()),
            firstValueFrom(api.listVehicles()),
          ]);
          patchState(store, { drivers: drivers.data, vehicles: vehicles.data, loading: false });
          apply(evaluation.data);
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      assign: (driverId: string | null, vehicleId: string | null): Promise<AdrOutcome> =>
        attempt(async () => {
          const id = store.deliveryNoteId();
          if (id === null) {
            return;
          }
          patchState(store, { driverId, vehicleId });
          apply((await firstValueFrom(api.assignTransport(id, driverId, vehicleId))).data);
        }),
      setLanguage: (language: AdrLanguage | null): void => patchState(store, { language }),
      instructions: async (): Promise<{ outcome: AdrOutcome; blob: Blob | null }> => {
        const id = store.deliveryNoteId();
        if (id === null) {
          return { outcome: ADR_OK, blob: null };
        }
        try {
          return {
            outcome: ADR_OK,
            blob: await firstValueFrom(api.downloadInstructions(id, store.language())),
          };
        } catch (error) {
          return { outcome: { ok: false, problem: problemOf(error) }, blob: null };
        }
      },
      reset: (): void =>
        patchState(store, {
          deliveryNoteId: null,
          evaluation: null,
          error: null,
          driverId: null,
          vehicleId: null,
        }),
    };
  }),
);

// --- Product dangerous goods profile and SDS revisions ---

export interface AdrProfileState {
  productId: string | null;
  profile: AdrProfile | null;
  form: AdrProfileForm;
  revisions: AdrSdsRevision[];
  audience: AdrSdsAudience | null;
  audienceFor: string | null;
  loading: boolean;
  saving: boolean;
  error: AdrProblem | null;
}

/** Dangerous goods tab of a product: profile form and the SDS revisions with the confirmed publication workflow. */
export const AdrProfileStore = signalStore(
  withState<AdrProfileState>({
    productId: null,
    profile: null,
    form: profileFormOf(null),
    revisions: [],
    audience: null,
    audienceFor: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    drafts: computed(() => store.revisions().filter((revision) => revision.status === 'draft')),
    /** Customers that will receive the revision once it is published (the API counts eligible customers of the audience). */
    publishCount: computed(() => store.audience()?.will_receive ?? 0),
  })),
  withMethods((store, api = inject(DangerousGoodsApiService)) => ({
    load: async (productId: string): Promise<void> => {
      patchState(store, { productId, loading: true, error: null });
      try {
        const [profile, revisions] = await Promise.all([
          firstValueFrom(api.getProfile(productId)),
          firstValueFrom(api.listRevisions(productId)),
        ]);
        patchState(store, {
          profile: profile.data,
          form: profileFormOf(profile.data),
          revisions: revisions.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    patchForm: (changes: Partial<AdrProfileForm>): void =>
      patchState(store, { form: { ...store.form(), ...changes } }),
    save: async (): Promise<AdrOutcome> => {
      const productId = store.productId();
      if (productId === null) {
        return ADR_OK;
      }
      patchState(store, { saving: true });
      const outcome = await attempt(async () => {
        const saved = (
          await firstValueFrom(api.saveProfile(productId, profilePayloadOf(store.form())))
        ).data;
        patchState(store, { profile: saved, form: profileFormOf(saved) });
      });
      patchState(store, { saving: false });
      return outcome;
    },
    upload: (file: File, payload: AdrSdsUploadPayload): Promise<AdrOutcome> =>
      attempt(async () => {
        const productId = store.productId();
        if (productId === null) {
          return;
        }
        const saved = (await firstValueFrom(api.uploadRevision(productId, file, payload))).data;
        patchState(store, { revisions: upsert(store.revisions(), saved) });
      }),
    /** Step 1 of the publication: how many customers will receive the sheet, shown in the confirmation. */
    previewPublication: async (revisionId: string): Promise<AdrOutcome> => {
      patchState(store, { audience: null, audienceFor: revisionId });
      return attempt(async () => {
        patchState(store, { audience: (await firstValueFrom(api.getAudience(revisionId))).data });
      });
    },
    cancelPublication: (): void => patchState(store, { audience: null, audienceFor: null }),
    /** Step 2: after the user confirmed, the draft becomes active and the previous active one is superseded. */
    confirmPublication: (): Promise<AdrOutcome> =>
      attempt(async () => {
        const revisionId = store.audienceFor();
        if (revisionId === null) {
          return;
        }
        const published = (await firstValueFrom(api.publishRevision(revisionId))).data;
        patchState(store, {
          revisions: store
            .revisions()
            .map((revision) =>
              revision.id === published.id
                ? published
                : revision.language === published.language && revision.status === 'active'
                  ? { ...revision, status: 'superseded' as const }
                  : revision,
            ),
          audience: null,
          audienceFor: null,
        });
      }),
  })),
);

// --- UN catalogue ---

export interface AdrCatalogState {
  items: AdrUnEntry[];
  meta: AdrPageMeta | null;
  loading: boolean;
  error: AdrProblem | null;
  rules: AdrMixedLoadingRule[];
}

export const AdrCatalogStore = signalStore(
  withState<AdrCatalogState>({ items: [], meta: null, loading: false, error: null, rules: [] }),
  withMethods((store, api = inject(DangerousGoodsApiService)) => ({
    /** The ADR 7.5.2 table is reference material: the catalogue stays usable when it cannot be read. */
    loadRules: async (): Promise<void> => {
      try {
        patchState(store, { rules: (await firstValueFrom(api.listMixedLoadingRules())).data });
      } catch {
        patchState(store, { rules: [] });
      }
    },
    load: async (filters: AdrCatalogFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listCatalog({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    /** Search of the product autocomplete: the first matches by UN number or name, without touching the table. */
    search: async (query: string): Promise<AdrUnEntry[]> => {
      try {
        return (await firstValueFrom(api.listCatalog({ q: query, per_page: 15 }))).data;
      } catch {
        return [];
      }
    },
    save: (payload: Partial<AdrUnEntryPayload>, id: string | null): Promise<AdrOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveCatalogEntry(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    remove: (id: string): Promise<AdrOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteCatalogEntry(id));
        patchState(store, { items: store.items().filter((entry) => entry.id !== id) });
      }),
  })),
);

// --- SDS ledger ---

export interface AdrLedgerState {
  items: AdrSdsDelivery[];
  meta: AdrPageMeta | null;
  filters: AdrLedgerFilters;
  loading: boolean;
  error: AdrProblem | null;
}

export const AdrLedgerStore = signalStore(
  withState<AdrLedgerState>({ items: [], meta: null, filters: {}, loading: false, error: null }),
  withMethods((store, api = inject(DangerousGoodsApiService)) => ({
    load: async (filters: AdrLedgerFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listDeliveries({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    manualSend: (payload: AdrManualSendPayload): Promise<AdrOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.manualSend(payload))).data;
        patchState(store, { items: upsert(store.items(), saved) });
      }),
    export: async (format: 'csv' | 'pdf'): Promise<{ outcome: AdrOutcome; blob: Blob | null }> => {
      try {
        return {
          outcome: ADR_OK,
          blob: await firstValueFrom(api.exportDeliveries(store.filters(), format)),
        };
      } catch (error) {
        return { outcome: { ok: false, problem: problemOf(error) }, blob: null };
      }
    },
  })),
);

// --- Drivers and vehicles ---

export interface AdrEquipmentState {
  drivers: AdrDriverCertificate[];
  vehicles: AdrVehicleProfile[];
  loading: boolean;
  error: AdrProblem | null;
}

export const AdrEquipmentStore = signalStore(
  withState<AdrEquipmentState>({ drivers: [], vehicles: [], loading: false, error: null }),
  withMethods((store, api = inject(DangerousGoodsApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [drivers, vehicles] = await Promise.all([
          firstValueFrom(api.listDrivers()),
          firstValueFrom(api.listVehicles()),
        ]);
        patchState(store, { drivers: drivers.data, vehicles: vehicles.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    saveDriver: (payload: Partial<AdrDriverPayload>, id: string | null): Promise<AdrOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveDriver(payload, id))).data;
        patchState(store, { drivers: upsert(store.drivers(), saved) });
      }),
    removeDriver: (id: string): Promise<AdrOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteDriver(id));
        patchState(store, { drivers: store.drivers().filter((driver) => driver.id !== id) });
      }),
    saveVehicle: (payload: Partial<AdrVehiclePayload>, id: string | null): Promise<AdrOutcome> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveVehicle(payload, id))).data;
        patchState(store, { vehicles: upsert(store.vehicles(), saved) });
      }),
    removeVehicle: (id: string): Promise<AdrOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteVehicle(id));
        patchState(store, { vehicles: store.vehicles().filter((vehicle) => vehicle.id !== id) });
      }),
  })),
);

// --- Simulator ---

export interface AdrSimulatorLine {
  product_id: string | null;
  quantity: number | null;
  unit: string;
}

export interface AdrSimulatorState {
  lines: AdrSimulatorLine[];
  driverId: string | null;
  vehicleId: string | null;
  date: Date | null;
  language: AdrLanguage;
  result: AdrEvaluation | null;
  running: boolean;
  error: AdrProblem | null;
}

export function blankSimulatorLine(): AdrSimulatorLine {
  return { product_id: null, quantity: null, unit: 'PZ' };
}

/** What-if of the 1,000 point rule: the same calculation of the delivery notes on lines typed by the planner, nothing is saved. */
export const AdrSimulatorStore = signalStore(
  withState<AdrSimulatorState>({
    lines: [blankSimulatorLine()],
    driverId: null,
    vehicleId: null,
    date: null,
    language: 'it',
    result: null,
    running: false,
    error: null,
  }),
  withComputed((store) => ({
    payload: computed<AdrSimulationPayload>(() => ({
      items: store
        .lines()
        .filter((line) => line.product_id !== null && (line.quantity ?? 0) > 0)
        .map((line) => ({
          product_id: line.product_id as string,
          quantity: line.quantity as number,
          unit: line.unit,
        })),
      driver_certificate_id: store.driverId(),
      vehicle_profile_id: store.vehicleId(),
      date: store.date() === null ? null : isoDate(store.date() as Date),
      language: store.language(),
    })),
  })),
  withComputed((store) => ({
    canRun: computed(() => store.payload().items.length > 0 && !store.running()),
  })),
  withMethods((store, api = inject(DangerousGoodsApiService)) => ({
    addLine: (): void => patchState(store, { lines: [...store.lines(), blankSimulatorLine()] }),
    removeLine: (index: number): void =>
      patchState(store, {
        lines:
          store.lines().length > 1
            ? store.lines().filter((_, position) => position !== index)
            : [blankSimulatorLine()],
      }),
    updateLine: (index: number, changes: Partial<AdrSimulatorLine>): void =>
      patchState(store, {
        lines: store
          .lines()
          .map((line, position) => (position === index ? { ...line, ...changes } : line)),
      }),
    patch: (
      changes: Partial<Pick<AdrSimulatorState, 'driverId' | 'vehicleId' | 'date' | 'language'>>,
    ): void => patchState(store, changes),
    run: async (): Promise<void> => {
      patchState(store, { running: true, error: null });
      try {
        patchState(store, {
          result: (await firstValueFrom(api.simulate(store.payload()))).data,
          running: false,
        });
      } catch (error) {
        patchState(store, { running: false, error: problemOf(error) });
      }
    },
  })),
);

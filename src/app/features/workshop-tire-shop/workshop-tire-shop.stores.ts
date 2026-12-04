import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  WorkshopTireShopApiService,
  WtsBay,
  WtsBayPayload,
  WtsBookingPayload,
  WtsBookingResult,
  WtsBookingConfig,
  WtsCampaignDispatch,
  WtsCampaignRun,
  WtsCampaignRunResult,
  WtsCampaignSettings,
  WtsChDisposalTariff,
  WtsCheckInPayload,
  WtsCheckInResult,
  WtsDashboard,
  WtsDeposit,
  WtsDepositFilters,
  WtsInvoiceResult,
  WtsLabel,
  WtsLookupResult,
  WtsOrderWarning,
  WtsPageMeta,
  WtsPfuBracket,
  WtsPickingRow,
  WtsPlanner,
  WtsPlannerQuery,
  WtsServiceEntryPayload,
  WtsSlots,
  WtsSlotsQuery,
  WtsStorageTariff,
  WtsStorageTariffPayload,
  WtsTireReadiness,
  WtsTreadConfig,
  WtsVatRegime,
  WtsVehicle,
  WtsVehicleFilters,
  WtsVehicleOverview,
  WtsVehiclePayload,
  WtsWarehouseMap,
  WtsWarehouseMapFilters,
  WtsWorkOrder,
  WtsWorkOrderFilters,
  WtsWorkOrderPayload,
  WtsWorkOrderStatus,
} from '@core';
import {
  attempt,
  DEFAULT_BOOKING_CONFIG,
  DEFAULT_TREAD,
  DEFAULT_VAT,
  vehiclePayloadFromSpec,
  WtsOutcome,
} from './workshop-tire-shop.util';

// --- Shared reference data ---

export interface WtsLookupState {
  tread: WtsTreadConfig;
  vat: Record<string, Record<WtsVatRegime, number>>;
  booking: WtsBookingConfig;
  bays: WtsBay[];
  tariffs: WtsStorageTariff[];
  loaded: boolean;
}

/**
 * Reference data of the selects: the tread thresholds and the booking grid of the dictionary (the constants of `util` are only the fallback while
 * the dictionary is not loaded), the bays and the storage tariffs. Loaded once, refreshed after a change.
 */
export const WtsLookupStore = signalStore(
  { providedIn: 'root' },
  withState<WtsLookupState>({
    tread: DEFAULT_TREAD,
    vat: DEFAULT_VAT,
    booking: DEFAULT_BOOKING_CONFIG,
    bays: [],
    tariffs: [],
    loaded: false,
  }),
  withComputed((store) => ({
    activeBays: computed(() => store.bays().filter((bay) => bay.is_active)),
  })),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [dictionary, bays, tariffs] = await Promise.all([
          firstValueFrom(api.getDictionary()),
          firstValueFrom(api.listBays()),
          firstValueFrom(api.listStorageTariffs()),
        ]);
        const catalogs = dictionary.data.catalogs;
        patchState(store, {
          tread: catalogs.tread ?? DEFAULT_TREAD,
          vat: catalogs.vat ?? DEFAULT_VAT,
          booking: catalogs.booking ?? DEFAULT_BOOKING_CONFIG,
          bays: bays.data,
          tariffs: tariffs.data,
          loaded: true,
        });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- Dashboard ---

export interface WtsDashboardState {
  dashboard: WtsDashboard | null;
  loading: boolean;
}

export const WtsDashboardStore = signalStore(
  withState<WtsDashboardState>({ dashboard: null, loading: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        patchState(store, {
          dashboard: (await firstValueFrom(api.getDashboard())).data,
          loading: false,
        });
      } catch {
        patchState(store, { dashboard: null, loading: false });
      }
    },
    provision: async (): Promise<WtsOutcome> => {
      const outcome = await attempt(() => firstValueFrom(api.provision()));
      if (outcome.ok) {
        patchState(store, { dashboard: (await firstValueFrom(api.getDashboard())).data });
      }
      return outcome;
    },
  })),
);

// --- Vehicles ---

export interface WtsVehiclesState {
  vehicles: WtsVehicle[];
  meta: WtsPageMeta | null;
  filters: WtsVehicleFilters;
  lookupResult: WtsLookupResult | null;
  looking: boolean;
  loading: boolean;
}

/** The vehicle registry with the quick lookup (plate, VIN, Typenschein) and the creation from a lookup result. */
export const WtsVehiclesStore = signalStore(
  withState<WtsVehiclesState>({
    vehicles: [],
    meta: null,
    filters: { per_page: 25 },
    lookupResult: null,
    looking: false,
    loading: false,
  }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (filters: WtsVehicleFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, filters });
      try {
        const response = await firstValueFrom(api.listVehicles(filters));
        patchState(store, { vehicles: response.data, meta: response.meta ?? null, loading: false });
      } catch {
        patchState(store, { vehicles: [], meta: null, loading: false });
      }
    };

    return {
      load,
      lookup: async (query: string, refresh = false): Promise<WtsOutcome> => {
        patchState(store, { looking: true, lookupResult: null });
        const outcome = await attempt(async () => {
          patchState(store, {
            lookupResult: (await firstValueFrom(api.lookupVehicle({ query, refresh }))).data,
          });
        });
        patchState(store, { looking: false });
        return outcome;
      },
      clearLookup: (): void => patchState(store, { lookupResult: null }),
      create: async (
        payload: WtsVehiclePayload,
      ): Promise<WtsOutcome & { vehicle: WtsVehicle | null }> => {
        let vehicle: WtsVehicle | null = null;
        const outcome = await attempt(async () => {
          vehicle = (await firstValueFrom(api.createVehicle(payload))).data;
        });
        if (outcome.ok) {
          await load();
        }
        return { ...outcome, vehicle };
      },
      createFromLookup: async (
        fallbackPlate: string,
      ): Promise<WtsOutcome & { vehicle: WtsVehicle | null }> => {
        const spec = store.lookupResult()?.vehicle;
        if (!spec) {
          return { ok: false, message: null, code: null, context: {}, vehicle: null };
        }
        let vehicle: WtsVehicle | null = null;
        const outcome = await attempt(async () => {
          vehicle = (
            await firstValueFrom(api.createVehicle(vehiclePayloadFromSpec(spec, fallbackPlate)))
          ).data;
        });
        if (outcome.ok) {
          patchState(store, { lookupResult: null });
          await load();
        }
        return { ...outcome, vehicle };
      },
    };
  }),
);

export interface WtsVehicleDetailState {
  overview: WtsVehicleOverview | null;
  loading: boolean;
  notFound: boolean;
}

/** Vehicle 360: specs, inspection countdown, stored tires, open orders and the digital service book. */
export const WtsVehicleDetailStore = signalStore(
  withState<WtsVehicleDetailState>({ overview: null, loading: false, notFound: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (id: string): Promise<void> => {
      patchState(store, { loading: true, notFound: false });
      try {
        patchState(store, {
          overview: (await firstValueFrom(api.getVehicleOverview(id))).data,
          loading: false,
        });
      } catch {
        patchState(store, { overview: null, loading: false, notFound: true });
      }
    };

    return {
      load,
      addEntry: async (id: string, payload: WtsServiceEntryPayload): Promise<WtsOutcome> => {
        const outcome = await attempt(() => firstValueFrom(api.addServiceEntry(id, payload)));
        if (outcome.ok) {
          await load(id);
        }
        return outcome;
      },
    };
  }),
);

// --- Tire hotel ---

export interface WtsTireHotelState {
  deposits: WtsDeposit[];
  meta: WtsPageMeta | null;
  filters: WtsDepositFilters;
  loading: boolean;
  saving: boolean;
  /** The last check-in: the warnings, the four labels and the receipt of the set. */
  checkIn: WtsCheckInResult | null;
  labels: WtsLabel[];
  receiptHtml: string | null;
}

export const WtsTireHotelStore = signalStore(
  withState<WtsTireHotelState>({
    deposits: [],
    meta: null,
    filters: { per_page: 25 },
    loading: false,
    saving: false,
    checkIn: null,
    labels: [],
    receiptHtml: null,
  }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (filters: WtsDepositFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, filters });
      try {
        const response = await firstValueFrom(api.listDeposits(filters));
        patchState(store, { deposits: response.data, meta: response.meta ?? null, loading: false });
      } catch {
        patchState(store, { deposits: [], meta: null, loading: false });
      }
    };

    /** A status action of a set (picking, prepare, check-out, return, dispose), then the list is read again. */
    const move = async (work: () => Promise<unknown>): Promise<WtsOutcome> => {
      const outcome = await attempt(work);
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      checkInSet: async (payload: WtsCheckInPayload): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.checkIn(payload))).data;
          patchState(store, {
            checkIn: result,
            labels: result.labels,
            receiptHtml: result.receipt_html,
          });
        });
        patchState(store, { saving: false });
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
      openDocuments: async (deposit: WtsDeposit): Promise<WtsOutcome> =>
        attempt(async () => {
          const [labels, receipt] = await Promise.all([
            firstValueFrom(api.getLabels(deposit.id)),
            firstValueFrom(api.getReceipt(deposit.id)),
          ]);
          patchState(store, { labels: labels.data.labels, receiptHtml: receipt.data.receipt_html });
        }),
      closeDocuments: (): void =>
        patchState(store, { checkIn: null, labels: [], receiptHtml: null }),
      requestPicking: (id: string, body: { work_order_id?: string; due_at?: string } = {}) =>
        move(() => firstValueFrom(api.requestPicking(id, body))),
      prepare: (id: string) => move(() => firstValueFrom(api.prepareDeposit(id))),
      checkOut: (id: string, notes?: string) => move(() => firstValueFrom(api.checkOut(id, notes))),
      returnToRack: (id: string) => move(() => firstValueFrom(api.returnToRack(id))),
      dispose: (id: string) => move(() => firstValueFrom(api.disposeDeposit(id))),
    };
  }),
);

export interface WtsWarehouseMapState {
  map: WtsWarehouseMap | null;
  filters: WtsWarehouseMapFilters;
  loading: boolean;
}

/** The warehouse map with its occupancy and the filters that highlight the matching bins. */
export const WtsWarehouseMapStore = signalStore(
  withState<WtsWarehouseMapState>({ map: null, filters: {}, loading: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => ({
    load: async (filters: WtsWarehouseMapFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, filters });
      try {
        patchState(store, {
          map: (await firstValueFrom(api.getWarehouseMap(filters))).data,
          loading: false,
        });
      } catch {
        patchState(store, { map: null, loading: false });
      }
    },
  })),
);

export interface WtsPickingState {
  rows: WtsPickingRow[];
  loading: boolean;
}

/** The warehouse picking queue, in the order of the appointments. */
export const WtsPickingStore = signalStore(
  withState<WtsPickingState>({ rows: [], loading: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        patchState(store, {
          rows: (await firstValueFrom(api.getPickingQueue())).data,
          loading: false,
        });
      } catch {
        patchState(store, { rows: [], loading: false });
      }
    };

    const act = async (work: () => Promise<unknown>): Promise<WtsOutcome> => {
      const outcome = await attempt(work);
      if (outcome.ok) {
        await load();
      }
      return outcome;
    };

    return {
      load,
      prepare: (id: string) => act(() => firstValueFrom(api.prepareDeposit(id))),
      returnToRack: (id: string) => act(() => firstValueFrom(api.returnToRack(id))),
      checkOut: (id: string) => act(() => firstValueFrom(api.checkOut(id))),
    };
  }),
);

// --- Planner ---

export interface WtsPlannerState {
  planner: WtsPlanner | null;
  loading: boolean;
}

/** The multi-bay planner: the bays with their bookings in a window, and the creation and the move of bookings. */
export const WtsPlannerStore = signalStore(
  withState<WtsPlannerState>({ planner: null, loading: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    let last: WtsPlannerQuery | null = null;

    const load = async (query: WtsPlannerQuery | null = last): Promise<void> => {
      if (query === null) {
        return;
      }
      last = query;
      patchState(store, { loading: true });
      try {
        patchState(store, {
          planner: (await firstValueFrom(api.getPlanner(query))).data,
          loading: false,
        });
      } catch {
        patchState(store, { planner: null, loading: false });
      }
    };

    return {
      load,
      create: async (
        payload: WtsWorkOrderPayload,
      ): Promise<WtsOutcome & { warnings: WtsOrderWarning[] }> => {
        let warnings: WtsOrderWarning[] = [];
        const outcome = await attempt(async () => {
          warnings = (await firstValueFrom(api.createWorkOrder(payload))).data.warnings ?? [];
        });
        if (outcome.ok) {
          await load();
        }
        return { ...outcome, warnings };
      },
      reschedule: async (
        id: string,
        payload: WtsWorkOrderPayload,
      ): Promise<WtsOutcome & { warnings: WtsOrderWarning[] }> => {
        let warnings: WtsOrderWarning[] = [];
        const outcome = await attempt(async () => {
          warnings = (await firstValueFrom(api.updateWorkOrder(id, payload))).data.warnings ?? [];
        });
        // The planner is read again also after a refusal: a booking dragged onto a taken bay jumps back.
        await load();
        return { ...outcome, warnings };
      },
    };
  }),
);

// --- Work orders ---

export interface WtsWorkOrdersState {
  orders: WtsWorkOrder[];
  meta: WtsPageMeta | null;
  filters: WtsWorkOrderFilters;
  loading: boolean;
}

export const WtsWorkOrdersStore = signalStore(
  withState<WtsWorkOrdersState>({
    orders: [],
    meta: null,
    filters: { per_page: 25 },
    loading: false,
  }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => ({
    load: async (filters: WtsWorkOrderFilters = store.filters()): Promise<void> => {
      patchState(store, { loading: true, filters });
      try {
        const response = await firstValueFrom(api.listWorkOrders(filters));
        patchState(store, { orders: response.data, meta: response.meta ?? null, loading: false });
      } catch {
        patchState(store, { orders: [], meta: null, loading: false });
      }
    },
  })),
);

export interface WtsWorkOrderState {
  order: WtsWorkOrder | null;
  warnings: WtsOrderWarning[];
  /** Stored tire set of the vehicle and its readiness for the bay, as the last save reported it. */
  readiness: WtsTireReadiness | null;
  /** Active tire sets of the vehicle of the order (the choices of the linked set). */
  deposits: WtsDeposit[];
  invoice: WtsInvoiceResult | null;
  loading: boolean;
  saving: boolean;
  notFound: boolean;
}

/** One work order: read, save (create or update), the status machine and the invoice preview and conversion. */
export const WtsWorkOrderStore = signalStore(
  withState<WtsWorkOrderState>({
    order: null,
    warnings: [],
    readiness: null,
    deposits: [],
    invoice: null,
    loading: false,
    saving: false,
    notFound: false,
  }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const run = async (
      work: () => Promise<{
        order: WtsWorkOrder;
        warnings: WtsOrderWarning[];
        tire_readiness?: WtsTireReadiness;
      }>,
    ): Promise<WtsOutcome> => {
      patchState(store, { saving: true });
      const outcome = await attempt(async () => {
        const result = await work();
        patchState(store, {
          order: result.order,
          warnings: result.warnings ?? [],
          readiness: result.tire_readiness ?? store.readiness(),
        });
      });
      patchState(store, { saving: false });
      return outcome;
    };

    return {
      load: async (id: string): Promise<void> => {
        patchState(store, { loading: true, notFound: false, invoice: null, warnings: [] });
        try {
          patchState(store, {
            order: (await firstValueFrom(api.getWorkOrder(id))).data,
            loading: false,
          });
        } catch {
          patchState(store, { order: null, loading: false, notFound: true });
        }
      },
      reset: (): void =>
        patchState(store, {
          order: null,
          warnings: [],
          readiness: null,
          deposits: [],
          invoice: null,
          notFound: false,
          loading: false,
        }),
      loadDeposits: async (vehicleId: string | null): Promise<void> => {
        if (!vehicleId) {
          patchState(store, { deposits: [] });
          return;
        }
        try {
          patchState(store, {
            deposits: (
              await firstValueFrom(api.listDeposits({ vehicle_id: vehicleId, active: true }))
            ).data,
          });
        } catch {
          patchState(store, { deposits: [] });
        }
      },
      create: (payload: WtsWorkOrderPayload) =>
        run(async () => (await firstValueFrom(api.createWorkOrder(payload))).data),
      save: (id: string, payload: WtsWorkOrderPayload) =>
        run(async () => (await firstValueFrom(api.updateWorkOrder(id, payload))).data),
      transition: (id: string, status: WtsWorkOrderStatus) =>
        run(async () => (await firstValueFrom(api.transitionWorkOrder(id, status))).data),
      previewInvoice: async (id: string, invoiceDate?: string): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          patchState(store, {
            invoice: (await firstValueFrom(api.previewInvoice(id, invoiceDate))).data,
          });
        });
        patchState(store, { saving: false });
        return outcome;
      },
      createInvoice: async (id: string, invoiceDate?: string): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          const result = (await firstValueFrom(api.createInvoice(id, invoiceDate))).data;
          patchState(store, { invoice: result, order: result.order });
        });
        patchState(store, { saving: false });
        return outcome;
      },
    };
  }),
);

// --- Campaigns ---

export interface WtsCampaignState {
  settings: WtsCampaignSettings | null;
  runs: WtsCampaignRun[];
  dispatches: WtsCampaignDispatch[];
  openRun: string | null;
  lastResult: WtsCampaignRunResult | null;
  loading: boolean;
  saving: boolean;
}

export const WtsCampaignStore = signalStore(
  withState<WtsCampaignState>({
    settings: null,
    runs: [],
    dispatches: [],
    openRun: null,
    lastResult: null,
    loading: false,
    saving: false,
  }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const [settings, runs] = await Promise.all([
          firstValueFrom(api.getCampaignSettings()),
          firstValueFrom(api.listCampaignRuns()),
        ]);
        patchState(store, { settings: settings.data, runs: runs.data, loading: false });
      } catch {
        patchState(store, { loading: false });
      }
    };

    return {
      load,
      saveSettings: async (payload: Partial<WtsCampaignSettings>): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          patchState(store, {
            settings: (await firstValueFrom(api.saveCampaignSettings(payload))).data,
          });
        });
        patchState(store, { saving: false });
        return outcome;
      },
      run: async (dryRun: boolean): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(async () => {
          patchState(store, {
            lastResult: (await firstValueFrom(api.runCampaign({ dry_run: dryRun }))).data,
          });
        });
        patchState(store, { saving: false });
        if (outcome.ok && !dryRun) {
          await load();
        }
        return outcome;
      },
      openDispatches: async (runId: string): Promise<void> => {
        patchState(store, { openRun: runId, dispatches: [] });
        try {
          patchState(store, {
            dispatches: (await firstValueFrom(api.listCampaignDispatches(runId))).data,
          });
        } catch {
          patchState(store, { dispatches: [] });
        }
      },
    };
  }),
);

// --- Booking widget ---

export interface WtsBookingState {
  slots: WtsSlots | null;
  loading: boolean;
  booking: boolean;
  result: WtsBookingResult | null;
}

/** The booking widget: free slots of a day with the readiness of the stored tires, and the booking itself. */
export const WtsBookingStore = signalStore(
  withState<WtsBookingState>({ slots: null, loading: false, booking: false, result: null }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => ({
    loadSlots: async (query: WtsSlotsQuery): Promise<WtsOutcome> => {
      patchState(store, { loading: true });
      const outcome = await attempt(async () => {
        patchState(store, { slots: (await firstValueFrom(api.getSlots(query))).data });
      });
      patchState(store, { loading: false });
      if (!outcome.ok) {
        patchState(store, { slots: null });
      }
      return outcome;
    },
    book: async (payload: WtsBookingPayload): Promise<WtsOutcome> => {
      patchState(store, { booking: true });
      const outcome = await attempt(async () => {
        patchState(store, { result: (await firstValueFrom(api.book(payload))).data });
      });
      patchState(store, { booking: false });
      return outcome;
    },
    reset: (): void => patchState(store, { slots: null, result: null }),
  })),
);

// --- Tariffs and bays ---

export interface WtsTariffState {
  storage: WtsStorageTariff[];
  pfu: WtsPfuBracket[];
  disposal: WtsChDisposalTariff[];
  loading: boolean;
}

export const WtsTariffStore = signalStore(
  withState<WtsTariffState>({ storage: [], pfu: [], disposal: [], loading: false }),
  withMethods((store, api = inject(WorkshopTireShopApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true });
      try {
        const [storage, pfu, disposal] = await Promise.all([
          firstValueFrom(api.listStorageTariffs()),
          firstValueFrom(api.listPfuTariffs()),
          firstValueFrom(api.listChDisposalTariffs()),
        ]);
        patchState(store, {
          storage: storage.data,
          pfu: pfu.data,
          disposal: disposal.data,
          loading: false,
        });
      } catch {
        patchState(store, { loading: false });
      }
    };

    return {
      load,
      saveStorage: async (
        id: string | null,
        payload: WtsStorageTariffPayload,
      ): Promise<WtsOutcome> => {
        const outcome = await attempt(() =>
          firstValueFrom(
            id ? api.updateStorageTariff(id, payload) : api.createStorageTariff(payload),
          ),
        );
        if (outcome.ok) {
          await load();
        }
        return outcome;
      },
    };
  }),
);

export interface WtsBayState {
  saving: boolean;
}

/** Bay catalogue writes of the planner (new bay, rename, colour, capacity). */
export const WtsBayStore = signalStore(
  withState<WtsBayState>({ saving: false }),
  withMethods(
    (store, api = inject(WorkshopTireShopApiService), lookup = inject(WtsLookupStore)) => ({
      save: async (id: string | null, payload: WtsBayPayload): Promise<WtsOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(() =>
          firstValueFrom(id ? api.updateBay(id, payload) : api.createBay(payload)),
        );
        patchState(store, { saving: false });
        if (outcome.ok) {
          await lookup.load(true);
        }
        return outcome;
      },
    }),
  ),
);

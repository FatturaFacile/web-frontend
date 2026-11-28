import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  OliveMillApiService,
  OmAdjustPayload,
  OmByproduct,
  OmByproductFilters,
  OmByproductPayload,
  OmComplianceAlerts,
  OmCompleteCyclePayload,
  OmCycle,
  OmCycleFilters,
  OmDelivery,
  OmDeliveryFilters,
  OmDeliveryPayload,
  OmExportFormat,
  OmMovementFilters,
  OmPackagePayload,
  OmPageMeta,
  OmSchedule,
  OmSettlement,
  OmSettlementPayload,
  OmSettlementPreview,
  OmSianMovement,
  OmStartCyclePayload,
  OmStats,
  OmTank,
  OmTankPayload,
  OmTransferPayload,
  OmTransferResult,
  OmTransmitPayload,
  OmTransmitResult,
  OmWeighingPayload,
} from '@core';
import { downloadBlob } from '@shared';
import { DEFAULT_COLD_EXTRACTION_MAX_C, failureOf, OM_OK, OmOutcome } from './olive-mill.util';

/** Runs a write: the outcome carries the translated refusal instead of throwing into the template. */
async function attempt(work: () => Promise<unknown>): Promise<OmOutcome> {
  try {
    await work();
    return OM_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export interface OmConstants {
  density: number;
  coldMaxC: number;
  smsLeadMinutes: number;
  serviceVatRate: number;
  oilPurchaseVatRate: number;
  spreadingMaxPerHa: number;
}

export interface OmLookupState {
  tanks: OmTank[];
  constants: OmConstants;
  loaded: boolean;
}

const DEFAULT_CONSTANTS: OmConstants = {
  density: 0.916,
  coldMaxC: DEFAULT_COLD_EXTRACTION_MAX_C,
  smsLeadMinutes: 45,
  serviceVatRate: 22,
  oilPurchaseVatRate: 4,
  spreadingMaxPerHa: 50,
};

/** Tanks and technical constants of the selects and live calculations, loaded once and refreshed after a change. */
export const OliveLookupStore = signalStore(
  { providedIn: 'root' },
  withState<OmLookupState>({ tanks: [], constants: DEFAULT_CONSTANTS, loaded: false }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [tanks, reference] = await Promise.all([
          firstValueFrom(api.listTanks()),
          firstValueFrom(api.getReference()),
        ]);
        const c = reference.data.constants;
        patchState(store, {
          tanks: tanks.data,
          constants: {
            density: c.density_kg_per_l,
            coldMaxC: c.cold_extraction_max_c,
            smsLeadMinutes: c.sms_lead_minutes,
            serviceVatRate: c.default_service_vat_rate,
            oilPurchaseVatRate: c.default_oil_purchase_vat_rate,
            spreadingMaxPerHa: c.vegetation_water_max_m3_per_ha,
          },
          loaded: true,
        });
      } catch {
        patchState(store, { tanks: [], loaded: false });
      }
    },
  })),
);

export interface OmDashboardState {
  stats: OmStats | null;
  campaignYear: number | null;
  loading: boolean;
  error: string | null;
}

export const OliveDashboardStore = signalStore(
  withState<OmDashboardState>({ stats: null, campaignYear: null, loading: false, error: null }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (campaignYear: number | null = store.campaignYear()): Promise<void> => {
      patchState(store, { loading: true, error: null, campaignYear });
      try {
        patchState(store, {
          stats: (await firstValueFrom(api.getStats(campaignYear))).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
  })),
);

export interface OmDeliveriesState {
  items: OmDelivery[];
  meta: OmPageMeta | null;
  loading: boolean;
  error: string | null;
}

export const OliveDeliveriesStore = signalStore(
  withState<OmDeliveriesState>({ items: [], meta: null, loading: false, error: null }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (filters: OmDeliveryFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listDeliveries({ per_page: 20, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    save: (payload: OmDeliveryPayload, id: string | null): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.saveDelivery(payload, id))),
    weigh: (id: string, payload: OmWeighingPayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.weighDelivery(id, payload))),
    cancel: (id: string): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.cancelDelivery(id))),
    sendSms: (id: string): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.sendSmsReminder(id))),
  })),
);

export interface OmScheduleState {
  schedule: OmSchedule | null;
  cycles: OmCycle[];
  lastCompleted: OmCycle | null;
  loading: boolean;
  error: string | null;
}

export const OliveScheduleStore = signalStore(
  withState<OmScheduleState>({
    schedule: null,
    cycles: [],
    lastCompleted: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (from: string, to: string, line: string | null): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [schedule, cycles] = await Promise.all([
          firstValueFrom(api.getSchedule(from, to, line)),
          firstValueFrom(api.listCycles({ status: 'IN_PROGRESS', per_page: 50 })),
        ]);
        patchState(store, { schedule: schedule.data, cycles: cycles.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    start: (payload: OmStartCyclePayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.startCycle(payload))),
    complete: async (id: string, payload: OmCompleteCyclePayload): Promise<OmOutcome> => {
      try {
        patchState(store, {
          lastCompleted: (await firstValueFrom(api.completeCycle(id, payload))).data,
        });
        return OM_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
  })),
);

export interface OmSettlementState {
  completed: OmCycle[];
  settlements: OmSettlement[];
  preview: OmSettlementPreview | null;
  previewError: OmOutcome | null;
  loading: boolean;
  error: string | null;
}

export const OliveSettlementStore = signalStore(
  withState<OmSettlementState>({
    completed: [],
    settlements: [],
    preview: null,
    previewError: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (filters: OmCycleFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [completed, settlements] = await Promise.all([
          firstValueFrom(api.listCycles({ status: 'COMPLETED', per_page: 50, ...filters })),
          firstValueFrom(api.listSettlements({ per_page: 20 })),
        ]);
        patchState(store, {
          completed: completed.data.filter((cycle) => cycle.processing_mode !== 'CONTO_PROPRIO'),
          settlements: settlements.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    simulate: async (cycleId: string, payload: OmSettlementPayload): Promise<void> => {
      try {
        patchState(store, {
          preview: (await firstValueFrom(api.previewSettlement(cycleId, payload))).data,
          previewError: null,
        });
      } catch (error) {
        patchState(store, { preview: null, previewError: failureOf(error) });
      }
    },
    clearPreview: (): void => patchState(store, { preview: null, previewError: null }),
    settle: (cycleId: string, payload: OmSettlementPayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.settle(cycleId, payload))),
  })),
);

export interface OmTankState {
  tanks: OmTank[];
  loading: boolean;
  error: string | null;
  lastTransfer: OmTransferResult | null;
}

export const OliveTankStore = signalStore(
  withState<OmTankState>({ tanks: [], loading: false, error: null, lastTransfer: null }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { tanks: (await firstValueFrom(api.listTanks())).data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    save: (payload: OmTankPayload, id: string | null): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.saveTank(payload, id))),
    remove: (id: string): Promise<OmOutcome> => attempt(() => firstValueFrom(api.deleteTank(id))),
    transfer: async (payload: OmTransferPayload): Promise<OmOutcome> => {
      try {
        patchState(store, { lastTransfer: (await firstValueFrom(api.transfer(payload))).data });
        return OM_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    packageOil: (payload: OmPackagePayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.packageOil(payload))),
    adjust: (payload: OmAdjustPayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.adjustTank(payload))),
  })),
);

export interface OmSianState {
  movements: OmSianMovement[];
  meta: OmPageMeta | null;
  alerts: OmComplianceAlerts | null;
  byproducts: OmByproduct[];
  byproductMeta: OmPageMeta | null;
  lastTransmission: OmTransmitResult | null;
  loading: boolean;
  error: string | null;
}

export const OliveSianStore = signalStore(
  withState<OmSianState>({
    movements: [],
    meta: null,
    alerts: null,
    byproducts: [],
    byproductMeta: null,
    lastTransmission: null,
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(OliveMillApiService)) => ({
    load: async (filters: OmMovementFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [movements, alerts] = await Promise.all([
          firstValueFrom(api.listMovements({ per_page: 25, ...filters })),
          firstValueFrom(api.getAlerts()),
        ]);
        patchState(store, {
          movements: movements.data,
          meta: movements.meta ?? null,
          alerts: alerts.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    loadByproducts: async (filters: OmByproductFilters = {}): Promise<void> => {
      try {
        const page = await firstValueFrom(api.listByproducts({ per_page: 25, ...filters }));
        patchState(store, { byproducts: page.data, byproductMeta: page.meta ?? null });
      } catch (error) {
        patchState(store, { byproducts: [], error: failureOf(error).errorKey });
      }
    },
    transmit: async (payload: OmTransmitPayload): Promise<OmOutcome> => {
      try {
        patchState(store, { lastTransmission: (await firstValueFrom(api.transmit(payload))).data });
        return OM_OK;
      } catch (error) {
        return failureOf(error);
      }
    },
    download: (format: OmExportFormat, payload: OmTransmitPayload): Promise<OmOutcome> =>
      attempt(async () => {
        const blob = await firstValueFrom(api.exportMovements(format, payload));
        downloadBlob(blob, `sian-register.${format}`);
      }),
    recordByproduct: (payload: OmByproductPayload): Promise<OmOutcome> =>
      attempt(() => firstValueFrom(api.recordByproduct(payload))),
  })),
);

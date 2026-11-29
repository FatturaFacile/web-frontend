import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  SoAdmDeclaration,
  SoCampaign,
  SoCampaignPayload,
  SoCompletionPayload,
  SoCompliance,
  SoDefectDetail,
  SoExecutionPayload,
  SoImportPayload,
  SoImportResult,
  SoInspection,
  SoInvoicePayload,
  SoInvoiceResult,
  SoLookups,
  SoModuleSerial,
  SoPlant,
  SoPortfolio,
  SoPortfolioFilters,
  SoSeries,
  SoSoiling,
  SoThermoMap,
  SoTwin,
  SolarOmApiService,
} from '@core';
import { attempt, daysAgo, failureOf, SoResult, todayParam } from './solar-om.util';

export interface SolarOmState {
  lookups: SoLookups | null;
  portfolio: SoPortfolio | null;
  plants: SoPlant[];
  plantId: string | null;
  twin: SoTwin | null;
  modules: SoModuleSerial[];
  modulesStringId: string | null;
  series: SoSeries | null;
  from: string;
  to: string;
  inspections: SoInspection[];
  inspectionId: string | null;
  map: SoThermoMap | null;
  defect: SoDefectDetail | null;
  soiling: SoSoiling | null;
  campaigns: SoCampaign[];
  compliance: SoCompliance[];
  adm: SoAdmDeclaration | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: SolarOmState = {
  lookups: null,
  portfolio: null,
  plants: [],
  plantId: null,
  twin: null,
  modules: [],
  modulesStringId: null,
  series: null,
  from: daysAgo(59),
  to: todayParam(),
  inspections: [],
  inspectionId: null,
  map: null,
  defect: null,
  soiling: null,
  campaigns: [],
  compliance: [],
  adm: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the solar O&M screens: portfolio, digital twin, telemetry, thermography, washing and the regulatory calendar. */
export const SolarOmStore = signalStore(
  withState(initialState),
  withComputed(({ plants, plantId }) => ({
    plant: computed(() => plants().find((candidate) => candidate.id === plantId()) ?? null),
  })),
  withMethods((store, api = inject(SolarOmApiService)) => {
    /** Runs a read, keeping the loading flag and the error key of the screen. */
    const read = async (task: () => Promise<void>): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        await task();
      } catch (error) {
        patchState(store, { error: failureOf(error).errorKey });
      } finally {
        patchState(store, { loading: false });
      }
    };

    /** Runs a write, keeping the saving flag. */
    const write = async <T>(call: () => Promise<T>): Promise<SoResult<T>> => {
      patchState(store, { saving: true });
      const result = await attempt(call);
      patchState(store, { saving: false });

      return result;
    };

    const loadLookups = async (): Promise<void> => {
      if (store.lookups() !== null) {
        return;
      }
      await read(async () => {
        patchState(store, { lookups: (await firstValueFrom(api.getLookups())).data });
      });
    };

    const loadPortfolio = (filters: SoPortfolioFilters = {}): Promise<void> =>
      read(async () => {
        patchState(store, { portfolio: (await firstValueFrom(api.getPortfolio(filters))).data });
      });

    const loadPlants = async (): Promise<void> => {
      await read(async () => {
        const plants = (await firstValueFrom(api.listPlants())).data;
        patchState(store, { plants, plantId: store.plantId() ?? plants[0]?.id ?? null });
      });
    };

    const loadTwin = (): Promise<void> =>
      read(async () => {
        const id = store.plantId();
        patchState(store, { twin: id ? (await firstValueFrom(api.getTwin(id))).data : null });
      });

    const loadSeries = (): Promise<void> =>
      read(async () => {
        const id = store.plantId();
        patchState(store, {
          series: id
            ? (await firstValueFrom(api.getSeries(id, store.from(), store.to()))).data
            : null,
        });
      });

    const loadMap = (inverterId: string | null = null): Promise<void> =>
      read(async () => {
        const id = store.plantId();
        if (!id) {
          patchState(store, { map: null });

          return;
        }
        const map = (
          await firstValueFrom(
            api.getThermoMap(id, { inspection_id: store.inspectionId(), inverter_id: inverterId }),
          )
        ).data;
        patchState(store, {
          map,
          inspectionId: store.inspectionId() ?? map.inspection?.id ?? null,
        });
      });

    const loadInspections = (): Promise<void> =>
      read(async () => {
        const id = store.plantId();
        const inspections = id ? (await firstValueFrom(api.listInspections(id))).data : [];
        patchState(store, { inspections, inspectionId: inspections[0]?.id ?? null });
      });

    const loadSoiling = (): Promise<void> =>
      read(async () => {
        const id = store.plantId();
        patchState(store, { soiling: id ? (await firstValueFrom(api.getSoiling(id))).data : null });
      });

    const loadCampaigns = (): Promise<void> =>
      read(async () => {
        const campaigns = (await firstValueFrom(api.listCampaigns({ plant_id: store.plantId() })))
          .data;
        patchState(store, { campaigns });
      });

    const loadCompliance = (
      status: string | null = null,
      includeCompleted = false,
    ): Promise<void> =>
      read(async () => {
        const compliance = (
          await firstValueFrom(
            api.listCompliance({
              plant_id: store.plantId(),
              status,
              include_completed: includeCompleted,
            }),
          )
        ).data;
        patchState(store, { compliance });
      });

    return {
      loadLookups,
      loadPortfolio,
      loadPlants,
      loadTwin,
      loadSeries,
      loadMap,
      loadInspections,
      loadSoiling,
      loadCampaigns,
      loadCompliance,

      selectPlant(plantId: string | null): void {
        patchState(store, {
          plantId,
          twin: null,
          series: null,
          modules: [],
          modulesStringId: null,
          map: null,
          inspections: [],
          inspectionId: null,
          defect: null,
          soiling: null,
          campaigns: [],
          compliance: [],
          adm: null,
        });
      },

      selectInspection(inspectionId: string | null): void {
        patchState(store, { inspectionId });
      },

      setRange(from: string, to: string): void {
        patchState(store, { from, to });
      },

      async openString(stringId: string): Promise<void> {
        await read(async () => {
          const modules = (await firstValueFrom(api.listModules(stringId))).data;
          patchState(store, { modules, modulesStringId: stringId });
        });
      },

      async openDefect(defectId: string): Promise<void> {
        await read(async () => {
          patchState(store, { defect: (await firstValueFrom(api.getDefect(defectId))).data });
        });
      },

      closeDefect(): void {
        patchState(store, { defect: null });
      },

      async recompute(): Promise<SoResult<unknown>> {
        const id = store.plantId();
        const result = await write(() =>
          firstValueFrom(api.compute(id ?? '', store.from(), store.to())),
        );
        if (result.ok) {
          await Promise.all([loadSeries(), loadTwin()]);
        }

        return result;
      },

      async importReport(payload: SoImportPayload): Promise<SoResult<SoImportResult>> {
        const result = await write(
          async () =>
            (await firstValueFrom(api.importInspection(store.plantId() ?? '', payload))).data,
        );
        if (result.ok) {
          await loadInspections();
          await loadMap();
        }

        return result;
      },

      async createWorkOrder(defectId: string): Promise<SoResult<unknown>> {
        const result = await write(() => firstValueFrom(api.createWorkOrder(defectId)));
        if (result.ok) {
          patchState(store, { defect: (await firstValueFrom(api.getDefect(defectId))).data });
        }

        return result;
      },

      async generateRma(defectId: string): Promise<SoResult<unknown>> {
        const result = await write(() => firstValueFrom(api.generateRmaDossier(defectId)));
        if (result.ok) {
          patchState(store, { defect: (await firstValueFrom(api.getDefect(defectId))).data });
        }

        return result;
      },

      async createCampaign(payload: SoCampaignPayload): Promise<SoResult<unknown>> {
        const result = await write(() =>
          firstValueFrom(api.createCampaign(store.plantId() ?? '', payload)),
        );
        if (result.ok) {
          await Promise.all([loadCampaigns(), loadSoiling()]);
        }

        return result;
      },

      async planCampaign(campaignId: string, scheduledDate: string): Promise<SoResult<unknown>> {
        const result = await write(() =>
          firstValueFrom(api.planCampaign(campaignId, scheduledDate)),
        );
        if (result.ok) {
          await loadCampaigns();
        }

        return result;
      },

      async executeCampaign(
        campaignId: string,
        payload: SoExecutionPayload,
      ): Promise<SoResult<unknown>> {
        const result = await write(() => firstValueFrom(api.executeCampaign(campaignId, payload)));
        if (result.ok) {
          await Promise.all([loadCampaigns(), loadSoiling()]);
        }

        return result;
      },

      async certifyCampaign(campaignId: string): Promise<SoResult<unknown>> {
        const result = await write(() => firstValueFrom(api.certifyCampaign(campaignId)));
        if (result.ok) {
          await loadCampaigns();
        }

        return result;
      },

      async generateCompliance(): Promise<SoResult<unknown>> {
        const result = await write(() =>
          firstValueFrom(api.generateCompliance(store.plantId() ?? '')),
        );
        if (result.ok) {
          await loadCompliance();
        }

        return result;
      },

      async completeCompliance(
        scheduleId: string,
        payload: SoCompletionPayload,
      ): Promise<SoResult<unknown>> {
        const result = await write(() =>
          firstValueFrom(api.completeCompliance(scheduleId, payload)),
        );
        if (result.ok) {
          await loadCompliance();
        }

        return result;
      },

      async submitCompliance(
        scheduleId: string,
        portalReference: string | null,
      ): Promise<SoResult<unknown>> {
        const result = await write(() =>
          firstValueFrom(api.submitCompliance(scheduleId, portalReference)),
        );
        if (result.ok) {
          await loadCompliance();
        }

        return result;
      },

      async loadAdm(plantId: string, year: number): Promise<void> {
        await read(async () => {
          patchState(store, {
            adm: (await firstValueFrom(api.getAdmDeclaration(plantId, year))).data,
          });
        });
      },

      exportAdm(plantId: string, year: number): Promise<SoResult<Blob>> {
        return write(() => firstValueFrom(api.exportAdmDeclaration(plantId, year)));
      },

      async invoice(
        plantId: string,
        payload: SoInvoicePayload,
      ): Promise<SoResult<SoInvoiceResult>> {
        const result = await write(
          async () => (await firstValueFrom(api.createInvoice(plantId, payload))).data,
        );
        if (result.ok) {
          await loadCampaigns();
          await loadCompliance();
        }

        return result;
      },
    };
  }),
);

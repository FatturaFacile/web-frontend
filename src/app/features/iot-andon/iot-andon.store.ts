import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  IotAnalyticsFilters,
  IotBoard,
  IotComplianceReport,
  IotConnectionTest,
  IotDictionary,
  IotDispatch,
  IotDispatchPayload,
  IotEnergy,
  IotExportFormat,
  IotGateway,
  IotGatewayFilters,
  IotGatewayLogs,
  IotGatewayPayload,
  IotLookups,
  IotMappingValidation,
  IotNodeMappings,
  IotPareto,
  IotProtocol,
  IotAndonApiService,
} from '@core';
import { failureOf, IOT_OK, IotOutcome, saveBlob } from './iot-andon.util';

export interface IotState {
  dictionary: IotDictionary | null;
  lookups: IotLookups | null;
  board: IotBoard | null;
  boardLoading: boolean;
  gateways: IotGateway[];
  gatewayTotal: number;
  gatewayPage: number;
  gatewayPageSize: number;
  gatewayFilters: IotGatewayFilters;
  logs: IotGatewayLogs | null;
  connectionTest: IotConnectionTest | null;
  pareto: IotPareto | null;
  energy: IotEnergy | null;
  report: IotComplianceReport | null;
  lastDispatch: IotDispatch | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: IotState = {
  dictionary: null,
  lookups: null,
  board: null,
  boardLoading: false,
  gateways: [],
  gatewayTotal: 0,
  gatewayPage: 1,
  gatewayPageSize: 20,
  gatewayFilters: {},
  logs: null,
  connectionTest: null,
  pareto: null,
  energy: null,
  report: null,
  lastDispatch: null,
  loading: false,
  saving: false,
  error: null,
};

/** State of the industrial IoT screens (Mod 163): Andon board, downtime, energy and compliance, gateways. */
export const IotStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(IotAndonApiService)) => {
    const guarded = async <T>(call: () => Promise<T>): Promise<T | null> => {
      patchState(store, { loading: true, error: null });
      try {
        const result = await call();
        patchState(store, { loading: false });
        return result;
      } catch (error) {
        patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        return null;
      }
    };

    const write = async (call: () => Promise<unknown>): Promise<IotOutcome> => {
      patchState(store, { saving: true, error: null });
      try {
        await call();
        patchState(store, { saving: false });
        return IOT_OK;
      } catch (error) {
        const outcome = await failureOf(error);
        patchState(store, { saving: false, error: outcome.errorKey });
        return outcome;
      }
    };

    const loadBoard = async (silent = false): Promise<void> => {
      patchState(store, { boardLoading: !silent });
      try {
        const response = await firstValueFrom(api.getBoard());
        patchState(store, { board: response.data, boardLoading: false });
      } catch (error) {
        patchState(store, {
          boardLoading: false,
          error: (await failureOf(error)).errorKey,
        });
      }
    };

    const loadGateways = async (): Promise<void> => {
      await guarded(async () => {
        const page = await firstValueFrom(
          api.listGateways({
            ...store.gatewayFilters(),
            page: store.gatewayPage(),
            per_page: store.gatewayPageSize(),
          }),
        );
        patchState(store, { gateways: page.data, gatewayTotal: page.meta.total });
      });
    };

    return {
      async loadReferences(): Promise<void> {
        if (store.dictionary() !== null && store.lookups() !== null) {
          return;
        }
        await guarded(async () => {
          const [dictionary, lookups] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(api.getLookups()),
          ]);
          patchState(store, { dictionary: dictionary.data, lookups: lookups.data });
        });
      },
      loadBoard,
      loadGateways,
      setGatewayFilters(filters: IotGatewayFilters): Promise<void> {
        patchState(store, { gatewayFilters: filters, gatewayPage: 1 });
        return loadGateways();
      },
      setGatewayPage(page: number, size: number): Promise<void> {
        patchState(store, { gatewayPage: page, gatewayPageSize: size });
        return loadGateways();
      },
      async saveGateway(id: string | null, payload: IotGatewayPayload): Promise<IotOutcome> {
        const outcome = await write(() => firstValueFrom(api.saveGateway(id, payload)));
        if (outcome.ok) {
          await loadGateways();
        }
        return outcome;
      },
      async deleteGateway(id: string): Promise<IotOutcome> {
        const outcome = await write(() => firstValueFrom(api.deleteGateway(id)));
        if (outcome.ok) {
          await loadGateways();
        }
        return outcome;
      },
      async testConnection(id: string): Promise<IotOutcome> {
        patchState(store, { connectionTest: null });
        return write(async () => {
          const response = await firstValueFrom(api.testConnection(id));
          patchState(store, { connectionTest: response.data });
        });
      },
      async validateMappings(
        protocol: IotProtocol,
        mappings: Partial<IotNodeMappings>,
      ): Promise<IotMappingValidation | null> {
        const response = await guarded(() =>
          firstValueFrom(api.validateMappings(protocol, mappings)),
        );
        return response?.data ?? null;
      },
      async loadLogs(gatewayId: string): Promise<void> {
        await guarded(async () => {
          const response = await firstValueFrom(api.getGatewayLogs(gatewayId));
          patchState(store, { logs: response.data });
        });
      },
      clearGatewayDetail(): void {
        patchState(store, { logs: null, connectionTest: null });
      },
      async dispatchRecipe(gatewayId: string, payload: IotDispatchPayload): Promise<IotOutcome> {
        patchState(store, { lastDispatch: null });
        const outcome = await write(async () => {
          const response = await firstValueFrom(api.dispatchRecipe(gatewayId, payload));
          patchState(store, { lastDispatch: response.data });
        });
        if (outcome.ok) {
          await loadBoard(true);
        }
        return outcome;
      },
      clearDispatch(): void {
        patchState(store, { lastDispatch: null });
      },
      async assignReason(stopId: string, reasonCode: string, notes: string | null = null): Promise<IotOutcome> {
        const outcome = await write(() => firstValueFrom(api.assignStopReason(stopId, reasonCode, notes)));
        if (outcome.ok) {
          await loadBoard(true);
        }
        return outcome;
      },
      async loadPareto(filters: IotAnalyticsFilters): Promise<void> {
        await guarded(async () => {
          const response = await firstValueFrom(api.getDowntimePareto(filters));
          patchState(store, { pareto: response.data });
        });
      },
      async loadEnergy(filters: IotAnalyticsFilters): Promise<void> {
        await guarded(async () => {
          const [energy, report] = await Promise.all([
            firstValueFrom(api.getEnergy(filters)),
            firstValueFrom(api.getComplianceReport(filters)),
          ]);
          patchState(store, { energy: energy.data, report: report.data });
        });
      },
      async exportReport(format: IotExportFormat, filters: IotAnalyticsFilters): Promise<IotOutcome> {
        return write(async () => {
          const blob = await firstValueFrom(api.downloadComplianceReport(format, filters));
          saveBlob(blob, `iot-compliance-report.${format}`);
        });
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

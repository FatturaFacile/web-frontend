import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  DairyBreeder,
  DairyBreederPayload,
  DairyBulkResult,
  DairyCheeseApiService,
  DairyDelivery,
  DairyDeliveryPayload,
  DairyDocumentType,
  DairyGenerateSettlementsPayload,
  DairyImportFormat,
  DairyImportResult,
  DairyPageMeta,
  DairyPricingGrid,
  DairyPricingGridPayload,
  DairyQualityTest,
  DairyQualityTestPayload,
  DairySettlement,
  DairyTank,
  DairyTankPayload,
} from '@core';
import { attempt } from './dairy-cheese.http';
import { currentPeriod, DairyOutcome, failureOf, previousPeriod } from './dairy-cheese.util';

export interface CollectionState {
  breeders: DairyBreeder[];
  tanks: DairyTank[];
  deliveries: DairyDelivery[];
  deliveryMeta: DairyPageMeta | null;
  deliveryPage: number;
  filterFrom: string | null;
  filterTo: string | null;
  filterBreeder: string | null;
  filterTank: string | null;
  tests: DairyQualityTest[];
  testBreeder: string | null;
  testPeriod: string | null;
  importResult: DairyImportResult | null;
  grids: DairyPricingGrid[];
  settlements: DairySettlement[];
  settlementPeriod: string;
  bulkResult: DairyBulkResult | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: CollectionState = {
  breeders: [],
  tanks: [],
  deliveries: [],
  deliveryMeta: null,
  deliveryPage: 1,
  filterFrom: null,
  filterTo: null,
  filterBreeder: null,
  filterTank: null,
  tests: [],
  testBreeder: null,
  testPeriod: null,
  importResult: null,
  grids: [],
  settlements: [],
  settlementPeriod: previousPeriod(currentPeriod()),
  bulkResult: null,
  loading: false,
  saving: false,
  error: null,
};

/** Milk collection and quality: registry, intake ledger, laboratory results and import, pricing grids and monthly settlements. */
export const CollectionStore = signalStore(
  withState(initialState),
  withComputed(({ deliveries, settlements, importResult }) => ({
    deliveryTotals: computed(() => {
      let liters = 0;
      let kg = 0;
      for (const delivery of deliveries()) {
        liters += Number(delivery.liters) || 0;
        kg += Number(delivery.kg) || 0;
      }
      return { liters, kg };
    }),
    settlementTotals: computed(() => {
      let kg = 0;
      let gross = 0;
      let net = 0;
      for (const settlement of settlements()) {
        kg += Number(settlement.total_kg) || 0;
        gross += Number(settlement.gross_amount) || 0;
        net += Number(settlement.net_amount) || 0;
      }
      return { kg, gross, net };
    }),
    hasImportErrors: computed(() => (importResult()?.summary.rejected ?? 0) > 0),
  })),
  withMethods((store, api = inject(DairyCheeseApiService)) => {
    let deliveriesTicket = 0;

    /** Runs a write with the saving flag; refreshes nothing on a failure. */
    const write = async <T>(
      call: () => ReturnType<typeof attempt<T>>,
      after?: (data: T) => Promise<void> | void,
    ): Promise<DairyOutcome> => {
      patchState(store, { saving: true, error: null });
      const result = await call();
      if (result.data !== null && after) {
        await after(result.data);
      }
      patchState(store, { saving: false, error: result.outcome.errorKey });
      return result.outcome;
    };

    const loadDeliveries = async (page = store.deliveryPage()): Promise<void> => {
      const ticket = ++deliveriesTicket;
      patchState(store, { loading: true, error: null, deliveryPage: page });
      try {
        const response = await firstValueFrom(
          api.listDeliveries({
            date_from: store.filterFrom(),
            date_to: store.filterTo(),
            breeder_id: store.filterBreeder(),
            tank_id: store.filterTank(),
            page,
            per_page: 50,
          }),
        );
        if (ticket === deliveriesTicket) {
          patchState(store, {
            deliveries: response.data,
            deliveryMeta: response.meta,
            loading: false,
          });
        }
      } catch (error) {
        if (ticket === deliveriesTicket) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    const loadTests = async (): Promise<void> => {
      const result = await attempt(
        api.listQualityTests({ breeder_id: store.testBreeder(), period: store.testPeriod() }),
      );
      patchState(store, { tests: result.data ?? store.tests(), error: result.outcome.errorKey });
    };

    const loadGrids = async (): Promise<void> => {
      const result = await attempt(api.listPricingGrids());
      patchState(store, { grids: result.data ?? store.grids(), error: result.outcome.errorKey });
    };

    const loadSettlements = async (): Promise<void> => {
      const result = await attempt(api.listSettlements({ period: store.settlementPeriod() }));
      patchState(store, {
        settlements: result.data ?? store.settlements(),
        error: result.outcome.errorKey,
      });
    };

    const loadRegistry = async (): Promise<void> => {
      const [breeders, tanks] = await Promise.all([
        attempt(api.listBreeders()),
        attempt(api.listTanks()),
      ]);
      patchState(store, {
        breeders: breeders.data ?? store.breeders(),
        tanks: tanks.data ?? store.tanks(),
        error: breeders.outcome.errorKey ?? tanks.outcome.errorKey,
      });
    };

    return {
      loadDeliveries,
      loadTests,
      loadGrids,
      loadSettlements,
      loadRegistry,
      clearError(): void {
        patchState(store, { error: null });
      },

      async setDeliveryFilters(
        change: Partial<
          Pick<CollectionState, 'filterFrom' | 'filterTo' | 'filterBreeder' | 'filterTank'>
        >,
      ): Promise<void> {
        patchState(store, change);
        await loadDeliveries(1);
      },

      async setTestFilters(
        change: Partial<Pick<CollectionState, 'testBreeder' | 'testPeriod'>>,
      ): Promise<void> {
        patchState(store, change);
        await loadTests();
      },

      async setSettlementPeriod(period: string): Promise<void> {
        patchState(store, { settlementPeriod: period });
        await loadSettlements();
      },

      // --- Registry ---

      saveBreeder(id: string | null, payload: DairyBreederPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(id ? api.updateBreeder(id, payload) : api.createBreeder(payload)),
          loadRegistry,
        );
      },

      removeBreeder(id: string): Promise<DairyOutcome> {
        return write(() => attempt(api.deleteBreeder(id)), loadRegistry);
      },

      saveTank(id: string | null, payload: DairyTankPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(id ? api.updateTank(id, payload) : api.createTank(payload)),
          loadRegistry,
        );
      },

      cleanTank(id: string): Promise<DairyOutcome> {
        return write(() => attempt(api.cleanTank(id)), loadRegistry);
      },

      // --- Intake ---

      createDelivery(payload: DairyDeliveryPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(api.createDelivery(payload)),
          () => loadDeliveries(),
        );
      },

      /** Registers the rows of the quick-entry grid; the rejected rows come back in `bulkResult`. */
      saveBulk(rows: DairyDeliveryPayload[]): Promise<DairyOutcome> {
        return write(
          () => attempt(api.createDeliveriesBulk(rows)),
          async (result) => {
            patchState(store, { bulkResult: result });
            await loadDeliveries(1);
          },
        );
      },

      removeDelivery(id: string): Promise<DairyOutcome> {
        return write(
          () => attempt(api.deleteDelivery(id)),
          () => loadDeliveries(),
        );
      },

      clearBulkResult(): void {
        patchState(store, { bulkResult: null });
      },

      // --- Laboratory ---

      createTest(payload: DairyQualityTestPayload): Promise<DairyOutcome> {
        return write(() => attempt(api.createQualityTest(payload)), loadTests);
      },

      /** Previews a laboratory file (nothing is stored) or commits it after the preview was checked. */
      importTests(file: File, format: DairyImportFormat, commit: boolean): Promise<DairyOutcome> {
        return write(
          () => attempt(api.importQualityTests(file, format, commit)),
          async (result) => {
            patchState(store, { importResult: result });
            if (commit && result.committed) {
              await loadTests();
            }
          },
        );
      },

      clearImport(): void {
        patchState(store, { importResult: null });
      },

      // --- Pricing and settlements ---

      saveGrid(id: string | null, payload: DairyPricingGridPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(id ? api.updatePricingGrid(id, payload) : api.createPricingGrid(payload)),
          loadGrids,
        );
      },

      removeGrid(id: string): Promise<DairyOutcome> {
        return write(() => attempt(api.deletePricingGrid(id)), loadGrids);
      },

      generateSettlements(payload: DairyGenerateSettlementsPayload): Promise<DairyOutcome> {
        return write(
          () => attempt(api.generateSettlements(payload)),
          (result) => {
            patchState(store, {
              settlementPeriod: payload.period,
              settlements: result.settlements,
            });
          },
        );
      },

      approveSettlement(id: string): Promise<DairyOutcome> {
        return write(() => attempt(api.approveSettlement(id)), loadSettlements);
      },

      createSettlementDocument(id: string, type: DairyDocumentType): Promise<DairyOutcome> {
        return write(() => attempt(api.createSettlementDocument(id, type)), loadSettlements);
      },
    };
  }),
);

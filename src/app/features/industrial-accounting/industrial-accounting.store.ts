import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  IaAbcItem,
  IaAbcResult,
  IaAccountingStandard,
  IaActivityPool,
  IaAllocationMethod,
  IaBabMatrix,
  IaCostCenter,
  IaCostCenterPayload,
  IaDriver,
  IaJournalEntry,
  IaMarginGroupBy,
  IaMarginRow,
  IaMatrixCell,
  IaProductCalculation,
  IaRun,
  IaSankey,
  IaVariances,
  IaWipLine,
  IaWipValuation,
  IndustrialAccountingApiService,
} from '@core';
import { costCenterTree, periodRequest } from './industrial-accounting.util';

export interface IndustrialAccountingState {
  year: number;
  month: number;
  standard: IaAccountingStandard;
  method: IaAllocationMethod;
  loading: boolean;
  error: string | null;
  centers: IaCostCenter[];
  drivers: IaDriver[];
  matrixCells: IaMatrixCell[];
  run: IaRun | null;
  matrix: IaBabMatrix | null;
  journal: IaJournalEntry[];
  sankey: IaSankey | null;
  variances: IaVariances | null;
  pools: IaActivityPool[];
  calculations: IaProductCalculation[];
  abcResults: IaAbcResult[];
  margins: IaMarginRow[];
  marginGroup: IaMarginGroupBy;
  valuations: IaWipValuation[];
}

const NOW = new Date();

const INITIAL: IndustrialAccountingState = {
  year: NOW.getFullYear(),
  month: NOW.getMonth() + 1,
  standard: 'IT_OIC13',
  method: 'STEP_DOWN',
  loading: false,
  error: null,
  centers: [],
  drivers: [],
  matrixCells: [],
  run: null,
  matrix: null,
  journal: [],
  sankey: null,
  variances: null,
  pools: [],
  calculations: [],
  abcResults: [],
  margins: [],
  marginGroup: 'product',
  valuations: [],
};

/** The detail the API reports for a failed call, else an empty text (the pages then show the generic message key). */
export function apiDetail(error: unknown): string {
  const body = (error as { error?: { detail?: unknown; message?: unknown } } | null)?.error;
  const text = body?.detail ?? body?.message;

  return typeof text === 'string' ? text : '';
}

/** State and calls shared by the pages of the industrial cost accounting module (Mod 148). */
export const IndustrialAccountingStore = signalStore(
  withState<IndustrialAccountingState>(INITIAL),
  withComputed((store) => ({
    centerTree: computed(() => costCenterTree(store.centers())),
    productionCenters: computed(() =>
      store.centers().filter((c) => c.category === 'ProductionDirect'),
    ),
    serviceCenters: computed(() =>
      store.centers().filter((c) => c.category !== 'ProductionDirect'),
    ),
    isClosed: computed(() => ['CLOSED', 'EXPORTED'].includes(store.run()?.status ?? '')),
    erodingCount: computed(
      () => store.calculations().filter((c) => c.is_low_volume_margin_erosion).length,
    ),
  })),
  withMethods((store) => {
    const api = inject(IndustrialAccountingApiService);

    /** Runs a call with the loading flag and the error text of the page. */
    const guarded = async <T>(call: () => Promise<T>): Promise<T | null> => {
      patchState(store, { loading: true, error: null });

      try {
        return await call();
      } catch (error) {
        patchState(store, { error: apiDetail(error) || 'ica.error.generic' });

        return null;
      } finally {
        patchState(store, { loading: false });
      }
    };

    return {
      setPeriod(year: number, month: number): void {
        patchState(store, { year, month });
      },
      setStandard(standard: IaAccountingStandard): void {
        patchState(store, { standard });
      },
      setMethod(method: IaAllocationMethod): void {
        patchState(store, { method });
      },
      setMarginGroup(marginGroup: IaMarginGroupBy): void {
        patchState(store, { marginGroup });
      },
      clearError(): void {
        patchState(store, { error: null });
      },

      async loadCenters(): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listCostCenters()));
        if (res) {
          patchState(store, { centers: res.data });
        }
      },
      async loadDrivers(): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listDrivers()));
        if (res) {
          patchState(store, { drivers: res.data });
        }
      },
      async saveCenter(payload: IaCostCenterPayload, id?: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.saveCostCenter(payload, id)));
        if (res) {
          const list = await firstValueFrom(api.listCostCenters());
          patchState(store, { centers: list.data });
        }

        return res !== null;
      },
      async deleteCenter(id: string): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.deleteCostCenter(id)));
        if (res) {
          patchState(store, { centers: store.centers().filter((c) => c.id !== id) });
        }

        return res !== null;
      },
      async loadMatrixCells(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(api.getDriverMatrix(store.year(), store.month())),
        );
        if (res) {
          patchState(store, { matrixCells: res.data });
        }
      },
      async saveMatrixCells(cells: IaMatrixCell[]): Promise<boolean> {
        const res = await guarded(() =>
          firstValueFrom(api.saveDriverMatrix(store.year(), store.month(), cells)),
        );
        if (res) {
          patchState(store, { matrixCells: res.data });
        }

        return res !== null;
      },
      async syncDrivers(): Promise<number | null> {
        const res = await guarded(() =>
          firstValueFrom(api.syncDrivers(store.year(), store.month())),
        );

        return res?.data.synced_pools ?? null;
      },

      async simulate(): Promise<void> {
        const request = periodRequest(
          store.year(),
          store.month(),
          store.standard(),
          store.method(),
        );
        const res = await guarded(() => firstValueFrom(api.simulate(request)));
        if (res) {
          patchState(store, { run: res.data });
          await this.loadMatrix(res.data.id);
        }
      },
      async closePeriod(): Promise<boolean> {
        const request = periodRequest(
          store.year(),
          store.month(),
          store.standard(),
          store.method(),
        );
        const res = await guarded(() => firstValueFrom(api.closePeriod(request)));
        if (res) {
          patchState(store, { run: res.data });
          await this.loadMatrix(res.data.id);
        }

        return res !== null;
      },
      async loadMatrix(runId: string): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.getMatrix(runId)));
        if (res) {
          patchState(store, { matrix: res.data, run: res.data.run });
        }
      },
      async loadLatestMatrix(): Promise<void> {
        const runs = await guarded(() =>
          firstValueFrom(api.listRuns({ period_year: store.year(), period_month: store.month() })),
        );
        const latest =
          runs?.data.find(
            (r) =>
              r.accounting_standard === store.standard() && r.allocation_method === store.method(),
          ) ?? runs?.data[0];

        if (latest) {
          await this.loadMatrix(latest.id);
        } else {
          patchState(store, { matrix: null, run: null });
        }
      },
      async loadJournal(): Promise<void> {
        const run = store.run();
        if (run === null) {
          return;
        }

        const res = await guarded(() => firstValueFrom(api.getJournal(run.id)));
        if (res) {
          patchState(store, { journal: res.data });
        }
      },

      async loadSankey(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(api.getSankey({ period_year: store.year(), period_month: store.month() })),
        );
        patchState(store, { sankey: res?.data ?? null });
      },
      async loadVariances(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(
            api.getVariances({ period_year: store.year(), period_month: store.month() }),
          ),
        );
        patchState(store, { variances: res?.data ?? null });
      },

      async loadPools(): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listPools()));
        if (res) {
          patchState(store, { pools: res.data });
        }
      },
      async savePool(
        payload: Partial<Omit<IaActivityPool, 'id' | 'calculated_rate_per_driver_unit'>>,
        id?: string,
      ): Promise<boolean> {
        const res = await guarded(() => firstValueFrom(api.savePool(payload, id)));
        if (res) {
          const list = await firstValueFrom(api.listPools());
          patchState(store, { pools: list.data });
        }

        return res !== null;
      },
      async deletePool(id: string): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.deletePool(id)));
        if (res) {
          patchState(store, { pools: store.pools().filter((p) => p.id !== id) });
        }
      },
      async computeAbc(items: IaAbcItem[], persist: boolean): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(api.computeAbc(store.standard(), items, persist)),
        );
        if (res) {
          patchState(store, { abcResults: res.data });
        }
      },
      async loadCalculations(): Promise<void> {
        const res = await guarded(() => firstValueFrom(api.listCalculations()));
        if (res) {
          patchState(store, { calculations: res.data });
        }
      },
      async loadMargins(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(api.getContributionMargin(store.marginGroup())),
        );
        if (res) {
          patchState(store, { margins: res.data });
        }
      },

      async loadValuations(): Promise<void> {
        const res = await guarded(() =>
          firstValueFrom(
            api.listValuations({
              fiscal_year: store.year(),
              period_month: store.month(),
              accounting_standard: store.standard(),
            }),
          ),
        );
        if (res) {
          patchState(store, { valuations: res.data });
        }
      },
      async generateValuation(lines: IaWipLine[]): Promise<boolean> {
        const res = await guarded(() =>
          firstValueFrom(
            api.generateValuation(store.year(), store.month(), store.standard(), lines),
          ),
        );
        if (res) {
          patchState(store, { valuations: res.data });
        }

        return res !== null;
      },
      async exportValuation(format: 'csv' | 'xlsx' | 'pdf' | 'json'): Promise<Blob | null> {
        return guarded(() =>
          firstValueFrom(
            api.exportValuation(store.year(), store.month(), store.standard(), format),
          ),
        );
      },
    };
  }),
);

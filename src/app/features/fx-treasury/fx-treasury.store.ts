import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import {
  FxAccountingEntry,
  FxAccountMapping,
  FxAllocation,
  FxCashPool,
  FxCashPoolPayload,
  FxComplianceReport,
  FxContract,
  FxContractPayload,
  FxEnvelope,
  FxExposureMatrix,
  FxFinding,
  FxHolding,
  FxHoldingPayload,
  FxLiquidationResult,
  FxOptions,
  FxParticipantPayload,
  FxPoolTree,
  FxSafeHarbourRate,
  FxSafeHarbourRatePayload,
  FxScalarStatement,
  FxSecuritiesOverview,
  FxSecurityTransaction,
  FxSensitivityResult,
  FxSettleResult,
  FxSweepResult,
  FxSweepRow,
  FxTransactionPayload,
  FxTreasuryApiService,
  FxValuation,
} from '@core';
import { activeShocks, fxErrorKey, today } from './fx-treasury.util';

export interface FxTreasuryState {
  options: FxOptions | null;
  exposure: FxExposureMatrix | null;
  shocks: Record<string, number>;
  sensitivity: FxSensitivityResult | null;
  contracts: FxContract[];
  selectedContractId: string | null;
  allocations: FxAllocation[];
  valuations: FxValuation[];
  entries: FxAccountingEntry[];
  overview: FxSecuritiesOverview | null;
  holdings: FxHolding[];
  holdingTransactions: FxSecurityTransaction[];
  pools: FxCashPool[];
  selectedPoolId: string | null;
  tree: FxPoolTree | null;
  sweepResult: FxSweepResult | null;
  sweeps: FxSweepRow[];
  statements: FxScalarStatement[];
  liquidation: FxLiquidationResult | null;
  rates: FxSafeHarbourRate[];
  findings: FxFinding[];
  report: FxComplianceReport | null;
  mappings: FxAccountMapping[];
  busy: Record<string, boolean>;
  error: string | null;
}

const initialState: FxTreasuryState = {
  options: null,
  exposure: null,
  shocks: {},
  sensitivity: null,
  contracts: [],
  selectedContractId: null,
  allocations: [],
  valuations: [],
  entries: [],
  overview: null,
  holdings: [],
  holdingTransactions: [],
  pools: [],
  selectedPoolId: null,
  tree: null,
  sweepResult: null,
  sweeps: [],
  statements: [],
  liquidation: null,
  rates: [],
  findings: [],
  report: null,
  mappings: [],
  busy: {},
  error: null,
};

export interface FxOutcome<T = null> {
  ok: boolean;
  /** Translation key of the failure (FXH.ERR.<code>) or the validation text of the API. */
  error: string | null;
  data: T | null;
}

/** Securities, FX hedging, group cash pooling and compliance state of the treasury workspace (Mod 166). */
export const FxTreasuryStore = signalStore(
  withState(initialState),
  withComputed(({ contracts, selectedContractId, pools, selectedPoolId, busy }) => ({
    selectedContract: computed(
      () => contracts().find((contract) => contract.id === selectedContractId()) ?? null,
    ),
    selectedPool: computed(() => pools().find((pool) => pool.id === selectedPoolId()) ?? null),
    isBusy: computed(
      () =>
        (key: string): boolean =>
          busy()[key] === true,
    ),
  })),
  withMethods((store, api = inject(FxTreasuryApiService)) => {
    let sensitivityTicket = 0;

    const setBusy = (key: string, value: boolean): void => {
      patchState(store, (state) => ({ busy: { ...state.busy, [key]: value } }));
    };

    /** Runs a request with its busy flag; a failure becomes an outcome, never an exception. */
    const execute = async <T>(
      key: string,
      request: () => Observable<FxEnvelope<T>>,
      apply?: (data: T) => void,
    ): Promise<FxOutcome<T>> => {
      setBusy(key, true);
      try {
        const response = await firstValueFrom(request());
        apply?.(response.data);
        patchState(store, { error: null });

        return { ok: true, error: null, data: response.data };
      } catch (error) {
        const message = fxErrorKey(error);
        patchState(store, { error: message });

        return { ok: false, error: message, data: null };
      } finally {
        setBusy(key, false);
      }
    };

    const refreshContractDetail = async (id: string): Promise<void> => {
      await Promise.all([
        execute(
          'allocations',
          () => api.allocations(id),
          (data) => patchState(store, { allocations: data }),
        ),
        execute(
          'valuations',
          () => api.valuations(id),
          (data) => patchState(store, { valuations: data }),
        ),
        execute(
          'entries',
          () => api.entries(id),
          (data) => patchState(store, { entries: data }),
        ),
      ]);
    };

    const loadContracts = (): Promise<FxOutcome<FxContract[]>> =>
      execute(
        'contracts',
        () => api.contracts({ per_page: 100 }),
        (data) => patchState(store, { contracts: data }),
      );

    const loadSweeps = async (poolId: string): Promise<void> => {
      await execute(
        'sweeps',
        () => api.sweeps(poolId),
        (data) => patchState(store, { sweeps: data }),
      );
    };

    const loadSecurities = async (): Promise<void> => {
      await Promise.all([
        execute(
          'overview',
          () => api.securitiesOverview(today()),
          (data) => patchState(store, { overview: data }),
        ),
        execute(
          'holdings',
          () => api.holdings({ per_page: 100 }),
          (data) => patchState(store, { holdings: data }),
        ),
      ]);
    };

    const loadHoldingTransactions = async (id: string): Promise<void> => {
      patchState(store, { holdingTransactions: [] });
      await execute(
        'transactions',
        () => api.holdingTransactions(id),
        (data) => patchState(store, { holdingTransactions: data }),
      );
    };

    const loadPools = async (): Promise<void> => {
      await execute(
        'pools',
        () => api.pools(),
        (data) => patchState(store, { pools: data }),
      );
    };

    const selectPool = async (id: string | null): Promise<void> => {
      patchState(store, {
        selectedPoolId: id,
        tree: null,
        sweepResult: null,
        sweeps: [],
        statements: [],
        liquidation: null,
      });
      if (id !== null) {
        await Promise.all([
          execute(
            'tree',
            () => api.poolTree(id, today()),
            (data) => patchState(store, { tree: data }),
          ),
          loadSweeps(id),
        ]);
      }
    };

    return {
      loadOptions: (): Promise<FxOutcome<FxOptions>> =>
        execute(
          'options',
          () => api.options(),
          (data) => patchState(store, { options: data }),
        ),

      loadExposure: (): Promise<FxOutcome<FxExposureMatrix>> =>
        execute(
          'exposure',
          () => api.exposure(today(), 12),
          (data) => patchState(store, { exposure: data }),
        ),

      setShock(currency: string, percent: number): void {
        patchState(store, (state) => ({ shocks: { ...state.shocks, [currency]: percent } }));
      },

      resetShocks(): void {
        patchState(store, { shocks: {}, sensitivity: null });
      },

      async loadSensitivity(): Promise<FxOutcome<FxSensitivityResult>> {
        const ticket = ++sensitivityTicket;
        const shocks = activeShocks(store.shocks());
        if (Object.keys(shocks).length === 0) {
          patchState(store, { sensitivity: null });

          return { ok: true, error: null, data: null };
        }
        const outcome = await execute('sensitivity', () => api.sensitivity(shocks, today()));
        if (ticket === sensitivityTicket && outcome.ok) {
          patchState(store, { sensitivity: outcome.data });
        }

        return outcome;
      },

      loadContracts,

      async saveContract(payload: FxContractPayload, id?: string): Promise<FxOutcome<FxContract>> {
        const outcome = await execute('saveContract', () =>
          id ? api.updateContract(id, payload) : api.createContract(payload),
        );
        if (outcome.ok) {
          await loadContracts();
        }

        return outcome;
      },

      async contractAction(
        id: string,
        action: 'activate' | 'cancel' | 'expire',
      ): Promise<FxOutcome<FxContract>> {
        const outcome = await execute('contractAction', () => api.contractAction(id, action));
        if (outcome.ok) {
          await loadContracts();
        }

        return outcome;
      },

      async selectContract(id: string | null): Promise<void> {
        patchState(store, { selectedContractId: id, allocations: [], valuations: [], entries: [] });
        if (id !== null) {
          await refreshContractDetail(id);
        }
      },

      async computeMtm(id: string, date: string | null, post: boolean) {
        const outcome = await execute('mtm', () => api.computeMtm(id, date, post));
        if (outcome.ok) {
          await Promise.all([loadContracts(), refreshContractDetail(id)]);
        }

        return outcome;
      },

      async allocate(
        id: string,
        payload: { item_type: string; item_id: string; allocated_amount: string },
      ): Promise<FxOutcome<FxAllocation>> {
        const outcome = await execute('allocate', () => api.allocate(id, payload));
        if (outcome.ok) {
          await Promise.all([loadContracts(), refreshContractDetail(id)]);
        }

        return outcome;
      },

      async cancelAllocation(contractId: string, allocationId: string) {
        const outcome = await execute('allocate', () => api.cancelAllocation(allocationId));
        if (outcome.ok) {
          await Promise.all([loadContracts(), refreshContractDetail(contractId)]);
        }

        return outcome;
      },

      async settle(
        id: string,
        payload: {
          settlement_date: string;
          allocation_id?: string | null;
          amount?: string | null;
          spot_rate?: string | null;
          post_to_ledger?: boolean;
        },
      ): Promise<FxOutcome<FxSettleResult>> {
        const outcome = await execute('settle', () => api.settle(id, payload));
        if (outcome.ok) {
          await Promise.all([loadContracts(), refreshContractDetail(id)]);
        }

        return outcome;
      },

      async postEntry(contractId: string, entryId: string) {
        const outcome = await execute('postEntry', () => api.postEntry(contractId, entryId));
        if (outcome.ok) {
          await refreshContractDetail(contractId);
        }

        return outcome;
      },

      loadSecurities,

      async saveHolding(payload: FxHoldingPayload, id?: string): Promise<FxOutcome<FxHolding>> {
        const outcome = await execute('saveHolding', () =>
          id ? api.updateHolding(id, payload) : api.createHolding(payload),
        );
        if (outcome.ok) {
          await loadSecurities();
        }

        return outcome;
      },

      loadHoldingTransactions,

      async recordTransaction(id: string, payload: FxTransactionPayload) {
        const outcome = await execute('recordTransaction', () =>
          api.recordTransaction(id, payload),
        );
        if (outcome.ok) {
          await Promise.all([loadSecurities(), loadHoldingTransactions(id)]);
        }

        return outcome;
      },

      async revalue(recordYearEnd: boolean, prices: Record<string, string>) {
        const outcome = await execute('revalue', () =>
          api.revalue({ as_of: today(), record_year_end: recordYearEnd, prices }),
        );
        if (outcome.ok) {
          await loadSecurities();
        }

        return outcome;
      },

      loadPools,

      selectPool,

      async createPool(payload: FxCashPoolPayload): Promise<FxOutcome<FxCashPool>> {
        const outcome = await execute('savePool', () => api.createPool(payload));
        if (outcome.ok) {
          await loadPools();
        }

        return outcome;
      },

      async poolAction(id: string, action: 'activate' | 'suspend' | 'close') {
        const outcome = await execute('poolAction', () => api.poolAction(id, action));
        if (outcome.ok) {
          await Promise.all([loadPools(), selectPool(id)]);
        }

        return outcome;
      },

      async addParticipant(id: string, payload: FxParticipantPayload) {
        const outcome = await execute('participant', () => api.addParticipant(id, payload));
        if (outcome.ok) {
          await selectPool(id);
        }

        return outcome;
      },

      async removeParticipant(id: string, participantId: string) {
        const outcome = await execute('participant', () =>
          api.removeParticipant(id, participantId),
        );
        if (outcome.ok) {
          await selectPool(id);
        }

        return outcome;
      },

      async runSweep(
        id: string,
        date: string,
        simulate: boolean,
      ): Promise<FxOutcome<FxSweepResult>> {
        const outcome = await execute(
          'sweep',
          () => api.sweep(id, date, simulate),
          (data) => patchState(store, { sweepResult: data }),
        );
        if (outcome.ok && !simulate) {
          await Promise.all([
            execute(
              'tree',
              () => api.poolTree(id, date),
              (data) => patchState(store, { tree: data }),
            ),
            loadSweeps(id),
          ]);
        }

        return outcome;
      },

      async loadStatements(id: string, from: string, to: string): Promise<void> {
        await execute(
          'statements',
          () => api.scalarStatement(id, from, to),
          (data) => patchState(store, { statements: data }),
        );
      },

      async runLiquidation(
        id: string,
        year: number,
        quarter: number,
        simulate: boolean,
      ): Promise<FxOutcome<FxLiquidationResult>> {
        return execute(
          'liquidation',
          () => api.liquidate(id, year, quarter, simulate),
          (data) => patchState(store, { liquidation: data }),
        );
      },

      async loadCompliance(year: number): Promise<void> {
        await Promise.all([
          execute(
            'rates',
            () => api.safeHarbourRates(year),
            (data) => patchState(store, { rates: data }),
          ),
          execute(
            'findings',
            () => api.findings(),
            (data) => patchState(store, { findings: data }),
          ),
          execute(
            'report',
            () => api.report(year),
            (data) => patchState(store, { report: data }),
          ),
        ]);
      },

      async saveRate(payload: FxSafeHarbourRatePayload): Promise<FxOutcome<FxSafeHarbourRate>> {
        const outcome = await execute('saveRate', () => api.saveSafeHarbourRate(payload));
        if (outcome.ok) {
          await execute(
            'rates',
            () => api.safeHarbourRates(payload.fiscal_year),
            (data) => patchState(store, { rates: data }),
          );
        }

        return outcome;
      },

      async loadMappings(): Promise<void> {
        await execute(
          'mappings',
          () => api.accountMappings(),
          (data) => patchState(store, { mappings: data }),
        );
      },

      async saveMappings(mappings: { role: string; account_id: string }[]) {
        const outcome = await execute(
          'saveMappings',
          () => api.saveAccountMappings(mappings),
          (data) => patchState(store, { mappings: data }),
        );

        return outcome;
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  BankAccountResource,
  CollectionRemittancesApiService,
  CrAccountingMode,
  CrBatch,
  CrBatchType,
  CrCreditLine,
  CrDashboardBank,
  CrDictionary,
  CrEligibleInstallment,
  CrRemittancePayload,
  CrSimulation,
  TreasuryApiService,
} from '@core';
import {
  addDays,
  CR_OK,
  CrOutcome,
  failureOf,
  isFinancing,
  sumAmounts,
  todayParam,
} from './collection-remittances.util';

export interface WorkbenchState {
  dictionary: CrDictionary | null;
  banks: BankAccountResource[];
  castelletto: CrDashboardBank[];
  lines: CrCreditLine[];
  batchType: CrBatchType | null;
  accountingMode: CrAccountingMode | null;
  bankAccountId: string | null;
  dueFrom: string | null;
  dueTo: string | null;
  paymentMethod: string | null;
  rows: CrEligibleInstallment[];
  selectedIds: string[];
  executionDate: string;
  advancePercentage: number | null;
  factorName: string;
  factorIban: string;
  simulation: CrSimulation | null;
  loading: boolean;
  simulating: boolean;
  creating: boolean;
  error: string | null;
}

const initialState: WorkbenchState = {
  dictionary: null,
  banks: [],
  castelletto: [],
  lines: [],
  batchType: null,
  accountingMode: null,
  bankAccountId: null,
  dueFrom: null,
  dueTo: null,
  paymentMethod: null,
  rows: [],
  selectedIds: [],
  executionDate: addDays(todayParam(), 7),
  advancePercentage: null,
  factorName: '',
  factorIban: '',
  simulation: null,
  loading: false,
  simulating: false,
  creating: false,
  error: null,
};

/** The remittance workbench: filter the open receivables, watch the castelletto of the bank, simulate and create the remittance. */
export const WorkbenchStore = signalStore(
  withState(initialState),
  withComputed(({ rows, selectedIds, castelletto, bankAccountId }) => ({
    selectedRows: computed(() => rows().filter((row) => selectedIds().includes(row.installment_id))),
    selectedTotal: computed(() =>
      sumAmounts(rows().filter((row) => selectedIds().includes(row.installment_id)).map((row) => row.open_amount)),
    ),
    validIds: computed(() => rows().filter((row) => row.valid).map((row) => row.installment_id)),
    invalidSelected: computed(
      () => rows().filter((row) => selectedIds().includes(row.installment_id) && !row.valid).length,
    ),
    bankCastelletto: computed(
      () => castelletto().find((bank) => bank.bank_account_id === bankAccountId()) ?? null,
    ),
  })),
  withMethods((store, api = inject(CollectionRemittancesApiService), treasury = inject(TreasuryApiService)) => {
    let sequence = 0;

    const payload = (): CrRemittancePayload | null => {
      const type = store.batchType();
      const bank = store.bankAccountId();
      if (!type || !bank || store.selectedIds().length === 0) {
        return null;
      }
      const matching = store.lines().find((line) => line.company_bank_account_id === bank);
      return {
        company_bank_account_id: bank,
        batch_type: type,
        accounting_mode: store.accountingMode(),
        installment_ids: store.selectedIds(),
        remittance_date: todayParam(),
        execution_date: store.executionDate(),
        advance_percentage: store.advancePercentage(),
        bank_credit_line_id: matching?.id ?? null,
        factor_name: store.factorName() === '' ? null : store.factorName(),
        factor_iban: store.factorIban() === '' ? null : store.factorIban(),
      };
    };

    const loadRows = async (): Promise<void> => {
      const ticket = ++sequence;
      patchState(store, { loading: true, error: null });
      try {
        const response = await firstValueFrom(
          api.getEligibleInstallments({
            batch_type: store.batchType(),
            bank_account_id: store.bankAccountId(),
            due_from: store.dueFrom(),
            due_to: store.dueTo(),
            payment_method: store.paymentMethod(),
            execution_date: store.executionDate(),
          }),
        );
        if (ticket === sequence) {
          patchState(store, { rows: response.data, selectedIds: [], simulation: null, loading: false });
        }
      } catch (error) {
        if (ticket === sequence) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      }
    };

    return {
      loadRows,
      async init(): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const [dictionary, banks, castelletto, lines] = await Promise.all([
            firstValueFrom(api.getDictionary()),
            firstValueFrom(treasury.getBankAccounts()),
            firstValueFrom(api.getCreditLinesDashboard()),
            firstValueFrom(api.listCreditLines()),
          ]);
          const activeBanks = banks.data.filter((bank) => bank.is_active);
          patchState(store, {
            dictionary: dictionary.data,
            banks: activeBanks,
            castelletto: castelletto.data,
            lines: lines.data,
            batchType: dictionary.data.batch_types[0] ?? null,
            bankAccountId: activeBanks.find((bank) => bank.is_default)?.id ?? activeBanks[0]?.id ?? null,
            loading: false,
          });
          await loadRows();
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      },
      /** A change of the filters, of the type or of the bank reads the receivables again. */
      async setFilters(change: Partial<Pick<WorkbenchState, 'batchType' | 'accountingMode' | 'bankAccountId' | 'dueFrom' | 'dueTo' | 'paymentMethod' | 'executionDate'>>): Promise<void> {
        patchState(store, change);
        await loadRows();
      },
      setField(change: Partial<Pick<WorkbenchState, 'advancePercentage' | 'factorName' | 'factorIban'>>): void {
        patchState(store, { ...change, simulation: null });
      },
      toggle(id: string, selected: boolean): void {
        const current = store.selectedIds();
        patchState(store, {
          selectedIds: selected ? [...new Set([...current, id])] : current.filter((value) => value !== id),
          simulation: null,
        });
      },
      selectAllValid(selected: boolean): void {
        patchState(store, { selectedIds: selected ? store.validIds() : [], simulation: null });
      },
      /** The numbers before the batch exists: totals, advance, interest and the impact on the credit line of the bank. */
      async simulate(): Promise<CrOutcome> {
        const body = payload();
        if (body === null) {
          return CR_OK;
        }
        patchState(store, { simulating: true, error: null });
        try {
          const response = await firstValueFrom(api.simulateRemittance(body));
          patchState(store, { simulation: response.data, simulating: false });
          return CR_OK;
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { simulating: false, simulation: null, error: outcome.errorKey });
          return outcome;
        }
      },
      async create(): Promise<{ outcome: CrOutcome; batch: CrBatch | null }> {
        const body = payload();
        if (body === null) {
          return { outcome: CR_OK, batch: null };
        }
        patchState(store, { creating: true, error: null });
        try {
          const response = await firstValueFrom(
            isFinancing(body.batch_type) ? api.createAdvanceOrFactoring(body) : api.createRemittance(body),
          );
          patchState(store, { creating: false, simulation: null });
          const castelletto = await firstValueFrom(api.getCreditLinesDashboard());
          patchState(store, { castelletto: castelletto.data });
          await loadRows();
          return { outcome: CR_OK, batch: response.data };
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { creating: false, error: outcome.errorKey });
          return { outcome, batch: null };
        }
      },
      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);

import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ConsignmentStockAgreement,
  ConsignmentStockAgreementFilters,
  ConsignmentStockAgreementPayload,
  ConsignmentConsumptionLinePayload,
  ConsignmentConsumptionMode,
  ConsignmentConsumptionPayload,
  ConsignmentConsumptionResult,
  ConsignmentDashboard,
  ConsignmentDispatchPayload,
  ConsignmentDocumentResult,
  ConsignmentForceInvoiceResult,
  ConsignmentLot,
  ConsignmentLotFilters,
  ConsignmentPageMeta,
  ConsignmentRegisterEntry,
  ConsignmentRegisterFilters,
  ConsignmentReplenishResult,
  ConsignmentReplenishmentSuggestion,
  ConsignmentReturnPayload,
  ConsignmentStockApiService,
  ConsignmentValuation,
} from '@core';
import {
  ConsignmentProblem,
  consumedQty,
  fifoAllocate,
  allocationsNet,
  positionsOf,
  problemOf,
  round2,
  shelfDifference,
} from './consignment-stock.util';

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface ConsignmentOutcome<T = null> {
  ok: boolean;
  problem: ConsignmentProblem | null;
  value: T | null;
}

export const OK_OUTCOME: ConsignmentOutcome = { ok: true, problem: null, value: null };

async function attempt<T>(work: () => Promise<T>): Promise<ConsignmentOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Dashboard ---

export interface ConsignmentDashboardState {
  dashboard: ConsignmentDashboard | null;
  loading: boolean;
  error: ConsignmentProblem | null;
}

/** KPI cards: our stock at third parties (fiscal inventory), supplier stock at our premises (insurance only) and the deadlines. */
export const ConsignmentDashboardStore = signalStore(
  withState<ConsignmentDashboardState>({ dashboard: null, loading: false, error: null }),
  withComputed((store) => ({
    outbound: computed(() =>
      (store.dashboard()?.by_agreement ?? []).filter(
        (row) => row.direction === 'outbound_at_customer',
      ),
    ),
    inbound: computed(() =>
      (store.dashboard()?.by_agreement ?? []).filter(
        (row) => row.direction === 'inbound_from_supplier',
      ),
    ),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          dashboard: (await firstValueFrom(api.getDashboard())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

// --- Lots (365 day monitor) ---

export interface ConsignmentLotsState {
  items: ConsignmentLot[];
  meta: ConsignmentPageMeta | null;
  filters: ConsignmentLotFilters;
  loading: boolean;
  error: ConsignmentProblem | null;
}

/** Lot positions (one per DDT line) with the traffic light of the statutory one year limit; actions: force invoice and return. */
export const ConsignmentLotsStore = signalStore(
  withState<ConsignmentLotsState>({
    items: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    redCount: computed(() => store.items().filter((lot) => lot.traffic_light === 'red').length),
    amberCount: computed(() => store.items().filter((lot) => lot.traffic_light === 'amber').length),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (filters: ConsignmentLotFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listLots({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    forceInvoice: (lotId: string): Promise<ConsignmentOutcome<ConsignmentForceInvoiceResult>> =>
      attempt(async () => {
        const result = (await firstValueFrom(api.forceInvoice(lotId))).data;
        patchState(store, { items: upsert(store.items(), result.lot) });
        return result;
      }),
    registerReturn: (
      agreementId: string,
      payload: ConsignmentReturnPayload,
    ): Promise<ConsignmentOutcome<ConsignmentDocumentResult>> =>
      attempt(async () => {
        const result = (await firstValueFrom(api.registerReturn(agreementId, payload))).data;
        let items = store.items();
        for (const lot of result.lots) {
          items = upsert(items, lot);
        }
        patchState(store, { items });
        return result;
      }),
  })),
);

// --- Agreements and dispatch ---

export interface ConsignmentAgreementsState {
  items: ConsignmentStockAgreement[];
  meta: ConsignmentPageMeta | null;
  filters: ConsignmentStockAgreementFilters;
  loading: boolean;
  error: ConsignmentProblem | null;
}

export const ConsignmentAgreementsStore = signalStore(
  withState<ConsignmentAgreementsState>({
    items: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    active: computed(() => store.items().filter((agreement) => agreement.status === 'active')),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (filters: ConsignmentStockAgreementFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listAgreements({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    save: (
      payload: Partial<ConsignmentStockAgreementPayload>,
      id: string | null,
    ): Promise<ConsignmentOutcome<ConsignmentStockAgreement>> =>
      attempt(async () => {
        const saved = (await firstValueFrom(api.saveAgreement(payload, id))).data;
        patchState(store, { items: upsert(store.items(), saved) });
        return saved;
      }),
    remove: (id: string): Promise<ConsignmentOutcome> =>
      attempt(async () => {
        await firstValueFrom(api.deleteAgreement(id));
        patchState(store, { items: store.items().filter((agreement) => agreement.id !== id) });
        return null;
      }),
    dispatch: (
      agreementId: string,
      payload: ConsignmentDispatchPayload,
    ): Promise<ConsignmentOutcome<ConsignmentDocumentResult>> =>
      attempt(async () => (await firstValueFrom(api.dispatch(agreementId, payload))).data),
  })),
);

// --- Consumption declaration ---

export interface ConsumptionInputLine {
  product_id: string;
  product_name: string;
  sku: string;
  remaining_open_qty: number;
  consumed: number | null;
  counted: number | null;
  lots: ConsignmentLot[];
}

export interface ConsumptionState {
  agreementId: string | null;
  mode: ConsignmentConsumptionMode;
  periodDate: string | null;
  notes: string;
  lines: ConsumptionInputLine[];
  preview: ConsignmentConsumptionResult | null;
  result: ConsignmentConsumptionResult | null;
  loading: boolean;
  previewing: boolean;
  saving: boolean;
  error: ConsignmentProblem | null;
}

const INITIAL_CONSUMPTION: ConsumptionState = {
  agreementId: null,
  mode: 'direct',
  periodDate: null,
  notes: '',
  lines: [],
  preview: null,
  result: null,
  loading: false,
  previewing: false,
  saving: false,
  error: null,
};

/** Declaration of the consumption of an agreement: instant client side shelf difference and FIFO, server preview, then confirmation. */
export const ConsignmentConsumptionStore = signalStore(
  withState<ConsumptionState>(INITIAL_CONSUMPTION),
  withComputed((store) => ({
    /** Instant feedback per line: the consumed quantity of the selected mode, the FIFO attribution and its net amount. */
    local: computed(() =>
      store.lines().map((line) => {
        const consumed = consumedQty(store.mode(), line.remaining_open_qty, line);
        const fifo = fifoAllocate(line.lots, consumed);
        return {
          product_id: line.product_id,
          consumed,
          invalid:
            store.mode() === 'shelf_difference' &&
            shelfDifference(line.remaining_open_qty, line.counted).invalid,
          allocations: fifo.allocations,
          net: allocationsNet(fifo.allocations),
        };
      }),
    ),
    payloadLines: computed<ConsignmentConsumptionLinePayload[]>(() =>
      store
        .lines()
        .filter((line) => consumedQty(store.mode(), line.remaining_open_qty, line) > 0)
        .map((line) =>
          store.mode() === 'shelf_difference'
            ? { product_id: line.product_id, counted_remaining_qty: line.counted }
            : { product_id: line.product_id, consumed_qty: line.consumed },
        ),
    ),
  })),
  withComputed((store) => ({
    localNet: computed(() => round2(store.local().reduce((sum, row) => sum + row.net, 0))),
    hasInvalid: computed(() => store.local().some((row) => row.invalid)),
    canSubmit: computed(
      () =>
        store.agreementId() !== null &&
        store.payloadLines().length > 0 &&
        !store.local().some((row) => row.invalid) &&
        !store.previewing() &&
        !store.saving(),
    ),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => {
    const body = (): ConsignmentConsumptionPayload => ({
      mode: store.mode(),
      period_date: store.periodDate(),
      notes: store.notes().trim() === '' ? null : store.notes().trim(),
      lines: store.payloadLines(),
    });

    return {
      open: async (agreementId: string, productId: string | null = null): Promise<void> => {
        patchState(store, { ...INITIAL_CONSUMPTION, agreementId, loading: true });
        try {
          const page = await firstValueFrom(
            api.listLots({ agreement_id: agreementId, per_page: 200 }),
          );
          const positions = positionsOf(page.data).filter(
            (position) => productId === null || position.product_id === productId,
          );
          patchState(store, {
            loading: false,
            lines: positions.map((position) => ({
              product_id: position.product_id,
              product_name: position.product_name,
              sku: position.sku,
              remaining_open_qty: position.remaining_open_qty,
              consumed: null,
              counted: null,
              lots: position.lots,
            })),
          });
        } catch (error) {
          patchState(store, { loading: false, error: problemOf(error) });
        }
      },
      setMode: (mode: ConsignmentConsumptionMode): void =>
        patchState(store, { mode, preview: null, error: null }),
      setPeriod: (periodDate: string | null): void =>
        patchState(store, { periodDate, preview: null }),
      setNotes: (notes: string): void => patchState(store, { notes }),
      setConsumed: (productId: string, consumed: number | null): void =>
        patchState(store, {
          preview: null,
          lines: store
            .lines()
            .map((line) => (line.product_id === productId ? { ...line, consumed } : line)),
        }),
      setCounted: (productId: string, counted: number | null): void =>
        patchState(store, {
          preview: null,
          lines: store
            .lines()
            .map((line) => (line.product_id === productId ? { ...line, counted } : line)),
        }),
      runPreview: async (): Promise<void> => {
        const agreementId = store.agreementId();
        if (agreementId === null) {
          return;
        }
        patchState(store, { previewing: true, error: null });
        try {
          patchState(store, {
            preview: (await firstValueFrom(api.previewConsumption(agreementId, body()))).data,
            previewing: false,
          });
        } catch (error) {
          patchState(store, { previewing: false, error: problemOf(error) });
        }
      },
      confirm: async (): Promise<ConsignmentOutcome<ConsignmentConsumptionResult>> => {
        const agreementId = store.agreementId();
        if (agreementId === null) {
          return { ok: false, problem: null, value: null };
        }
        patchState(store, { saving: true, error: null });
        const outcome = await attempt(
          async () => (await firstValueFrom(api.declareConsumption(agreementId, body()))).data,
        );
        patchState(store, {
          saving: false,
          result: outcome.value ?? store.result(),
          error: outcome.problem,
        });
        return outcome;
      },
      reset: (): void => patchState(store, INITIAL_CONSUMPTION),
    };
  }),
);

// --- Official register ---

export interface ConsignmentRegisterState {
  items: ConsignmentRegisterEntry[];
  meta: ConsignmentPageMeta | null;
  filters: ConsignmentRegisterFilters;
  loading: boolean;
  error: ConsignmentProblem | null;
}

/** Register of the goods held by third parties and for third parties (Art. 50 DL 331/93) with the INTRASTAT sections. */
export const ConsignmentRegisterStore = signalStore(
  withState<ConsignmentRegisterState>({
    items: [],
    meta: null,
    filters: {},
    loading: false,
    error: null,
  }),
  withComputed((store) => ({
    intrastatCount: computed(
      () => store.items().filter((entry) => entry.intrastat_section !== null).length,
    ),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (filters: ConsignmentRegisterFilters = store.filters()): Promise<void> => {
      patchState(store, { filters, loading: true, error: null });
      try {
        const page = await firstValueFrom(api.listRegister({ per_page: 25, ...filters }));
        patchState(store, { items: page.data, meta: page.meta ?? null, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    export: (format: 'csv' | 'pdf'): Promise<ConsignmentOutcome<Blob>> =>
      attempt(() => {
        const filters = { ...store.filters() };
        delete filters.page;
        delete filters.per_page;
        return firstValueFrom(api.exportRegister(filters, format));
      }),
  })),
);

// --- Valuation ---

export interface ConsignmentValuationState {
  valuation: ConsignmentValuation | null;
  loading: boolean;
  error: ConsignmentProblem | null;
}

/** Year end valuation: our stock at third parties belongs to the balance sheet, supplier stock at our premises is insurance value only. */
export const ConsignmentValuationStore = signalStore(
  withState<ConsignmentValuationState>({ valuation: null, loading: false, error: null }),
  withComputed((store) => ({
    balanceSheetLines: computed(() =>
      (store.valuation()?.lines ?? []).filter((line) => line.treatment === 'balance_sheet'),
    ),
    insuranceLines: computed(() =>
      (store.valuation()?.lines ?? []).filter((line) => line.treatment === 'insurance_only'),
    ),
  })),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          valuation: (await firstValueFrom(api.getValuation())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
  })),
);

// --- Min / max replenishment ---

export interface ConsignmentReplenishmentState {
  items: ConsignmentReplenishmentSuggestion[];
  loading: boolean;
  error: ConsignmentProblem | null;
}

/** Suggestions of the min / max thresholds with a one click restock (delivery note for our stock, purchase order for supplier stock). */
export const ConsignmentReplenishmentStore = signalStore(
  withState<ConsignmentReplenishmentState>({ items: [], loading: false, error: null }),
  withMethods((store, api = inject(ConsignmentStockApiService)) => ({
    load: async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, {
          items: (await firstValueFrom(api.listReplenishmentSuggestions())).data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: problemOf(error) });
      }
    },
    /** Restocks one suggestion; the row leaves the table once the document is created. */
    replenish: (
      suggestion: ConsignmentReplenishmentSuggestion,
      originWarehouseId: string | null,
    ): Promise<ConsignmentOutcome<ConsignmentReplenishResult>> =>
      attempt(async () => {
        const result = (
          await firstValueFrom(
            api.replenish(suggestion.agreement_id, {
              origin_warehouse_id: originWarehouseId,
              lines: [{ product_id: suggestion.product_id, quantity: suggestion.suggested_qty }],
            }),
          )
        ).data;
        patchState(store, {
          items: store
            .items()
            .filter(
              (row) =>
                !(
                  row.agreement_id === suggestion.agreement_id &&
                  row.product_id === suggestion.product_id
                ),
            ),
        });
        return result;
      }),
  })),
);

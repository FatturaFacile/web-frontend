import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  ElectronicsRepairApiService,
  ER_BOARD_COLUMNS,
  ErBillingDealer,
  ErBuyback,
  ErBuybackPayload,
  ErCompletePayload,
  ErCompleteResult,
  ErCredentials,
  ErDealer,
  ErDealerOrder,
  ErDealerOrderPayload,
  ErDealerPayload,
  ErDealerStatus,
  ErDeliverResult,
  ErFitPartPayload,
  ErIntakePayload,
  ErIntakeResult,
  ErLoaner,
  ErLoanerPayload,
  ErLookup,
  ErPublicQuote,
  ErPublicTicket,
  ErQuotePayload,
  ErReference,
  ErRmaClaim,
  ErRmaPayload,
  ErStats,
  ErTicket,
  ErTicketStatus,
  ErUnclaimed,
  ErVariant,
  ErVariantFilters,
  ErVariantPayload,
  ErWipeLog,
} from '@core';
import { downloadBlob } from '@shared';
import { attempt, ErOutcome, failureOf, toIsoMonth } from './electronics-repair.util';

export interface ErLookupState {
  reference: ErReference | null;
  loaners: ErLoaner[];
  dealers: ErDealer[];
  loaded: boolean;
}

/** Reference lists, the courtesy devices and the partner shops of the selects, loaded once and refreshed after a change. */
export const RepairLookupStore = signalStore(
  { providedIn: 'root' },
  withState<ErLookupState>({ reference: null, loaners: [], dealers: [], loaded: false }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const [reference, loaners, dealers] = await Promise.all([
          firstValueFrom(api.getReference()),
          firstValueFrom(api.listLoaners()),
          firstValueFrom(api.listDealers()),
        ]);
        patchState(store, {
          reference: reference.data,
          loaners: loaners.data,
          dealers: dealers.data,
          loaded: true,
        });
      } catch {
        patchState(store, { reference: null, loaners: [], dealers: [], loaded: false });
      }
    },
  })),
);

// --- Intake ---

export interface ErIntakeState {
  lookup: ErLookup | null;
  looking: boolean;
  submitting: boolean;
  result: ErIntakeResult | null;
  error: string | null;
}

/** The express walk-in intake: the IMEI lookup (Luhn, TAC model, part tiers) and the submission with the labels. */
export const RepairIntakeStore = signalStore(
  withState<ErIntakeState>({
    lookup: null,
    looking: false,
    submitting: false,
    result: null,
    error: null,
  }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => ({
    lookupImei: async (imei: string): Promise<void> => {
      patchState(store, { looking: true });
      try {
        patchState(store, { lookup: (await firstValueFrom(api.lookup(imei))).data, looking: false });
      } catch {
        patchState(store, { lookup: null, looking: false });
      }
    },
    submit: async (payload: ErIntakePayload): Promise<ErOutcome> => {
      patchState(store, { submitting: true, error: null });
      const outcome = await attempt(async () => {
        const result = (await firstValueFrom(api.createTicket(payload))).data;
        patchState(store, { result });
      });
      patchState(store, { submitting: false, error: outcome.errorKey });
      return outcome;
    },
    reset: (): void => {
      patchState(store, { lookup: null, result: null, error: null });
    },
  })),
);

// --- Technician board ---

export interface ErBoardState {
  columns: Record<ErTicketStatus, ErTicket[]>;
  stats: ErStats | null;
  detail: ErTicket | null;
  wipeLogs: ErWipeLog[];
  loading: boolean;
  error: string | null;
}

function emptyColumns(): Record<ErTicketStatus, ErTicket[]> {
  const columns = {} as Record<ErTicketStatus, ErTicket[]>;
  for (const status of ER_BOARD_COLUMNS) {
    columns[status] = [];
  }
  return columns;
}

/** The workshop kanban: tickets per column, the figures, the open ticket with its parts and the bench commands. */
export const RepairBoardStore = signalStore(
  withState<ErBoardState>({
    columns: emptyColumns(),
    stats: null,
    detail: null,
    wipeLogs: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => {
    const reload = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [board, stats] = await Promise.all([
          firstValueFrom(api.getBoard()),
          firstValueFrom(api.getStats()),
        ]);
        patchState(store, {
          columns: { ...emptyColumns(), ...board.data.columns },
          stats: stats.data,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };
    const refreshDetail = async (id: string): Promise<void> => {
      const ticket = (await firstValueFrom(api.getTicket(id))).data;
      patchState(store, { detail: ticket });
    };

    return {
      load: reload,
      open: async (id: string): Promise<void> => {
        try {
          const [ticket, logs] = await Promise.all([
            firstValueFrom(api.getTicket(id)),
            firstValueFrom(api.getWipeLogs(id)),
          ]);
          patchState(store, { detail: ticket.data, wipeLogs: logs.data });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      close: (): void => {
        patchState(store, { detail: null, wipeLogs: [] });
      },
      move: (id: string, status: ErTicketStatus): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.moveTicket(id, status));
          await reload();
        }),
      sendQuote: (id: string, payload: ErQuotePayload): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.sendQuote(id, payload));
          await reload();
        }),
      fitPart: (id: string, payload: ErFitPartPayload): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.fitPart(id, payload));
          await refreshDetail(id);
        }),
      flagDefective: (ticketId: string, partId: string, note: string | null): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.flagDefective(partId, note));
          await refreshDetail(ticketId);
        }),
      assignLoaner: (id: string, loanerId: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.assignLoaner(id, loanerId));
          await refreshDetail(id);
          await reload();
        }),
      returnLoaner: (id: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.returnLoaner(id));
          await refreshDetail(id);
          await reload();
        }),
      complete: async (
        id: string,
        payload: ErCompletePayload,
      ): Promise<ErOutcome & { result: ErCompleteResult | null }> => {
        let result: ErCompleteResult | null = null;
        const outcome = await attempt(async () => {
          result = (await firstValueFrom(api.completeTicket(id, payload))).data;
          await reload();
        });
        return { ...outcome, result };
      },
      deliver: async (
        id: string,
      ): Promise<ErOutcome & { result: ErDeliverResult | null }> => {
        let result: ErDeliverResult | null = null;
        const outcome = await attempt(async () => {
          result = (await firstValueFrom(api.deliverTicket(id))).data;
          patchState(store, { detail: result.ticket });
          await reload();
        });
        return { ...outcome, result };
      },
      reveal: async (id: string): Promise<ErOutcome & { credentials: ErCredentials | null }> => {
        let credentials: ErCredentials | null = null;
        const outcome = await attempt(async () => {
          credentials = (await firstValueFrom(api.revealCredentials(id))).data;
          patchState(store, { wipeLogs: (await firstValueFrom(api.getWipeLogs(id))).data });
        });
        return { ...outcome, credentials };
      },
    };
  }),
);

// --- Parts and RMA ---

export interface ErPartsState {
  variants: ErVariant[];
  claims: ErRmaClaim[];
  loading: boolean;
  error: string | null;
}

/** The catalogue of part variants by quality tier with the drawer stock, and the supplier RMA claims. */
export const RepairPartsStore = signalStore(
  withState<ErPartsState>({ variants: [], claims: [], loading: false, error: null }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => {
    const loadVariants = async (filters: ErVariantFilters = {}): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [variants, claims] = await Promise.all([
          firstValueFrom(api.listVariants({ per_page: 100, ...filters })),
          firstValueFrom(api.listClaims()),
        ]);
        patchState(store, { variants: variants.data, claims: claims.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load: loadVariants,
      saveVariant: (payload: ErVariantPayload, id?: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveVariant(payload, id));
          await loadVariants();
        }),
      adjustStock: (id: string, delta: number): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.adjustStock(id, delta));
          await loadVariants();
        }),
      updateClaim: (id: string, payload: ErRmaPayload): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.updateClaim(id, payload));
          await loadVariants();
        }),
    };
  }),
);

// --- Partner shops, loaners, unclaimed devices and buyback ---

export interface ErNetworkState {
  dealers: ErDealer[];
  orders: ErDealerOrder[];
  billing: ErBillingDealer[];
  billingMonth: string;
  loaners: ErLoaner[];
  unclaimed: ErUnclaimed[];
  buybacks: ErBuyback[];
  loading: boolean;
  error: string | null;
}

export const RepairNetworkStore = signalStore(
  withState<ErNetworkState>({
    dealers: [],
    orders: [],
    billing: [],
    billingMonth: toIsoMonth(),
    loaners: [],
    unclaimed: [],
    buybacks: [],
    loading: false,
    error: null,
  }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => {
    const load = async (): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const [dealers, orders, loaners, unclaimed, buybacks, billing] = await Promise.all([
          firstValueFrom(api.listDealers()),
          firstValueFrom(api.listDealerOrders()),
          firstValueFrom(api.listLoaners()),
          firstValueFrom(api.listUnclaimed()),
          firstValueFrom(api.listBuybacks()),
          firstValueFrom(api.getBilling(store.billingMonth())),
        ]);
        patchState(store, {
          dealers: dealers.data,
          orders: orders.data,
          loaners: loaners.data,
          unclaimed: unclaimed.data,
          buybacks: buybacks.data,
          billing: billing.data.dealers,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    };

    return {
      load,
      setBillingMonth: async (month: string): Promise<void> => {
        patchState(store, { billingMonth: month });
        try {
          patchState(store, { billing: (await firstValueFrom(api.getBilling(month))).data.dealers });
        } catch (error) {
          patchState(store, { error: failureOf(error).errorKey });
        }
      },
      saveDealer: (payload: ErDealerPayload, id?: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveDealer(payload, id));
          await load();
        }),
      deleteDealer: (id: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteDealer(id));
          await load();
        }),
      submitOrder: (dealerId: string, payload: ErDealerOrderPayload): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.submitDealerOrder(dealerId, payload));
          await load();
        }),
      setOrderStatus: (id: string, status: ErDealerStatus): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.setDealerOrderStatus(id, status));
          await load();
        }),
      closeBilling: (dealerId: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.closeBilling(dealerId, store.billingMonth()));
          await load();
        }),
      saveLoaner: (payload: ErLoanerPayload, id?: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.saveLoaner(payload, id));
          await load();
        }),
      deleteLoaner: (id: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.deleteLoaner(id));
          await load();
        }),
      runReminders: (): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.runReminders());
          await load();
        }),
      abandon: (ticketId: string): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.moveTicket(ticketId, 'abandoned'));
          await load();
        }),
      recordBuyback: (payload: ErBuybackPayload): Promise<ErOutcome> =>
        attempt(async () => {
          await firstValueFrom(api.recordBuyback(payload));
          await load();
        }),
      downloadDeed: (id: string, deedNumber: string): Promise<ErOutcome> =>
        attempt(async () => {
          downloadBlob(await firstValueFrom(api.downloadDeed(id)), `${deedNumber}.pdf`);
        }),
    };
  }),
);

// --- Public customer pages ---

export interface ErPublicState {
  ticket: ErPublicTicket | null;
  quote: ErPublicQuote | null;
  loading: boolean;
  error: string | null;
}

/** The tracking page behind the QR code and the 1-click quote approval: no sign-in, the token of the link is the only credential. */
export const RepairPublicStore = signalStore(
  withState<ErPublicState>({ ticket: null, quote: null, loading: false, error: null }),
  withMethods((store, api = inject(ElectronicsRepairApiService)) => ({
    load: async (token: string, quoteToken: string | null): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const ticket = (await firstValueFrom(api.getPublicTicket(token))).data;
        const quote = quoteToken === null ? null : (await firstValueFrom(api.getPublicQuote(quoteToken))).data;
        patchState(store, { ticket, quote, loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: failureOf(error).errorKey });
      }
    },
    answer: async (quoteToken: string, approve: boolean): Promise<ErOutcome> => {
      return attempt(async () => {
        patchState(store, { quote: (await firstValueFrom(api.answerPublicQuote(quoteToken, approve))).data });
      });
    },
  })),
);

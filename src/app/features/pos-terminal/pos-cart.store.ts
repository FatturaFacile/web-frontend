import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { PosOfflineDbService } from './pos-offline-db.service';
import {
  computeLine,
  computeTotals,
  quantityToDecimal,
  resolveUnitPrice,
  toScaled,
} from './pos-money';
import {
  PosCartLine,
  PosCartSnapshot,
  PosCustomer,
  PosDocumentType,
  PosLot,
  PosNewCustomer,
  PosOrderInput,
  PosPaymentInput,
  PosPriceList,
  PosProduct,
  PosSerial,
} from './pos-terminal.models';
import { newUuid } from './pos-util';

export interface PosCartState {
  clientUuid: string;
  lines: PosCartLine[];
  customer: PosCustomer | null;
  documentType: PosDocumentType;
  note: string;
  tableLabel: string;
  selectedKey: string | null;
  priceLists: PosPriceList[];
  defaultPriceListId: string | null;
  cashRounding: boolean;
}

const initialState = (): PosCartState => ({
  clientUuid: newUuid(),
  lines: [],
  customer: null,
  documentType: 'receipt',
  note: '',
  tableLabel: '',
  selectedKey: null,
  priceLists: [],
  defaultPriceListId: null,
  cashRounding: false,
});

export interface PosAddOptions {
  quantity?: string;
  barcode?: string | null;
  lot?: Pick<PosLot, 'id' | 'lot_number'> | null;
  serial?: Pick<PosSerial, 'id' | 'serial_number'> | null;
}

/** The price list that applies: the one of the customer, else the default of the terminal, else the flagged default. */
export function effectivePriceList(
  lists: readonly PosPriceList[],
  customer: PosCustomer | null,
  defaultId: string | null,
): PosPriceList | null {
  const byId = (id: string | null) =>
    id === null ? undefined : lists.find((list) => list.id === id);
  return (
    byId(customer?.price_list_id ?? null) ??
    byId(defaultId) ??
    lists.find((list) => list.is_default) ??
    null
  );
}

/**
 * State of the sale in progress: lines with tier pricing, customer, document type and totals. Every total is computed
 * locally with integer-cents arithmetic (`pos-money`), mirroring the contract of the server (which recomputes them).
 * Provided at the terminal page, so each terminal window owns one cart.
 */
export const PosCartStore = signalStore(
  withState<PosCartState>(initialState()),
  withComputed((state) => {
    const priceList = computed(() =>
      effectivePriceList(state.priceLists(), state.customer(), state.defaultPriceListId()),
    );
    const totals = computed(() => computeTotals(state.lines(), state.cashRounding()));
    return {
      priceList,
      totals,
      isEmpty: computed(() => state.lines().length === 0),
      lineAmounts: computed(
        () => new Map(state.lines().map((line) => [line.key, computeLine(line)] as const)),
      ),
      selectedLine: computed(
        () => state.lines().find((line) => line.key === state.selectedKey()) ?? null,
      ),
    };
  }),
  withMethods((store, db = inject(PosOfflineDbService)) => {
    /** Re-resolves the tier price of the lines whose price was not typed by the cashier. */
    const repriced = (lines: PosCartLine[], list: PosPriceList | null): PosCartLine[] =>
      lines.map((line) => {
        const product = db.productById(line.product_id);
        if (line.price_overridden || !product) {
          return line;
        }
        return { ...line, unit_price_net: resolveUnitPrice(product, line.quantity, list) };
      });

    const patchLine = (key: string, change: Partial<PosCartLine>): void => {
      patchState(store, (state) => ({
        lines: state.lines.map((line) => (line.key === key ? { ...line, ...change } : line)),
      }));
    };

    const reprice = (): void => {
      patchState(store, (state) => ({ lines: repriced(state.lines, store.priceList()) }));
    };

    const removeLine = (key: string): void => {
      patchState(store, (state) => ({
        lines: state.lines.filter((line) => line.key !== key),
        selectedKey: state.selectedKey === key ? null : state.selectedKey,
      }));
    };

    return {
      /** Sets the price lists, the default one of the terminal and whether the Swiss cash rounding applies. */
      configure(config: {
        priceLists: PosPriceList[];
        defaultPriceListId: string | null;
        cashRounding: boolean;
      }): void {
        patchState(store, config);
        reprice();
      },

      /**
       * Adds a product (merging into the line of the same product when it is not lot/serial tracked) and returns the
       * key of the line.
       */
      addProduct(product: PosProduct, options: PosAddOptions = {}): string {
        const quantityToAdd = options.quantity ?? '1';
        const lotOrSerialId = options.lot?.id ?? options.serial?.id ?? null;
        const label = options.lot?.lot_number ?? options.serial?.serial_number ?? null;

        const existing = store
          .lines()
          .find(
            (line) =>
              line.product_id === product.id &&
              !line.price_overridden &&
              line.lot_or_serial_id === lotOrSerialId &&
              product.tracking_type !== 'serial',
          );

        if (existing) {
          const quantity = quantityToDecimal(
            toScaled(existing.quantity, 4) + toScaled(quantityToAdd, 4),
          );
          patchLine(existing.key, {
            quantity,
            barcode_scanned: options.barcode ?? existing.barcode_scanned,
          });
          reprice();
          patchState(store, { selectedKey: existing.key });
          return existing.key;
        }

        const line: PosCartLine = {
          key: newUuid(),
          product_id: product.id,
          sku: product.sku,
          name: product.name,
          barcode_scanned: options.barcode ?? null,
          quantity: quantityToAdd,
          unit_price_net: resolveUnitPrice(product, quantityToAdd, store.priceList()),
          price_overridden: false,
          discount_percent: '0',
          vat_rate: product.vat_rate,
          vat_rate_id: product.vat_rate_id,
          tracking_type: product.tracking_type,
          lot_or_serial_id: lotOrSerialId,
          lot_label: label,
          uom: product.uom,
        };
        patchState(store, (state) => ({ lines: [...state.lines, line], selectedKey: line.key }));
        return line.key;
      },

      /** Sets the quantity of a line (zero or less removes it); the tier price follows the quantity. */
      setQuantity(key: string, quantity: string): void {
        if (toScaled(quantity, 4) <= 0) {
          removeLine(key);
          return;
        }
        patchLine(key, { quantity });
        reprice();
      },

      setDiscount(key: string, percent: string): void {
        const clamped = Math.min(10000, Math.max(0, toScaled(percent, 2)));
        patchLine(key, { discount_percent: quantityToDecimal(clamped * 100) });
      },

      /** Types a price over the list price of the line. */
      overridePrice(key: string, price: string): void {
        patchLine(key, { unit_price_net: price, price_overridden: true });
      },

      resetPrice(key: string): void {
        patchLine(key, { price_overridden: false });
        reprice();
      },

      removeLine,

      select(key: string | null): void {
        patchState(store, { selectedKey: key });
      },

      setCustomer(customer: PosCustomer | null): void {
        patchState(store, { customer });
        reprice();
      },

      setDocumentType(documentType: PosDocumentType): void {
        patchState(store, { documentType });
      },

      setNote(note: string): void {
        patchState(store, { note });
      },

      setTableLabel(tableLabel: string): void {
        patchState(store, { tableLabel });
      },

      /** The cart as a plain object (parking and the persisted draft). */
      snapshot(): PosCartSnapshot {
        return {
          client_offline_uuid: store.clientUuid(),
          lines: store.lines(),
          customer: store.customer(),
          document_type: store.documentType(),
          note: store.note(),
          table_label: store.tableLabel(),
        };
      },

      /** Loads a parked or draft cart, keeping its `client_offline_uuid` (resuming completes the same order). */
      restore(snapshot: PosCartSnapshot): void {
        patchState(store, {
          clientUuid: snapshot.client_offline_uuid,
          lines: snapshot.lines,
          customer: snapshot.customer,
          documentType: snapshot.document_type,
          note: snapshot.note,
          tableLabel: snapshot.table_label,
          selectedKey: null,
        });
        reprice();
      },

      /** Empties the cart and starts a new order identity (new `client_offline_uuid`). */
      clear(): void {
        patchState(store, {
          clientUuid: newUuid(),
          lines: [],
          customer: null,
          documentType: 'receipt',
          note: '',
          tableLabel: '',
          selectedKey: null,
        });
      },

      /** The order payload of the contract (`complete`, `park` and each element of `sync`). */
      toOrderInput(
        sessionId: string,
        payments: PosPaymentInput[],
        issuedAt: string = new Date().toISOString(),
      ): PosOrderInput {
        const customer = store.customer();
        const pending = customer?.pending === true;
        const newCustomer: PosNewCustomer | null =
          pending && customer?.new_customer
            ? { ...customer.new_customer, client_uuid: customer.id }
            : null;

        return {
          client_offline_uuid: store.clientUuid(),
          pos_session_id: sessionId,
          customer_id: customer && !pending ? customer.id : null,
          new_customer: newCustomer,
          price_list_id: store.priceList()?.id ?? null,
          document_type: store.documentType(),
          issued_at: issuedAt,
          note: store.note() === '' ? null : store.note(),
          table_label: store.tableLabel() === '' ? null : store.tableLabel(),
          lines: store.lines().map((line) => ({
            product_id: line.product_id,
            lot_or_serial_id: line.lot_or_serial_id,
            description: line.name,
            barcode_scanned: line.barcode_scanned,
            quantity: line.quantity,
            unit_price_net: line.unit_price_net,
            discount_percent: line.discount_percent,
            vat_rate_id: line.vat_rate_id,
          })),
          payments,
        };
      },
    };
  }),
);

export type PosCartStoreInstance = InstanceType<typeof PosCartStore>;

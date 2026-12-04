import { inject, InjectionToken, Service, signal } from '@angular/core';
import { centsToDecimal, computeLine, PosCartTotals } from './pos-money';
import { PosCartLine, PosTenderType } from './pos-terminal.models';

export const POS_DISPLAY_CHANNEL_NAME = 'ff-pos-customer-display';

/** Route of the customer-facing second screen. */
export const POS_CUSTOMER_DISPLAY_ROUTE = '/pos/customer-display';

export interface PosDisplayLine {
  name: string;
  quantity: string;
  unit_price_net: string;
  discount_percent: string;
  total_gross: string;
}

export interface PosDisplayTotals {
  subtotal_net: string;
  vat: string;
  gross: string;
  /** The amount to pay (rounded to 0.05 for Swiss cash). */
  payable: string;
  rounding: string;
}

/** What the terminal tells the customer screen. It carries amounts and ids only: the display translates its own labels. */
export type PosDisplayMessage =
  | { type: 'hello' }
  | { type: 'idle' }
  | {
      type: 'cart';
      currency: string;
      lines: PosDisplayLine[];
      totals: PosDisplayTotals;
      customer_name: string | null;
      discount_total: string;
      last_added: string | null;
    }
  | {
      type: 'payment';
      currency: string;
      method: PosTenderType | 'qr_bill';
      amount: string;
      remaining: string;
      /** Link of the QR-Bill or TWINT code the customer scans. */
      qr_url: string | null;
    }
  | {
      type: 'thanks';
      currency: string;
      total: string;
      change: string;
      qr_bill_url: string | null;
    };

const MESSAGE_TYPES = ['hello', 'idle', 'cart', 'payment', 'thanks'];

export function isDisplayMessage(data: unknown): data is PosDisplayMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    typeof (data as { type?: unknown }).type === 'string' &&
    MESSAGE_TYPES.includes((data as { type: string }).type)
  );
}

/** The cart message: the lines with their gross totals, the running total and the discounts given. */
export function buildCartMessage(
  lines: readonly PosCartLine[],
  totals: PosCartTotals,
  currency: string,
  customerName: string | null,
  lastAddedKey: string | null = null,
): PosDisplayMessage {
  let discountCents = 0;
  const displayLines = lines.map((line) => {
    const amounts = computeLine(line);
    const full = computeLine({ ...line, discount_percent: '0' });
    discountCents += full.net_cents - amounts.net_cents;
    return {
      name: line.name,
      quantity: line.quantity,
      unit_price_net: line.unit_price_net,
      discount_percent: line.discount_percent,
      total_gross: centsToDecimal(amounts.gross_cents),
    };
  });

  const lastAdded = lines.find((line) => line.key === lastAddedKey);

  return {
    type: 'cart',
    currency,
    lines: displayLines,
    totals: {
      subtotal_net: centsToDecimal(totals.subtotal_net_cents),
      vat: centsToDecimal(totals.total_vat_cents),
      gross: centsToDecimal(totals.total_gross_cents),
      payable: centsToDecimal(totals.payable_cents),
      rounding: centsToDecimal(totals.rounding_cents),
    },
    customer_name: customerName,
    discount_total: centsToDecimal(discountCents),
    last_added: lastAdded?.name ?? null,
  };
}

/** The minimal part of `BroadcastChannel` the POS uses (so the specs can plug an in-memory channel). */
export interface PosChannelLike {
  postMessage(message: unknown): void;
  close(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}

export const POS_BROADCAST_FACTORY = new InjectionToken<(name: string) => PosChannelLike | null>(
  'POS_BROADCAST_FACTORY',
  {
    providedIn: 'root',
    factory: () => (name: string) =>
      typeof BroadcastChannel === 'undefined'
        ? null
        : (new BroadcastChannel(name) as PosChannelLike),
  },
);

/**
 * Real-time link between the terminal and the customer screen through a `BroadcastChannel` (same origin, no server).
 * The terminal publishes; the display listens and, when it opens, asks (`hello`) for the current state, which the
 * terminal answers with the last message it published.
 */
@Service()
export class PosCustomerDisplayChannel {
  private readonly factory = inject(POS_BROADCAST_FACTORY);

  /** The last message received (what the display shows). */
  readonly received = signal<PosDisplayMessage>({ type: 'idle' });

  private channel: PosChannelLike | null = null;
  private latest: PosDisplayMessage = { type: 'idle' };

  /** Opens the channel (idempotent). The terminal passes `answerHello = true` to resend the state to a new display. */
  connect(answerHello: boolean): void {
    if (this.channel) {
      return;
    }
    this.channel = this.factory(POS_DISPLAY_CHANNEL_NAME);
    if (!this.channel) {
      return;
    }
    this.channel.onmessage = (event) => {
      if (!isDisplayMessage(event.data)) {
        return;
      }
      if (event.data.type === 'hello') {
        if (answerHello) {
          this.channel?.postMessage(this.latest);
        }
        return;
      }
      this.received.set(event.data);
    };
  }

  /** Terminal side: sends a message and remembers it for a display that opens later. */
  publish(message: PosDisplayMessage): void {
    this.latest = message;
    this.channel?.postMessage(message);
  }

  /** Display side: asks the terminal for the current state. */
  requestState(): void {
    this.channel?.postMessage({ type: 'hello' } satisfies PosDisplayMessage);
  }

  disconnect(): void {
    if (this.channel) {
      this.channel.onmessage = null;
      this.channel.close();
      this.channel = null;
    }
  }
}

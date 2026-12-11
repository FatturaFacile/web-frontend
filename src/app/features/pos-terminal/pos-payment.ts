import { centsToDecimal, roundCashCents, toCents, toScaled } from './pos-money';
import { PosPaymentInput, PosTenderType } from './pos-terminal.models';

/** A tender typed into the split payment modal. */
export interface PosPaymentEntry {
  id: string;
  tender_type: PosTenderType;
  /**
   * Cents. For a non-cash tender: the value applied to the order. For cash: the banknotes handed over (the change is
   * derived from the sum of all the cash entries).
   */
  amount_cents: number;
  gift_card_code?: string | null;
  loyalty_points?: number | null;
  terminal_transaction_ref?: string | null;
  /** The code could not be checked online: the server validates the balance when the order is synced. */
  unverified?: boolean;
}

export interface PosPaymentSummary {
  gross_cents: number;
  non_cash_cents: number;
  cash_tendered_cents: number;
  /** Cash still due after the other tenders, rounded to 0.05 when the cash rounding applies. */
  cash_due_cents: number;
  cash_applied_cents: number;
  change_cents: number;
  /** Rounding added to the cash part (negative when rounded down). */
  adjustment_cents: number;
  /** What the customer has to pay in total (gross plus the cash rounding adjustment). */
  payable_cents: number;
  paid_cents: number;
  remaining_cents: number;
  /** Non-cash tenders exceed the amount due: they cannot be given back as change. */
  overpaid: boolean;
  settled: boolean;
}

/**
 * Live balance of a split or mixed payment. The Swiss 0.05 rounding only touches the cash part: what is left after
 * the cards, TWINT, gift cards, points and customer account is rounded when there is cash in the payment.
 */
export function summarizePayments(
  grossCents: number,
  entries: readonly PosPaymentEntry[],
  cashRounding: boolean,
): PosPaymentSummary {
  const nonCash = entries
    .filter((entry) => entry.tender_type !== 'cash')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);
  const tendered = entries
    .filter((entry) => entry.tender_type === 'cash')
    .reduce((sum, entry) => sum + entry.amount_cents, 0);

  const dueAfterNonCash = Math.max(0, grossCents - nonCash);
  const hasCash = tendered > 0;
  const cashDue = hasCash && cashRounding ? roundCashCents(dueAfterNonCash) : dueAfterNonCash;
  const cashApplied = Math.min(tendered, cashDue);
  const payable = nonCash + (hasCash ? cashDue : dueAfterNonCash);
  const paid = nonCash + cashApplied;
  const remaining = Math.max(0, payable - paid);
  const overpaid = nonCash > grossCents;

  return {
    gross_cents: grossCents,
    non_cash_cents: nonCash,
    cash_tendered_cents: tendered,
    cash_due_cents: cashDue,
    cash_applied_cents: cashApplied,
    change_cents: tendered - cashApplied,
    adjustment_cents: hasCash ? cashDue - dueAfterNonCash : 0,
    payable_cents: payable,
    paid_cents: paid,
    remaining_cents: remaining,
    overpaid,
    settled: remaining === 0 && !overpaid,
  };
}

/** The amount a quick "exact" cash button hands over: the remaining balance, rounded to 0.05 when it applies. */
export function exactCashCents(remainingCents: number, cashRounding: boolean): number {
  return cashRounding ? roundCashCents(remainingCents) : remainingCents;
}

/** The `payments[]` of the contract: the non-cash tenders as typed and one merged cash payment (applied + tendered). */
export function buildPayments(
  summary: PosPaymentSummary,
  entries: readonly PosPaymentEntry[],
): PosPaymentInput[] {
  const payments: PosPaymentInput[] = [];

  for (const entry of entries) {
    if (entry.tender_type === 'cash') {
      continue;
    }
    const payment: PosPaymentInput = {
      tender_type: entry.tender_type,
      amount: centsToDecimal(entry.amount_cents),
    };
    if (entry.terminal_transaction_ref) {
      payment.terminal_transaction_ref = entry.terminal_transaction_ref;
    }
    if (entry.tender_type === 'gift_card') {
      payment.gift_card_code = entry.gift_card_code ?? null;
    }
    if (entry.tender_type === 'loyalty_points') {
      payment.loyalty_points_redeemed = entry.loyalty_points ?? 0;
    }
    payments.push(payment);
  }

  if (summary.cash_tendered_cents > 0) {
    payments.push({
      tender_type: 'cash',
      amount: centsToDecimal(summary.cash_applied_cents),
      cash_tendered: centsToDecimal(summary.cash_tendered_cents),
    });
  }

  return payments;
}

/** Currency value of loyalty points (`point_value` is the value of one point). */
export function loyaltyValueCents(points: number, pointValue: string): number {
  return Math.round((points * toScaled(pointValue, 4)) / 100);
}

/** Whole points needed to cover an amount (rounded up). */
export function pointsForCents(cents: number, pointValue: string): number {
  const perPoint = toScaled(pointValue, 4) / 100;
  return perPoint > 0 ? Math.ceil(cents / perPoint) : 0;
}

/**
 * Cash buttons for an amount due: the exact amount, then the next banknotes (denominations of 5 and more) that cover
 * it, then the next round hundred when no banknote does.
 */
export function quickCashSuggestions(dueCents: number, denominations: readonly string[]): number[] {
  if (dueCents <= 0) {
    return [];
  }
  const notes = denominations
    .map((value) => toCents(value))
    .filter((cents) => cents >= 500)
    .sort((a, b) => a - b);

  const suggestions = new Set<number>([dueCents]);
  for (const note of notes) {
    if (note >= dueCents) {
      suggestions.add(note);
    }
    if (suggestions.size >= 4) {
      break;
    }
  }
  if (suggestions.size < 2 || dueCents > (notes[notes.length - 1] ?? 0)) {
    suggestions.add(Math.ceil(dueCents / 10000) * 10000);
  }

  return [...suggestions]
    .filter((cents) => cents >= dueCents && cents > 0)
    .sort((a, b) => a - b)
    .slice(0, 5);
}

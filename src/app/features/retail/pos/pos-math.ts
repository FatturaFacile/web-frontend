import { RetailPaymentMethod } from '@core';

/** A payment entered at the till: the amount tendered with one method (a cash amount may exceed what is due). */
export interface TenderLine {
  method: RetailPaymentMethod;
  amount: number;
  reference?: string | null;
}

/** A line of the active cart. Price and VAT come from the catalogue; `unitPrice` is net of VAT. */
export interface CartLine {
  key: number;
  productId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  /** Percentage taken off this line by the cashier (0-100). */
  discountPercent: number;
}

export interface CartTotals {
  net: number;
  tax: number;
  gross: number;
  discount: number;
}

/** Money is handled in cents so sums never drift. */
export const toCents = (value: number | string): number => Math.round(Number(value) * 100);

export const fromCents = (cents: number): number => cents / 100;

export function tenderedCents(payments: readonly TenderLine[]): number {
  return payments.reduce((sum, payment) => sum + toCents(payment.amount), 0);
}

export function cashCents(payments: readonly TenderLine[]): number {
  return payments.filter((payment) => payment.method === 'cash').reduce((sum, payment) => sum + toCents(payment.amount), 0);
}

/** Cents still to be paid once the payments entered so far are subtracted from the total. */
export function remainingCents(totalCents: number, payments: readonly TenderLine[]): number {
  return Math.max(0, totalCents - tenderedCents(payments));
}

/** Change handed back: only cash can exceed the amount due. */
export function changeDueCents(totalCents: number, payments: readonly TenderLine[]): number {
  return Math.min(cashCents(payments), Math.max(0, tenderedCents(payments) - totalCents));
}

/**
 * The sale can be settled when the total is covered and the non-cash methods alone do not exceed it (the server refuses
 * a card or voucher amount above what is due).
 */
export function canSettle(totalCents: number, payments: readonly TenderLine[]): boolean {
  if (totalCents <= 0 || payments.length === 0) {
    return false;
  }

  const nonCash = tenderedCents(payments) - cashCents(payments);

  return tenderedCents(payments) >= totalCents && nonCash <= totalCents;
}

/**
 * Amount a new tender line gets by default: what is still due. A non-cash amount is never above what is due; cash may
 * be (the cashier types what the customer hands over).
 */
export function defaultTenderAmount(totalCents: number, payments: readonly TenderLine[], method: RetailPaymentMethod, requested?: number | null): number {
  const due = remainingCents(totalCents, payments);
  const wanted = requested !== undefined && requested !== null && requested > 0 ? toCents(requested) : due;

  return fromCents(method === 'cash' ? wanted : Math.min(wanted, due));
}

const BANKNOTES_CENTS = [500, 1000, 2000, 5000, 10000, 20000];

/** Quick-cash buttons: the exact amount, then the smallest banknotes that cover it (at most four buttons). */
export function quickCashAmounts(dueCents: number): number[] {
  if (dueCents <= 0) {
    return [];
  }

  const options = new Set<number>([dueCents]);

  for (const note of BANKNOTES_CENTS) {
    const rounded = Math.ceil(dueCents / note) * note;

    if (rounded > dueCents) {
      options.add(rounded);
    }
  }

  return [...options].sort((a, b) => a - b).slice(0, 4).map(fromCents);
}

/** Totals of a cart, estimated on the till (the server recomputes them and applies the promotions). */
export function cartTotals(lines: readonly CartLine[]): CartTotals {
  let net = 0;
  let tax = 0;
  let discount = 0;

  for (const line of lines) {
    const gross = toCents(line.unitPrice) * line.quantity;
    const off = Math.round((gross * line.discountPercent) / 100);
    const lineNet = gross - off;

    net += lineNet;
    tax += Math.round((lineNet * line.taxRate) / 100);
    discount += off;
  }

  return { net: fromCents(net), tax: fromCents(tax), gross: fromCents(net + tax), discount: fromCents(discount) };
}

/** VAT summary by rate of a cart, for the receipt and the live totals. */
export function vatSummary(lines: readonly CartLine[]): { rate: number; net: number; tax: number }[] {
  const byRate = new Map<number, { net: number; tax: number }>();

  for (const line of lines) {
    const gross = toCents(line.unitPrice) * line.quantity;
    const lineNet = gross - Math.round((gross * line.discountPercent) / 100);
    const entry = byRate.get(line.taxRate) ?? { net: 0, tax: 0 };

    entry.net += lineNet;
    entry.tax += Math.round((lineNet * line.taxRate) / 100);
    byRate.set(line.taxRate, entry);
  }

  return [...byRate.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, { net, tax }]) => ({ rate, net: fromCents(net), tax: fromCents(tax) }));
}

/** Identifier the till gives to a sale so a retry never registers it twice. */
export function newClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);

    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

/** Number printed on the receipt of a sale made offline, until the server gives the official one. */
export function offlineReceiptNumber(prefix: string | null, sequence: number): string {
  return `${prefix ?? 'OFF'}-${String(sequence).padStart(5, '0')}`;
}

/** Banknotes and coins counted at closing, largest first. */
export const DENOMINATIONS = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05];

/** Cash in the drawer from the number of banknotes and coins of each denomination. */
export function countedCash(counts: Readonly<Record<string, number>>): number {
  return fromCents(DENOMINATIONS.reduce((sum, denomination) => sum + toCents(denomination) * Math.max(0, Math.floor(counts[String(denomination)] ?? 0)), 0));
}

/** Cash variance at closing: counted minus expected (negative means cash is missing). */
export function cashVariance(countedAmount: number, expectedAmount: number | string): number {
  return fromCents(toCents(countedAmount) - toCents(expectedAmount));
}

/** CSV of a report (X reading or Z closure) for the export button: one row per figure. */
export function reportToCsv(rows: readonly (readonly [string, string | number])[]): string {
  const escape = (value: string | number): string => `"${String(value).replace(/"/g, '""')}"`;

  return rows.map(([label, value]) => `${escape(label)};${escape(value)}`).join('\n');
}

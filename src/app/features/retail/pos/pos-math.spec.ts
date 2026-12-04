import { describe, expect, it } from 'vitest';
import {
  canSettle,
  cartTotals,
  cashVariance,
  changeDueCents,
  countedCash,
  defaultTenderAmount,
  newClientUuid,
  offlineReceiptNumber,
  quickCashAmounts,
  remainingCents,
  reportToCsv,
  TenderLine,
  toCents,
  vatSummary,
} from './pos-math';

const line = (overrides = {}) => ({ key: 1, productId: 'p', description: 'Widget', quantity: 2, unitPrice: 10, taxRate: 22, discountPercent: 0, ...overrides });

describe('pos-math', () => {
  it('computes cart totals with line discounts and VAT', () => {
    const totals = cartTotals([line(), line({ key: 2, unitPrice: 30, taxRate: 4, quantity: 1, discountPercent: 10 })]);

    expect(totals.net).toBe(47);
    expect(totals.tax).toBe(5.48);
    expect(totals.gross).toBe(52.48);
    expect(totals.discount).toBe(3);
  });

  it('summarises VAT by rate', () => {
    expect(vatSummary([line(), line({ key: 2 }), line({ key: 3, taxRate: 4 })])).toEqual([
      { rate: 4, net: 20, tax: 0.8 },
      { rate: 22, net: 40, tax: 8.8 },
    ]);
  });

  it('splits a payment over several methods and gives the change back in cash', () => {
    const total = toCents(12.2);
    const payments: TenderLine[] = [
      { method: 'gift_card', amount: 5, reference: 'GC' },
      { method: 'cash', amount: 10 },
    ];

    expect(remainingCents(total, payments.slice(0, 1))).toBe(720);
    expect(changeDueCents(total, payments)).toBe(280);
    expect(canSettle(total, payments)).toBe(true);
  });

  it('refuses a card amount above the total and an uncovered total', () => {
    const total = toCents(10);

    expect(canSettle(total, [{ method: 'card', amount: 12 }])).toBe(false);
    expect(canSettle(total, [{ method: 'cash', amount: 5 }])).toBe(false);
    expect(canSettle(total, [])).toBe(false);
  });

  it('defaults a non-cash tender to what is due and lets cash exceed it', () => {
    const total = toCents(10);

    expect(defaultTenderAmount(total, [], 'card')).toBe(10);
    expect(defaultTenderAmount(total, [], 'card', 50)).toBe(10);
    expect(defaultTenderAmount(total, [], 'cash', 50)).toBe(50);
  });

  it('offers the exact amount and the next banknotes as quick cash', () => {
    expect(quickCashAmounts(toCents(12.2))).toEqual([12.2, 15, 20, 50]);
    expect(quickCashAmounts(0)).toEqual([]);
  });

  it('counts the cash by denomination and computes the variance', () => {
    const counted = countedCash({ '50': 2, '10': 3, '0.5': 1 });

    expect(counted).toBe(130.5);
    expect(cashVariance(counted, '131.00')).toBe(-0.5);
  });

  it('builds client uuids, offline receipt numbers and CSV rows', () => {
    expect(newClientUuid()).toMatch(/^[0-9a-f-]{36}$/);
    expect(offlineReceiptNumber('MI', 7)).toBe('MI-00007');
    expect(offlineReceiptNumber(null, 12)).toBe('OFF-00012');
    expect(reportToCsv([['Total "x"', 5]])).toBe('"Total ""x""";"5"');
  });
});

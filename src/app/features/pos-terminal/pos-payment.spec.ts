import { describe, expect, it } from 'vitest';
import {
  buildPayments,
  exactCashCents,
  loyaltyValueCents,
  PosPaymentEntry,
  pointsForCents,
  quickCashSuggestions,
  summarizePayments,
} from './pos-payment';
import { defaultDenominations } from './pos-util';

const entry = (
  tender_type: PosPaymentEntry['tender_type'],
  amount_cents: number,
  extra: Partial<PosPaymentEntry> = {},
): PosPaymentEntry => ({
  id: `${tender_type}-${amount_cents}`,
  tender_type,
  amount_cents,
  ...extra,
});

describe('summarizePayments', () => {
  it('shows the full balance before any tender and settles with exact cash', () => {
    expect(summarizePayments(1220, [], false)).toMatchObject({
      remaining_cents: 1220,
      settled: false,
      payable_cents: 1220,
    });
    expect(summarizePayments(1220, [entry('cash', 1220)], false)).toMatchObject({
      remaining_cents: 0,
      settled: true,
      change_cents: 0,
    });
  });

  it('computes the change instantly when more cash is handed over', () => {
    const summary = summarizePayments(1220, [entry('cash', 2000)], false);
    expect(summary).toMatchObject({
      cash_applied_cents: 1220,
      change_cents: 780,
      remaining_cents: 0,
      settled: true,
    });
  });

  it('keeps a live remaining balance across mixed tenders', () => {
    const summary = summarizePayments(
      5000,
      [entry('card_eft', 2000), entry('twint', 1500), entry('cash', 1000)],
      false,
    );
    expect(summary).toMatchObject({
      non_cash_cents: 3500,
      paid_cents: 4500,
      remaining_cents: 500,
      settled: false,
    });

    const settled = summarizePayments(
      5000,
      [entry('card_eft', 2000), entry('twint', 1500), entry('cash', 1500)],
      false,
    );
    expect(settled).toMatchObject({ remaining_cents: 0, settled: true });
  });

  it('rounds only the cash part to 0.05 for Swiss terminals', () => {
    const summary = summarizePayments(1002, [entry('cash', 1000)], true);
    expect(summary).toMatchObject({
      cash_due_cents: 1000,
      adjustment_cents: -2,
      payable_cents: 1000,
      remaining_cents: 0,
      settled: true,
    });

    const up = summarizePayments(1003, [entry('cash', 2000)], true);
    expect(up).toMatchObject({ cash_due_cents: 1005, adjustment_cents: 2, change_cents: 995 });

    const card = summarizePayments(1002, [entry('card_eft', 1002)], true);
    expect(card).toMatchObject({ adjustment_cents: 0, payable_cents: 1002, settled: true });
  });

  it('rounds the cash balance that is left after a card payment', () => {
    const summary = summarizePayments(1002, [entry('card_eft', 502), entry('cash', 500)], true);
    expect(summary).toMatchObject({ cash_due_cents: 500, remaining_cents: 0, settled: true });
  });

  it('refuses non-cash tenders above the amount due', () => {
    const summary = summarizePayments(1000, [entry('card_eft', 1500)], false);
    expect(summary.overpaid).toBe(true);
    expect(summary.settled).toBe(false);
  });

  it('settles a free order without tenders', () => {
    expect(summarizePayments(0, [], false).settled).toBe(true);
  });

  it('rounds the exact cash button for Swiss terminals', () => {
    expect(exactCashCents(1003, true)).toBe(1005);
    expect(exactCashCents(1003, false)).toBe(1003);
  });
});

describe('buildPayments', () => {
  it('merges the cash entries into one payment with the applied amount and the tendered cash', () => {
    const entries = [
      entry('card_eft', 2000, { terminal_transaction_ref: 'TX-1' }),
      entry('cash', 1000),
      entry('cash', 1000),
      entry('gift_card', 500, { gift_card_code: 'GC-9', unverified: true }),
      entry('loyalty_points', 300, { loyalty_points: 300 }),
    ];
    const summary = summarizePayments(4000, entries, false);

    expect(buildPayments(summary, entries)).toEqual([
      { tender_type: 'card_eft', amount: '20.00', terminal_transaction_ref: 'TX-1' },
      { tender_type: 'gift_card', amount: '5.00', gift_card_code: 'GC-9' },
      { tender_type: 'loyalty_points', amount: '3.00', loyalty_points_redeemed: 300 },
      { tender_type: 'cash', amount: '12.00', cash_tendered: '20.00' },
    ]);
  });

  it('omits the cash payment when nothing was handed over', () => {
    const entries = [entry('twint', 1000)];
    expect(buildPayments(summarizePayments(1000, entries, false), entries)).toEqual([
      { tender_type: 'twint', amount: '10.00' },
    ]);
  });
});

describe('loyalty and quick cash helpers', () => {
  it('converts points to money and back', () => {
    expect(loyaltyValueCents(250, '0.0100')).toBe(250);
    expect(loyaltyValueCents(100, '0.0500')).toBe(500);
    expect(pointsForCents(500, '0.0500')).toBe(100);
    expect(pointsForCents(501, '0.0500')).toBe(101);
    expect(pointsForCents(500, '0')).toBe(0);
  });

  it('suggests the exact amount and the banknotes that cover it', () => {
    expect(quickCashSuggestions(1220, defaultDenominations('CH'))).toEqual([
      1220, 2000, 5000, 10000,
    ]);
    expect(quickCashSuggestions(23050, defaultDenominations('IT'))).toEqual([23050, 30000]);
    expect(quickCashSuggestions(0, defaultDenominations('CH'))).toEqual([]);
  });
});

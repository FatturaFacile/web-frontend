import { describe, expect, it } from 'vitest';
import { computeTotals } from './pos-money';
import { summarizePayments } from './pos-payment';
import {
  blindSession,
  buildClosePayload,
  canStartClosing,
  denominationsPayload,
  denominationTotalCents,
  localXReport,
  toLocalOrder,
  varianceKind,
} from './pos-session.logic';
import { makeLocalOrder, makeOrderInput, makeSession } from './pos-test-fixtures';

describe('denomination counter', () => {
  const counts = { '50.00': 3, '20.00': 1, '0.05': 4, '10.00': 0 };

  it('totals the counted notes and coins exactly', () => {
    expect(denominationTotalCents(counts)).toBe(15000 + 2000 + 20);
    expect(denominationTotalCents({})).toBe(0);
    expect(denominationTotalCents({ '0.10': 3 })).toBe(30);
  });

  it('lists only the counted values, largest first', () => {
    expect(denominationsPayload(counts)).toEqual([
      { value: '50.00', count: 3 },
      { value: '20.00', count: 1 },
      { value: '0.05', count: 4 },
    ]);
  });
});

describe('blind closure', () => {
  it('sends only the counted cash (never an expected amount) with the denominations and the notes', () => {
    const payload = buildClosePayload({ '100.00': 2, '0.50': 3 }, null, '  drawer ok ');
    expect(payload).toEqual({
      counted_closing_cash: '201.50',
      denominations: [
        { value: '100.00', count: 2 },
        { value: '0.50', count: 3 },
      ],
      notes: 'drawer ok',
    });
    expect(Object.keys(payload)).not.toContain('expected_closing_cash');
  });

  it('uses a manually typed total over the counter and leaves out empty denominations and notes', () => {
    expect(buildClosePayload({}, 12345, '')).toEqual({
      counted_closing_cash: '123.45',
      notes: null,
    });
  });

  it('strips the expected cash and the variance from a session that is still open', () => {
    const leaked = makeSession({
      status: 'closing_control',
      expected_closing_cash: '500.00',
      cash_difference_amount: '0.00',
      counted_closing_cash: '1.00',
    });
    const blind = blindSession(leaked);
    expect(blind).not.toHaveProperty('expected_closing_cash');
    expect(blind).not.toHaveProperty('cash_difference_amount');
    expect(blind).not.toHaveProperty('counted_closing_cash');
    expect(leaked.expected_closing_cash).toBe('500.00');

    const closed = makeSession({ status: 'posted_to_gl', expected_closing_cash: '500.00' });
    expect(blindSession(closed).expected_closing_cash).toBe('500.00');
  });

  it('classifies the variance revealed after the close', () => {
    expect(varianceKind(0)).toBe('balanced');
    expect(varianceKind(250)).toBe('over');
    expect(varianceKind(-5)).toBe('short');
  });

  it('refuses to start the closure while the sync queue is not empty', () => {
    expect(canStartClosing(0)).toBe(true);
    expect(canStartClosing(3)).toBe(false);
  });
});

describe('local X report', () => {
  const session = makeSession({ opening_cash_float: '100.00' });

  it('aggregates the local orders and the cash movements into the expected drawer', () => {
    const orders = [
      makeLocalOrder('o-1', { by_tender: [{ tender_type: 'cash', amount_cents: 1220 }] }),
      makeLocalOrder('o-2', {
        total_gross_cents: 2440,
        subtotal_net_cents: 2000,
        total_vat_cents: 440,
        rounding_cents: -2,
        by_tender: [
          { tender_type: 'card_eft', amount_cents: 1000 },
          { tender_type: 'cash', amount_cents: 1438 },
        ],
        vat_breakdown: [{ rate: '22.00', net_cents: 2000, vat_cents: 440 }],
      }),
    ];
    const movements = [
      {
        client_offline_uuid: 'm1',
        pos_session_id: 'sess-1',
        type: 'cash_in' as const,
        amount: '50.00',
        occurred_at: '',
        synced: false,
      },
      {
        client_offline_uuid: 'm2',
        pos_session_id: 'sess-1',
        type: 'cash_out' as const,
        amount: '10.00',
        occurred_at: '',
        synced: true,
      },
      {
        client_offline_uuid: 'm3',
        pos_session_id: 'sess-1',
        type: 'safe_drop' as const,
        amount: '200.00',
        occurred_at: '',
        synced: false,
      },
    ];

    const report = localXReport(session, orders, movements, 2, new Date('2026-01-01T12:00:00Z'));

    expect(report.local).toBe(true);
    expect(report).toMatchObject({
      orders_count: 2,
      parked_orders_count: 2,
      gross_total: '36.60',
      net_total: '30.00',
      vat_total: '6.60',
      rounding_total: '-0.02',
    });
    expect(report.by_tender).toEqual([
      { tender_type: 'cash', amount: '26.58', count: 2 },
      { tender_type: 'card_eft', amount: '10.00', count: 1 },
    ]);
    expect(report.vat_breakdown).toEqual([
      { rate: '22.00', net: '30.00', vat: '6.60', gross: '36.60' },
    ]);
    expect(report.cash).toEqual({
      opening_cash_float: '100.00',
      cash_sales: '26.58',
      cash_in: '50.00',
      cash_out: '10.00',
      safe_drops: '200.00',
      expected_closing_cash: '-33.42',
    });
  });

  it('reports an empty shift as the opening float', () => {
    const report = localXReport(session, [], [], 0);
    expect(report.orders_count).toBe(0);
    expect(report.cash.expected_closing_cash).toBe('100.00');
  });
});

describe('toLocalOrder', () => {
  it('records the payments, the VAT and the rounding of a completed order', () => {
    const totals = computeTotals(
      [{ quantity: '1', unit_price_net: '9.27', discount_percent: '0', vat_rate: '8.1' }],
      true,
    );
    const order = makeOrderInput('o-1', {
      payments: [
        { tender_type: 'twint', amount: '5.00' },
        { tender_type: 'cash', amount: '5.00', cash_tendered: '10.00' },
      ],
    });
    const summary = summarizePayments(
      totals.total_gross_cents,
      [
        { id: 'a', tender_type: 'twint', amount_cents: 500 },
        { id: 'b', tender_type: 'cash', amount_cents: 1000 },
      ],
      true,
    );

    const local = toLocalOrder(order, totals, summary, 'queued', null);

    expect(local).toMatchObject({
      client_offline_uuid: 'o-1',
      total_gross_cents: 1002,
      rounding_cents: -2,
      change_cents: 500,
      status: 'queued',
      order_number: null,
    });
    expect(local.by_tender).toEqual([
      { tender_type: 'twint', amount_cents: 500 },
      { tender_type: 'cash', amount_cents: 500 },
    ]);
    expect(local.vat_breakdown[0]).toEqual({ rate: '8.10', net_cents: 927, vat_cents: 75 });
  });
});

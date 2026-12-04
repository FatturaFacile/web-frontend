import { centsToDecimal, PosCartTotals, toCents } from './pos-money';
import { PosPaymentSummary } from './pos-payment';
import { PosStoredCashMovement } from './pos-offline-db.service';
import {
  PosClosePayload,
  PosDenominationCount,
  PosLocalOrder,
  PosOrderInput,
  PosSession,
  PosTenderTotal,
  PosTenderType,
  PosVatBreakdownRow,
  PosXReport,
} from './pos-terminal.models';

/** Total in cents of a denomination counter (`{ "50.00": 3, "0.05": 4 }`). */
export function denominationTotalCents(counts: Record<string, number>): number {
  return Object.entries(counts).reduce(
    (sum, [value, count]) => sum + toCents(value) * Math.max(0, Math.trunc(count)),
    0,
  );
}

/** The `denominations` of the close payload: only the values that were counted. */
export function denominationsPayload(counts: Record<string, number>): PosDenominationCount[] {
  return Object.entries(counts)
    .filter(([, count]) => Math.trunc(count) > 0)
    .map(([value, count]) => ({ value, count: Math.trunc(count) }))
    .sort((a, b) => toCents(b.value) - toCents(a.value));
}

/**
 * The payload that closes a shift. It is blind: it carries only what the cashier counted, never the expected cash, which
 * the client does not know until the server answers.
 */
export function buildClosePayload(
  counts: Record<string, number>,
  manualCents: number | null,
  notes: string,
): PosClosePayload {
  const counted = manualCents ?? denominationTotalCents(counts);
  const denominations = denominationsPayload(counts);
  return {
    counted_closing_cash: centsToDecimal(counted),
    ...(denominations.length > 0 ? { denominations } : {}),
    notes: notes.trim() === '' ? null : notes.trim(),
  };
}

/** A session as the client may show it while the shift is open: the expected cash and the variance are removed. */
export function blindSession(session: PosSession): PosSession {
  if (session.status === 'closed' || session.status === 'posted_to_gl') {
    return session;
  }
  const rest: PosSession = { ...session };
  delete rest.expected_closing_cash;
  delete rest.counted_closing_cash;
  delete rest.cash_difference_amount;
  return rest;
}

export type VarianceKind = 'balanced' | 'over' | 'short';

/** Counted minus expected: `over` when the drawer holds more than expected, `short` when it holds less. */
export function varianceKind(differenceCents: number): VarianceKind {
  return differenceCents === 0 ? 'balanced' : differenceCents > 0 ? 'over' : 'short';
}

/** The closure may start only once nothing waits in the sync queue (every order must be on the server first). */
export function canStartClosing(pendingCount: number): boolean {
  return pendingCount === 0;
}

/** The local record of a completed order (base of the offline receipt and of the local X report). */
export function toLocalOrder(
  order: PosOrderInput,
  totals: PosCartTotals,
  summary: PosPaymentSummary,
  status: PosLocalOrder['status'],
  orderNumber: string | null,
): PosLocalOrder {
  const byTender = new Map<PosTenderType, number>();
  for (const payment of order.payments) {
    byTender.set(
      payment.tender_type,
      (byTender.get(payment.tender_type) ?? 0) + toCents(payment.amount),
    );
  }

  return {
    client_offline_uuid: order.client_offline_uuid,
    pos_session_id: order.pos_session_id,
    order_number: orderNumber,
    issued_at: order.issued_at,
    document_type: order.document_type,
    subtotal_net_cents: totals.subtotal_net_cents,
    total_vat_cents: totals.total_vat_cents,
    total_gross_cents: totals.total_gross_cents,
    rounding_cents: summary.adjustment_cents,
    payable_cents: summary.payable_cents,
    change_cents: summary.change_cents,
    by_tender: [...byTender].map(([tender_type, amount_cents]) => ({ tender_type, amount_cents })),
    vat_breakdown: totals.vat_breakdown.map((bucket) => ({
      rate: bucket.rate,
      net_cents: bucket.net_cents,
      vat_cents: bucket.vat_cents,
    })),
    status,
  };
}

/**
 * Approximation of the X report computed from the orders and cash movements recorded on this device, used while the
 * API cannot be reached. It only knows this device, so the caller must label it as local (`local: true`).
 */
export function localXReport(
  session: PosSession,
  orders: readonly PosLocalOrder[],
  movements: readonly PosStoredCashMovement[],
  parkedCount: number,
  now: Date = new Date(),
): PosXReport {
  let gross = 0;
  let net = 0;
  let vat = 0;
  let rounding = 0;
  const tenders = new Map<PosTenderType, { amount: number; count: number }>();
  const vatRows = new Map<string, { net: number; vat: number }>();

  for (const order of orders) {
    gross += order.total_gross_cents;
    net += order.subtotal_net_cents;
    vat += order.total_vat_cents;
    rounding += order.rounding_cents;
    for (const tender of order.by_tender) {
      const current = tenders.get(tender.tender_type) ?? { amount: 0, count: 0 };
      tenders.set(tender.tender_type, {
        amount: current.amount + tender.amount_cents,
        count: current.count + 1,
      });
    }
    for (const row of order.vat_breakdown) {
      const current = vatRows.get(row.rate) ?? { net: 0, vat: 0 };
      vatRows.set(row.rate, { net: current.net + row.net_cents, vat: current.vat + row.vat_cents });
    }
  }

  const sumOf = (type: PosStoredCashMovement['type']): number =>
    movements
      .filter((movement) => movement.type === type)
      .reduce((sum, movement) => sum + toCents(movement.amount), 0);

  const opening = toCents(session.opening_cash_float);
  const cashSales = tenders.get('cash')?.amount ?? 0;
  const cashIn = sumOf('cash_in');
  const cashOut = sumOf('cash_out');
  const safeDrops = sumOf('safe_drop');

  const byTender: PosTenderTotal[] = [...tenders].map(([tender_type, value]) => ({
    tender_type,
    amount: centsToDecimal(value.amount),
    count: value.count,
  }));
  const vatBreakdown: PosVatBreakdownRow[] = [...vatRows]
    .sort(([a], [b]) => toCents(a) - toCents(b))
    .map(([rate, value]) => ({
      rate,
      net: centsToDecimal(value.net),
      vat: centsToDecimal(value.vat),
      gross: centsToDecimal(value.net + value.vat),
    }));

  return {
    session,
    generated_at: now.toISOString(),
    orders_count: orders.length,
    parked_orders_count: parkedCount,
    gross_total: centsToDecimal(gross),
    net_total: centsToDecimal(net),
    vat_total: centsToDecimal(vat),
    rounding_total: centsToDecimal(rounding),
    by_tender: byTender,
    vat_breakdown: vatBreakdown,
    cash: {
      opening_cash_float: centsToDecimal(opening),
      cash_sales: centsToDecimal(cashSales),
      cash_in: centsToDecimal(cashIn),
      cash_out: centsToDecimal(cashOut),
      safe_drops: centsToDecimal(safeDrops),
      expected_closing_cash: centsToDecimal(opening + cashSales + cashIn - cashOut - safeDrops),
    },
    local: true,
  };
}

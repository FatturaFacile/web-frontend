import { Collaboration, OrderLine, ProposalInput, ProposalLineInput } from './orders.model';

const EPSILON = 1e-9;

/** True when a number has at most `max` decimals (the API takes 4 for quantities and unit prices). */
export function hasAtMostDecimals(value: number, max: number): boolean {
  const scale = 10 ** max;
  return Math.abs(value * scale - Math.round(value * scale)) < 1e-6;
}

export function sameNumber(a: number | null, b: number | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return Math.abs(a - b) < EPSILON;
}

/** Local date as `YYYY-MM-DD` (the proposal date cannot be in the past). */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export type QuantityProblem = 'quantityPositive' | 'quantityDecimals' | 'quantityBelowReceived' | null;

/** Rules of `lines.*.quantity` of a change proposal: above zero, 4 decimals at most, not below what was received. */
export function quantityProblem(quantity: number, received: number): QuantityProblem {
  if (!(quantity > 0)) {
    return 'quantityPositive';
  }
  if (!hasAtMostDecimals(quantity, 4)) {
    return 'quantityDecimals';
  }
  if (quantity < received) {
    return 'quantityBelowReceived';
  }
  return null;
}

export type PriceProblem = 'priceNegative' | 'priceDecimals' | null;

/** Rules of `lines.*.unit_price`: the net unit price, not negative, 4 decimals at most. */
export function priceProblem(price: number): PriceProblem {
  if (!(price >= 0)) {
    return 'priceNegative';
  }
  return hasAtMostDecimals(price, 4) ? null : 'priceDecimals';
}

export type DateProblem = 'dateFormat' | 'datePast' | null;

/** Rules of `lines.*.delivery_date`: `YYYY-MM-DD`, today or later. */
export function deliveryDateProblem(value: string, today: string = todayIso()): DateProblem {
  if (!isIsoDate(value)) {
    return 'dateFormat';
  }
  return value < today ? 'datePast' : null;
}

/** What the supplier typed for one order line; null/empty means "leave as it is". */
export interface ProposalRowValues {
  quantity: number | null;
  unitPrice: number | null;
  deliveryDate: string | null;
  note: string | null;
}

export interface ProposalDraft {
  headerNote: string | null;
  rows: ProposalRowValues[];
}

/** Values of a row that really differ from the order line (a value equal to the current one counts as unchanged). */
export function changedValues(
  line: OrderLine,
  row: ProposalRowValues,
): { quantity: number | null; unitPrice: number | null; deliveryDate: string | null } {
  return {
    quantity: row.quantity !== null && !sameNumber(row.quantity, line.quantityOrdered) ? row.quantity : null,
    unitPrice: row.unitPrice !== null && !sameNumber(row.unitPrice, line.unitPrice) ? row.unitPrice : null,
    deliveryDate:
      row.deliveryDate && row.deliveryDate !== (line.expectedDeliveryDate ?? '') ? row.deliveryDate : null,
  };
}

export function rowHasChange(line: OrderLine, row: ProposalRowValues): boolean {
  const changed = changedValues(line, row);
  return changed.quantity !== null || changed.unitPrice !== null || changed.deliveryDate !== null;
}

export interface BuiltProposal {
  input: ProposalInput;
  /** Index (in the order lines) of every line sent: the server reports errors by the position in the payload. */
  rowIndexes: number[];
}

/**
 * The payload of a change proposal: only the lines that change, and in them only the values that change. Null when
 * nothing changes (the server refuses a proposal without a real change, `PROPOSAL_NO_CHANGES`).
 */
export function buildProposal(lines: readonly OrderLine[], draft: ProposalDraft): BuiltProposal | null {
  const payload: ProposalLineInput[] = [];
  const rowIndexes: number[] = [];

  lines.forEach((line, index) => {
    const row = draft.rows[index];
    if (!row || line.isClosed) {
      return;
    }
    const changed = changedValues(line, row);
    if (changed.quantity === null && changed.unitPrice === null && changed.deliveryDate === null) {
      return;
    }
    payload.push({
      purchaseOrderLineId: line.id,
      quantity: changed.quantity,
      unitPrice: changed.unitPrice,
      deliveryDate: changed.deliveryDate,
      note: row.note && row.note.trim() !== '' ? row.note.trim() : null,
    });
    rowIndexes.push(index);
  });

  if (payload.length === 0) {
    return null;
  }
  const headerNote = draft.headerNote && draft.headerNote.trim() !== '' ? draft.headerNote.trim() : null;
  return { input: { headerNote, lines: payload }, rowIndexes };
}

export type ProposalBlock = 'status' | 'openProposal' | null;

/**
 * One open proposal per order: while the buyer has not decided, the supplier can neither confirm the order as it is nor
 * propose again (it can withdraw the pending proposal instead).
 */
export function proposalBlock(collaboration: Collaboration): ProposalBlock {
  if (collaboration.openProposalId !== null || collaboration.confirmationState === 'change_pending') {
    return 'openProposal';
  }
  return collaboration.canProposeChange ? null : 'status';
}

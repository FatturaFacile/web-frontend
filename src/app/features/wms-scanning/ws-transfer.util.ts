import { WsTransferLeg, WsTransferLine, WsTransferOrder, WsTransferScanLine } from '@core';
import { toNumber } from './ws.util';

/** The scans of the transfer flow, in the order the operator makes them. */
export type WsTransferStep = 'order' | 'source' | 'item' | 'destination';

/** One line of the order with what is still open and what the terminal has scanned for it. */
export interface WsTransferRow {
  line: WsTransferLine;
  open: number;
  scanned: number;
}

const SCALE = 10_000;

function round(value: number): number {
  return Math.round(value * SCALE) / SCALE;
}

/** The first scan of a leg: a move starts at the source bin, the legs on an order at the order. */
export function firstTransferStep(leg: WsTransferLeg): WsTransferStep {
  return leg === 'move' ? 'source' : 'order';
}

/** What a line can still take: the part not yet shipped when shipping, the part still in transit when receiving. */
export function openQuantity(line: WsTransferLine, leg: WsTransferLeg): number {
  const open =
    leg === 'ship'
      ? toNumber(line.quantity) - toNumber(line.quantity_shipped)
      : toNumber(line.outstanding);
  return Math.max(0, round(open));
}

/**
 * The lines of an order with their open and scanned quantities. A scanned item fills the lines of its item in the order of the
 * lines (a line that names a lot only takes that lot), as the API spreads it when the shipment or the receipt is posted.
 */
export function transferRows(
  order: WsTransferOrder,
  leg: WsTransferLeg,
  scanned: readonly WsTransferScanLine[],
): WsTransferRow[] {
  const rows: WsTransferRow[] = order.lines.map((line) => ({
    line,
    open: openQuantity(line, leg),
    scanned: 0,
  }));

  for (const entry of scanned) {
    let units = round(entry.quantity + (entry.damaged_qty ?? 0));
    for (const row of rows) {
      if (units <= 0) {
        break;
      }
      const sameItem = row.line.stock_item_id === entry.stock_item_id;
      const lotFits =
        row.line.lot_id === null || entry.lot_id === undefined || entry.lot_id === null
          ? true
          : row.line.lot_id === entry.lot_id;
      if (!sameItem || !lotFits) {
        continue;
      }
      const take = Math.min(units, round(row.open - row.scanned));
      if (take > 0) {
        row.scanned = round(row.scanned + take);
        units = round(units - take);
      }
    }
  }

  return rows;
}

/** Whether every line with something open has been scanned in full. */
export function transferComplete(rows: readonly WsTransferRow[]): boolean {
  return rows.length > 0 && rows.every((row) => row.open <= 0 || row.scanned >= row.open);
}

/** Adds a scanned item to the list; the same item and lot add up in one entry. */
export function addScanned(
  lines: readonly WsTransferScanLine[],
  entry: WsTransferScanLine,
): WsTransferScanLine[] {
  const lot = entry.lot_id ?? null;
  const index = lines.findIndex(
    (line) => line.stock_item_id === entry.stock_item_id && (line.lot_id ?? null) === lot,
  );
  if (index < 0) {
    return [...lines, { ...entry, lot_id: lot }];
  }
  return lines.map((line, position) =>
    position === index
      ? {
          ...line,
          quantity: round(line.quantity + entry.quantity),
          damaged_qty: round((line.damaged_qty ?? 0) + (entry.damaged_qty ?? 0)),
        }
      : line,
  );
}

/** An order of the offline snapshot by the number the operator scanned (or its id). */
export function findOrderByNumber(
  orders: readonly WsTransferOrder[],
  code: string,
): WsTransferOrder | null {
  const wanted = code.trim().toLowerCase();
  return (
    orders.find(
      (order) => order.transfer_number.toLowerCase() === wanted || order.id.toLowerCase() === wanted,
    ) ?? null
  );
}

/** Whether an order of the snapshot can take the leg: approved orders are shipped, the others received. */
export function orderSuitsLeg(order: WsTransferOrder, leg: WsTransferLeg): boolean {
  return leg === 'ship'
    ? order.status === 'approved'
    : order.status === 'in_transit' || order.status === 'partially_received';
}

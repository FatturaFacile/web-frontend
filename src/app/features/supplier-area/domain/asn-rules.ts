import { OrderLine } from './orders.model';

/** Status values from which an order accepts a shipping notice (`can_create_asn` of the workspace). */
export const ASN_RECEIVABLE_ORDER_STATUSES: readonly string[] = ['sent', 'confirmed', 'partially_received'];

export interface ShippedLine {
  purchaseOrderLineId: string;
  quantityShipped: number;
}

/** Total shipped per order line over the lines of a notice (the same order line may appear with several lots). */
export function shippedByOrderLine(lines: readonly ShippedLine[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const line of lines) {
    totals.set(line.purchaseOrderLineId, (totals.get(line.purchaseOrderLineId) ?? 0) + line.quantityShipped);
  }
  return totals;
}

export interface ShippableExcess {
  purchaseOrderLineId: string;
  lineNumber: number;
  shipped: number;
  allowed: number;
}

/** Order lines for which the notice announces more than `max_shippable_quantity` (open quantity plus the over-delivery tolerance). */
export function excessOverShippable(
  orderLines: readonly OrderLine[],
  lines: readonly ShippedLine[],
): ShippableExcess[] {
  const totals = shippedByOrderLine(lines);
  const excess: ShippableExcess[] = [];
  for (const orderLine of orderLines) {
    const shipped = totals.get(orderLine.id);
    if (shipped !== undefined && shipped - orderLine.maxShippableQuantity > 1e-9) {
      excess.push({
        purchaseOrderLineId: orderLine.id,
        lineNumber: orderLine.lineNumber,
        shipped,
        allowed: orderLine.maxShippableQuantity,
      });
    }
  }
  return excess;
}

export interface PackedLine {
  /** 1-based position of the line in the notice. */
  lineNumber: number;
  quantity: number;
}

/** Positions (1-based) of the notice lines for which the logistic units pack more than is shipped. */
export function overPackedLines(
  shippedQuantities: readonly number[],
  unitLines: readonly PackedLine[],
): number[] {
  const packed = new Map<number, number>();
  for (const line of unitLines) {
    packed.set(line.lineNumber, (packed.get(line.lineNumber) ?? 0) + line.quantity);
  }
  const over: number[] = [];
  for (const [lineNumber, quantity] of packed) {
    const shipped = shippedQuantities[lineNumber - 1];
    if (shipped === undefined || quantity - shipped > 1e-9) {
      over.push(lineNumber);
    }
  }
  return over.sort((a, b) => a - b);
}

/** SSCC codes (normalised, 18 digits) that appear more than once in the notice. */
export function duplicateCodes(codes: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const code of codes) {
    if (code === '') {
      continue;
    }
    if (seen.has(code)) {
      duplicates.add(code);
    }
    seen.add(code);
  }
  return duplicates;
}

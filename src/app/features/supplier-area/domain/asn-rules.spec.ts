import { describe, expect, it } from 'vitest';
import { duplicateCodes, excessOverShippable, overPackedLines, shippedByOrderLine } from './asn-rules';
import { OrderLine } from './orders.model';

function orderLine(id: string, lineNumber: number, maxShippableQuantity: number): OrderLine {
  return { id, lineNumber, maxShippableQuantity } as OrderLine;
}

describe('ASN rules', () => {
  it('adds up the quantities of an order line shipped in several lots', () => {
    const totals = shippedByOrderLine([
      { purchaseOrderLineId: 'a', quantityShipped: 4 },
      { purchaseOrderLineId: 'a', quantityShipped: 3 },
      { purchaseOrderLineId: 'b', quantityShipped: 1 },
    ]);
    expect(totals.get('a')).toBe(7);
    expect(totals.get('b')).toBe(1);
  });

  it('reports the lines shipped above the allowed quantity', () => {
    const excess = excessOverShippable(
      [orderLine('a', 1, 5), orderLine('b', 2, 5)],
      [
        { purchaseOrderLineId: 'a', quantityShipped: 6 },
        { purchaseOrderLineId: 'b', quantityShipped: 5 },
      ],
    );
    expect(excess).toEqual([{ purchaseOrderLineId: 'a', lineNumber: 1, shipped: 6, allowed: 5 }]);
  });

  it('reports the notice lines packed above what is shipped, or packed on an unknown line', () => {
    expect(
      overPackedLines(
        [10, 5],
        [
          { lineNumber: 1, quantity: 6 },
          { lineNumber: 1, quantity: 5 },
          { lineNumber: 2, quantity: 5 },
          { lineNumber: 3, quantity: 1 },
        ],
      ),
    ).toEqual([1, 3]);
  });

  it('finds duplicate SSCC codes and ignores empty ones', () => {
    const duplicates = duplicateCodes(['1', '2', '1', '', '']);
    expect([...duplicates]).toEqual(['1']);
  });
});

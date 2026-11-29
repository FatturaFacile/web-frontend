import { describe, expect, it } from 'vitest';
import { WpPackingLine, WpParcel, WpTaskLine } from '@core';
import {
  closedLineCount,
  formatMeters,
  locationAddress,
  nextLine,
  packedElsewhere,
  parcelWeight,
  progressPercent,
  remainingUnits,
  requiredSteps,
  theoreticalWeight,
  trimQuantity,
} from './wms-picking.util';

const line = (overrides: Partial<WpTaskLine>): WpTaskLine =>
  ({
    id: 'l',
    route_sequence: 1,
    status: 'pending',
    target_cart_slot_id: null,
    allocations: [],
    ...overrides,
  }) as WpTaskLine;

describe('wave picking util', () => {
  it('computes a whole percentage that never leaves 0 to 100', () => {
    expect(progressPercent('3', '4')).toBe(75);
    expect(progressPercent('9', '4')).toBe(100);
    expect(progressPercent(null, '0')).toBe(0);
  });

  it('formats meters and trims quantities', () => {
    expect(formatMeters('12.34')).toBe('12.3 m');
    expect(formatMeters(1500)).toBe('1.50 km');
    expect(trimQuantity('4.0000')).toBe('4');
    expect(trimQuantity('1.5000')).toBe('1.5');
  });

  it('writes the aisle-bay-level address of a location', () => {
    expect(locationAddress({ aisle: 'A1', bay: 3, level: 2 } as never)).toBe('A1-3-2');
    expect(locationAddress(null)).toBe('-');
  });

  it('asks for the compartment scan only when the stop has a compartment', () => {
    expect(requiredSteps({ target_cart_slot_id: null, allocations: [] })).toEqual([
      'location',
      'item',
    ]);
    expect(requiredSteps({ target_cart_slot_id: 's1', allocations: [] })).toEqual([
      'location',
      'item',
      'slot',
    ]);
  });

  it('walks the pending stops in route order, then the skipped ones', () => {
    const task = {
      lines: [
        line({ id: 'c', route_sequence: 3 }),
        line({ id: 'a', route_sequence: 1, status: 'skipped' }),
        line({ id: 'b', route_sequence: 2 }),
        line({ id: 'd', route_sequence: 4, status: 'picked' }),
      ],
    };

    expect(nextLine(task)?.id).toBe('b');
    expect(nextLine({ lines: [line({ id: 'a', status: 'skipped' })] })?.id).toBe('a');
    expect(nextLine({ lines: [line({ status: 'picked' })] })).toBeNull();
    expect(closedLineCount(task)).toBe(1);
  });

  it('sums what is left to pack and what other parcels already hold', () => {
    const lines = [
      { remaining: '2.0000', sales_order_line_id: 'x', unit_weight_kg: '0.500' },
      { remaining: '1.0000' },
    ] as WpPackingLine[];
    const parcels = [
      { id: 'p1', items: [{ sales_order_line_id: 'x', quantity: '2.0000' }] },
      { id: 'p2', items: [{ sales_order_line_id: 'x', quantity: '1.0000' }] },
    ] as WpParcel[];

    expect(remainingUnits(lines)).toBe(3);
    expect(packedElsewhere('x', parcels, 'p2')).toBe(2);
    expect(theoreticalWeight([{ sales_order_line_id: 'x', quantity: 3 }], lines, 0.2)).toBe(1.7);
  });

  it('prefers the actual weight of a parcel to the theoretical one', () => {
    expect(parcelWeight({ actual_weight_kg: '2.100', theoretical_weight_kg: '1.900' })).toBe(2.1);
    expect(parcelWeight({ actual_weight_kg: null, theoretical_weight_kg: '1.900' })).toBe(1.9);
  });
});

import { describe, expect, it } from 'vitest';
import { summariseVanStock } from './van-stock.util';

const line = (overrides: Record<string, unknown>) => ({
  product_id: 'p',
  sku: 'SKU',
  description: 'Item',
  unit_measure: 'pz',
  unit_price: 10,
  quantity_onboard: 1,
  ...overrides,
});

describe('summariseVanStock', () => {
  const today = new Date('2026-12-04T00:00:00Z');

  it('drops empty lines, values the rest at list price and flags the lots expiring within 30 days', () => {
    const summary = summariseVanStock(
      [
        line({ product_id: 'a', quantity_onboard: 4, unit_price: 2.5, expiry_date: '2026-12-20' }),
        line({ product_id: 'b', quantity_onboard: 0, unit_price: 99 }),
        line({ product_id: 'c', quantity_onboard: 1.5, unit_price: 10, expiry_date: '2027-03-01' }),
      ],
      today,
    );

    expect(summary.rows.map((row) => row.product_id)).toEqual(['a', 'c']);
    expect(summary.rows[0]).toMatchObject({ value: 10, expiring: true });
    expect(summary.rows[1]).toMatchObject({ value: 15, expiring: false });
    expect(summary.totalQuantity).toBe(5.5);
    expect(summary.totalValue).toBe(25);
    expect(summary.expiringCount).toBe(1);
  });

  it('copes with a van without a snapshot', () => {
    expect(summariseVanStock(null, today)).toEqual({ rows: [], totalQuantity: 0, totalValue: 0, expiringCount: 0 });
    expect(summariseVanStock(undefined, today).rows).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import {
  centsToDecimal,
  computeLine,
  computeTotals,
  lineNetCents,
  quantityToDecimal,
  resolveUnitPrice,
  roundCashCents,
  toCents,
  toScaled,
  vatCents,
} from './pos-money';
import { PosPriceList } from './pos-terminal.models';

describe('pos-money parsing and formatting', () => {
  it('parses decimals exactly, without floating point drift', () => {
    expect(toCents('19.99')).toBe(1999);
    expect(toCents('0.1')).toBe(10);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents('1.005')).toBe(101);
    expect(toCents('-2.50')).toBe(-250);
    expect(toCents('3,40')).toBe(340);
    expect(toCents(null)).toBe(0);
    expect(toCents('abc')).toBe(0);
    expect(toScaled('2.5', 4)).toBe(25000);
  });

  it('formats cents and quantities', () => {
    expect(centsToDecimal(1250)).toBe('12.50');
    expect(centsToDecimal(5)).toBe('0.05');
    expect(centsToDecimal(-5)).toBe('-0.05');
    expect(centsToDecimal(0)).toBe('0.00');
    expect(quantityToDecimal(15000)).toBe('1.5');
    expect(quantityToDecimal(20000)).toBe('2');
    expect(quantityToDecimal(1)).toBe('0.0001');
  });
});

describe('pos-money line and totals', () => {
  it('rounds the net of a line to 2 decimals half away from zero', () => {
    expect(lineNetCents('3', '3.33', '0')).toBe(999);
    expect(lineNetCents('1.5', '3.33', '0')).toBe(500);
    expect(lineNetCents('2', '10.00', '10')).toBe(1800);
    expect(lineNetCents('1', '0.99', '12.5')).toBe(87);
    expect(lineNetCents('-1', '10.00', '0')).toBe(-1000);
  });

  it('clamps the discount between 0 and 100 percent', () => {
    expect(lineNetCents('1', '10.00', '150')).toBe(0);
    expect(lineNetCents('1', '10.00', '-5')).toBe(1000);
  });

  it('computes the VAT of each line rounded to cents', () => {
    expect(vatCents(1000, '8.1')).toBe(81);
    expect(vatCents(999, '22')).toBe(220);
    expect(vatCents(333, '8.1')).toBe(27);
    expect(
      computeLine({
        quantity: '2',
        unit_price_net: '10.00',
        discount_percent: '0',
        vat_rate: '22',
      }),
    ).toEqual({
      net_cents: 2000,
      vat_cents: 440,
      gross_cents: 2440,
    });
  });

  it('builds the VAT breakdown by rate and sums per line VAT', () => {
    const totals = computeTotals(
      [
        { quantity: '1', unit_price_net: '10.00', discount_percent: '0', vat_rate: '22' },
        { quantity: '3', unit_price_net: '0.33', discount_percent: '0', vat_rate: '22' },
        { quantity: '1', unit_price_net: '5.00', discount_percent: '0', vat_rate: '10' },
      ],
      false,
    );

    expect(totals.subtotal_net_cents).toBe(1000 + 99 + 500);
    expect(totals.vat_breakdown.map((row) => row.rate)).toEqual(['10.00', '22.00']);
    expect(totals.vat_breakdown[1]).toEqual({
      rate: '22.00',
      net_cents: 1099,
      vat_cents: 220 + 22,
      gross_cents: 1099 + 242,
    });
    expect(totals.total_vat_cents).toBe(50 + 242);
    expect(totals.total_gross_cents).toBe(totals.subtotal_net_cents + totals.total_vat_cents);
    expect(totals.payable_cents).toBe(totals.total_gross_cents);
    expect(totals.rounding_cents).toBe(0);
    expect(totals.quantity_units).toBe(50000);
  });

  it('previews the Swiss 0.05 rounding of the payable total', () => {
    expect(roundCashCents(1002)).toBe(1000);
    expect(roundCashCents(1003)).toBe(1005);
    expect(roundCashCents(1007)).toBe(1005);
    expect(roundCashCents(1008)).toBe(1010);
    expect(roundCashCents(-1003)).toBe(-1005);

    const totals = computeTotals(
      [{ quantity: '1', unit_price_net: '9.27', discount_percent: '0', vat_rate: '8.1' }],
      true,
    );
    // 9.27 + 0.75 = 10.02 -> 10.00
    expect(totals.total_gross_cents).toBe(1002);
    expect(totals.payable_cents).toBe(1000);
    expect(totals.rounding_cents).toBe(-2);
  });
});

describe('pos-money tier pricing', () => {
  const list: PosPriceList = {
    id: 'pl',
    name: 'Wholesale',
    currency: 'CHF',
    is_default: false,
    items: [
      { product_id: 'p1', price: '9.00', min_quantity: '1' },
      { product_id: 'p1', price: '8.00', min_quantity: '10' },
      { product_id: 'p1', price: '7.00', min_quantity: '100' },
      { product_id: 'p2', price: '1.00', min_quantity: '1' },
    ],
  };
  const product = { id: 'p1', unit_price_net: '10.00' };

  it('picks the highest tier reached by the quantity', () => {
    expect(resolveUnitPrice(product, '1', list)).toBe('9.00');
    expect(resolveUnitPrice(product, '9.9999', list)).toBe('9.00');
    expect(resolveUnitPrice(product, '10', list)).toBe('8.00');
    expect(resolveUnitPrice(product, '250', list)).toBe('7.00');
  });

  it('falls back to the base price without a list or a matching tier', () => {
    expect(resolveUnitPrice(product, '5', null)).toBe('10.00');
    expect(resolveUnitPrice({ id: 'p9', unit_price_net: '4.00' }, '5', list)).toBe('4.00');
    expect(resolveUnitPrice(product, '0.5', list)).toBe('10.00');
  });
});

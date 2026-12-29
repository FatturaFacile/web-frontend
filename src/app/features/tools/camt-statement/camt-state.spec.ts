import { describe, expect, it } from 'vitest';
import { CamtMovement, CamtStatement } from '@core/models/tool-camt.model';
import { camtTotals, csvFileName, filterMovements, formatReference } from './camt-state';

function movement(change: Partial<CamtMovement>): CamtMovement {
  return {
    row: 0,
    statement: 0,
    booking_date: '2026-03-02',
    value_date: '2026-03-02',
    amount: 0,
    currency: 'CHF',
    status: 'booked',
    reversal: false,
    counterparty: null,
    counterparty_iban: null,
    description: null,
    reference: null,
    bank_reference: null,
    batch: 1,
    original_amount: null,
    original_currency: null,
    ...change,
  };
}

describe('camtTotals', () => {
  it('keeps currencies apart and counts booked movements only', () => {
    const totals = camtTotals([
      movement({ amount: 0.1 }),
      movement({ amount: 0.2 }),
      movement({ amount: -5 }),
      movement({ amount: 7, currency: 'EUR' }),
      movement({ amount: 100, status: 'pending' }),
      movement({ amount: 100, status: 'info' }),
    ]);

    expect(totals).toEqual([
      { currency: 'CHF', moneyIn: 0.3, moneyOut: 5 },
      { currency: 'EUR', moneyIn: 7, moneyOut: 0 },
    ]);
  });

  it('has no line without booked movements', () => {
    expect(camtTotals([movement({ amount: 1, status: 'pending' })])).toEqual([]);
  });
});

describe('filterMovements', () => {
  const rows = [
    movement({ row: 1, amount: 1234.5, counterparty: 'Rossi SA' }),
    movement({ row: 2, amount: -20, description: 'Office rent', reference: 'RF18539007547034' }),
  ];
  const found = (direction: 'all' | 'in' | 'out', search: string, locale = 'it-CH') =>
    filterMovements(rows, direction, search, locale).map((row) => row.row);

  it('filters by direction', () => {
    expect(found('all', '')).toEqual([1, 2]);
    expect(found('in', '')).toEqual([1]);
    expect(found('out', '')).toEqual([2]);
  });

  it('finds texts and references', () => {
    expect(found('all', 'rossi')).toEqual([1]);
    expect(found('all', 'RENT')).toEqual([2]);
    expect(found('all', 'rf18')).toEqual([2]);
    expect(found('all', 'nothing')).toEqual([]);
  });

  it.each(['1.234,50', "1'234.50", '1,234.50', '1234,5', '234.50'])(
    'reads %s as the amount',
    (search) => {
      expect(found('all', search)).toEqual([1]);
    },
  );
});

describe('formatReference', () => {
  it('groups the known reference types', () => {
    expect(formatReference('000000000000000000000012348')).toBe('00 00000 00000 00000 00000 12348');
    expect(formatReference('RF18539007547034')).toBe('RF18 5390 0754 7034');
    expect(formatReference('INV-7')).toBe('INV-7');
  });
});

describe('csvFileName', () => {
  const statement = (file_name: string) => ({ file_name }) as CamtStatement;

  it('takes the name of the only statement', () => {
    expect(csvFileName([statement('archive.zip/March statement.xml')])).toBe('March-statement.csv');
  });

  it('falls back for several statements', () => {
    expect(csvFileName([statement('a.xml'), statement('b.xml')])).toBe('camt.csv');
  });
});

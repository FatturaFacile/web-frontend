import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  channelFor,
  emptyLine,
  fromCents,
  offsetsBlocked,
  problemOf,
  requiresEntratel,
  sectionsOf,
  toCents,
  totalsOf,
} from './tax-payments.util';

const line = (section: 'erario' | 'inps', debit: string, credit = '0.00') => ({
  ...emptyLine(section),
  tax_code: '6002',
  debit_amount: debit,
  credit_amount: credit,
});

describe('tax payments util', () => {
  it('converts money through integer cents', () => {
    expect(toCents('0.1') + toCents('0.2')).toBe(30);
    expect(fromCents(30)).toBe('0.30');
    expect(toCents(null)).toBe(0);
    expect(toCents('abc')).toBe(0);
  });

  it('totals debits, offsets and the net balance by section', () => {
    const totals = totalsOf([
      line('erario', '300.00'),
      line('erario', '0', '100.00'),
      line('inps', '120.50'),
    ]);

    expect(totals.debit).toBe(42050);
    expect(totals.credit).toBe(10000);
    expect(totals.net).toBe(32050);
    expect(totals.bySection.inps).toEqual({ debit: 12050, credit: 0 });
  });

  it('forces the Entratel channel as soon as a credit is offset', () => {
    expect(requiresEntratel([line('erario', '10')])).toBe(false);
    expect(channelFor([line('erario', '10')], 'cbi_home_banking')).toBe('cbi_home_banking');
    expect(channelFor([line('erario', '0', '5.00')], 'cbi_home_banking')).toBe('ade_f24_entratel');
  });

  it('blocks the offsets above the overdue tax rolls threshold', () => {
    expect(offsetsBlocked('1500.00')).toBe(false);
    expect(offsetsBlocked('1500.01')).toBe(true);
    expect(offsetsBlocked(null)).toBe(false);
  });

  it('lists only the sections that have rows, in ministerial order', () => {
    expect(sectionsOf([line('inps', '1'), line('erario', '1')])).toEqual(['erario', 'inps']);
  });

  it('reads the localised detail of a refusal', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'NOTHING_TO_COMPILE', detail: 'Niente da compilare' },
    });

    expect(problemOf(error)).toMatchObject({
      code: 'NOTHING_TO_COMPILE',
      detail: 'Niente da compilare',
    });
  });

  it('falls back to the first field error and survives a non API failure', () => {
    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { period: ['Invalid period'] } },
    });

    expect(problemOf(validation)).toMatchObject({ detail: 'Invalid period', fields: ['period'] });
    expect(problemOf(new Error('boom'))).toEqual({
      code: null,
      detail: null,
      fields: [],
      issues: [],
    });
  });
});

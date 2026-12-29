import { describe, expect, it } from 'vitest';
import {
  initialSalaryState,
  optionalNumber,
  parseSalary,
  PayrollSalaryState,
  rateText,
} from './payroll-state';

const state = (change: Partial<PayrollSalaryState> = {}): PayrollSalaryState => ({
  ...initialSalaryState(new Date(2026, 5, 1)),
  amount: "1'234,50",
  birthYear: '1991',
  ...change,
});

describe('payroll state', () => {
  it('starts in the current year when there are rates for it', () => {
    expect(initialSalaryState(new Date(2027, 0, 1)).year).toBe(2027);
    expect(initialSalaryState(new Date(2040, 0, 1)).year).toBe(2026);
  });

  it('reads "1.234,50" as written in Italy and Switzerland', () => {
    for (const locale of ['it-IT', 'it-CH', 'de-CH']) {
      expect(parseSalary(state({ amount: '1.234,50' }), locale).input?.amount).toBe(1234.5);
    }
  });

  it('keeps empty optional fields empty', () => {
    expect(parseSalary(state(), 'it-CH').input).toEqual({
      year: 2026,
      amount: 1234.5,
      period: 'month',
      salaries_per_year: 13,
      birth_year: 1991,
      canton: 'TI',
      nbu_rate_percent: null,
      bvg_monthly: null,
    });
  });

  it.each([
    [{ amount: '' }, false],
    [{ amount: '0' }, true],
    [{ amount: 'abc' }, true],
    [{ birthYear: '' }, false],
    [{ birthYear: '1900' }, true],
    [{ birthYear: '2020' }, true],
    [{ nbu: '11' }, true],
    [{ bvg: '-1' }, true],
  ])('asks for nothing while %o', (change, flagged) => {
    const parsed = parseSalary(state(change), 'it-CH');

    expect(parsed.input).toBeNull();
    expect(Object.values(parsed.invalid).some(Boolean)).toBe(flagged);
  });

  it('refuses values outside the range instead of clamping them', () => {
    expect(optionalNumber('60', 'en', { min: 0, max: 50 })).toEqual({ value: null, invalid: true });
    expect(optionalNumber(' ', 'en', { min: 0, max: 50 })).toEqual({ value: null, invalid: false });
  });

  it('writes the rates of the settings the way the user writes numbers', () => {
    expect(rateText('1.4750', 'it-IT')).toBe('1,475');
    expect(rateText('1.4750', 'it-CH')).toBe('1.475');
    expect(rateText('0.0000', 'it-CH')).toBe('');
    expect(rateText(undefined, 'it-CH')).toBe('');
  });
});

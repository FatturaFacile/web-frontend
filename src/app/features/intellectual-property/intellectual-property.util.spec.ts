import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { IpAnnuity } from '@core';
import {
  areTiersValid,
  dateParamOf,
  daysBetween,
  emptyTier,
  errorKey,
  failureOf,
  graceDaysLeft,
  moneyEntries,
  moneyTotal,
  nexusColor,
  nexusRatio,
  quarterOf,
  quarterOptions,
  quarterRange,
  ratioToPercent,
  supportsNiceClasses,
} from './intellectual-property.util';

describe('quarter helper', () => {
  it('gives the first and last day of every quarter, leap years included', () => {
    expect(quarterRange(2026, 1)).toEqual({ start: '2026-01-01', end: '2026-03-31' });
    expect(quarterRange(2026, 2)).toEqual({ start: '2026-04-01', end: '2026-06-30' });
    expect(quarterRange(2026, 3)).toEqual({ start: '2026-07-01', end: '2026-09-30' });
    expect(quarterRange(2026, 4)).toEqual({ start: '2026-10-01', end: '2026-12-31' });
  });

  it('finds the quarter of a date', () => {
    expect(quarterOf(new Date(2026, 4, 15)).value).toBe('2026-2');
    expect(quarterOf(new Date(2026, 11, 3)).value).toBe('2026-4');
  });

  it('lists the latest quarters newest first and crosses the year', () => {
    const options = quarterOptions(5, new Date(2026, 1, 10));

    expect(options.map((option) => option.value)).toEqual([
      '2026-1',
      '2025-4',
      '2025-3',
      '2025-2',
      '2025-1',
    ]);
    expect(options[1].start).toBe('2025-10-01');
  });
});

describe('OECD nexus preview', () => {
  it('applies the 30% uplift to the qualifying costs and caps at one', () => {
    // (100 + 20) x 1.3 / 130 = 1.2 -> capped
    expect(nexusRatio(100, 20, 10, 0)).toBe(1);
    // (60 + 0) x 1.3 / 100 = 0.78
    expect(nexusRatio(60, 0, 40, 0)).toBeCloseTo(0.78, 5);
    // acquisition costs weigh on the denominator only
    expect(nexusRatio(50, 0, 0, 50)).toBeCloseTo(0.65, 5);
  });

  it('is one without any cost', () => {
    expect(nexusRatio(0, 0, 0, 0)).toBe(1);
  });

  it('formats the ratio for the gauge and picks a colour', () => {
    expect(ratioToPercent(0.7849)).toBe(78.5);
    expect(ratioToPercent(null)).toBe(0);
    expect(ratioToPercent(1.4)).toBe(100);
    expect(nexusColor(0.95)).toBe('#52c41a');
    expect(nexusColor(0.7)).toBe('#faad14');
    expect(nexusColor(0.2)).toBe('#f5222d');
  });
});

describe('royalty tiers', () => {
  it('accepts tiers that start at zero, are contiguous and end open', () => {
    expect(
      areTiersValid([
        { min: 0, max: 1000, rate_percent: 5, fixed_unit_amount: null },
        { min: 1000, max: null, rate_percent: 3, fixed_unit_amount: null },
      ]),
    ).toBe(true);
    expect(areTiersValid([emptyTier()])).toBe(true);
  });

  it('refuses gaps, a first tier above zero and an open tier that is not the last', () => {
    expect(areTiersValid([])).toBe(false);
    expect(areTiersValid([emptyTier(10)])).toBe(false);
    expect(
      areTiersValid([
        { min: 0, max: 1000, rate_percent: 5, fixed_unit_amount: null },
        { min: 1500, max: null, rate_percent: 3, fixed_unit_amount: null },
      ]),
    ).toBe(false);
    expect(
      areTiersValid([
        { min: 0, max: null, rate_percent: 5, fixed_unit_amount: null },
        { min: 1000, max: null, rate_percent: 3, fixed_unit_amount: null },
      ]),
    ).toBe(false);
  });
});

describe('money maps and dates', () => {
  it('reads the empty map PHP serialises as an empty list', () => {
    expect(moneyEntries([])).toEqual([]);
    expect(moneyEntries(undefined)).toEqual([]);
    expect(moneyEntries({ EUR: 10, CHF: 5 })).toEqual([
      ['EUR', 10],
      ['CHF', 5],
    ]);
    expect(moneyTotal({ EUR: 10, CHF: 5 })).toBe(15);
  });

  it('counts the days between two dates and normalises picker values', () => {
    expect(daysBetween('2026-12-03', '2026-12-13')).toBe(10);
    expect(daysBetween('2026-12-13', '2026-12-03')).toBe(-10);
    expect(dateParamOf(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(dateParamOf('2026-01-05T00:00:00Z')).toBe('2026-01-05');
    expect(dateParamOf('')).toBeNull();
  });

  it('counts the grace days of an open annuity only', () => {
    const row = {
      payment_status: 'IN_GRACE_PERIOD',
      grace_period_end_date: '2026-12-13',
    } as IpAnnuity;

    expect(graceDaysLeft(row, '2026-12-03')).toBe(10);
    expect(graceDaysLeft({ ...row, payment_status: 'PAID' }, '2026-12-03')).toBeNull();
  });

  it('allows Nice classes only on trademarks and industrial designs', () => {
    expect(supportsNiceClasses('TRADEMARK')).toBe(true);
    expect(supportsNiceClasses('INDUSTRIAL_DESIGN')).toBe(true);
    expect(supportsNiceClasses('PATENT')).toBe(false);
  });
});

describe('errors', () => {
  it('maps the code of the problem to a translation key', async () => {
    const outcome = await failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'invalid_tiers', errors: { royalty_rate_tiers: ['bad'] } },
      }),
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('intellectualProperty.error.invalid_tiers');
    expect(outcome.detail).toBe('bad');
    expect(errorKey(undefined)).toBe('intellectualProperty.error.generic');
  });
});

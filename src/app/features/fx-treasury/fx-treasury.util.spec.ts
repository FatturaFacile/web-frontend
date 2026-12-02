import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  activeShocks,
  DISCLOSURE_FIELDS,
  enumKey,
  flattenDisclosure,
  fxErrorKey,
  hedgeProgressStatus,
  hedgeStatusColor,
  isLiveContract,
  isNegative,
  nullable,
  progressPercent,
  quarterOf,
  safeHarbourColor,
  toNumber,
} from './fx-treasury.util';

describe('fx treasury util', () => {
  it('maps an API problem code to its translation key', () => {
    const error = new HttpErrorResponse({ status: 422, error: { code: 'pool_not_active' } });

    expect(fxErrorKey(error)).toBe('FXH.ERR.pool_not_active');
  });

  it('falls back to the first validation text, the detail and the generic key', () => {
    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { notional: ['The notional is required.'] } },
    });
    const detail = new HttpErrorResponse({ status: 500, error: { detail: 'Boom' } });

    expect(fxErrorKey(validation)).toBe('The notional is required.');
    expect(fxErrorKey(detail)).toBe('Boom');
    expect(fxErrorKey(new HttpErrorResponse({ status: 0, error: null }))).toBe('FXH.ERR.generic');
    expect(fxErrorKey(new Error('x'))).toBe('FXH.ERR.generic');
  });

  it('builds enum keys', () => {
    expect(enumKey('POOL_STATUS', 'active')).toBe('FXH.ENUM.POOL_STATUS.active');
  });

  it('reads decimal strings safely', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
    expect(isNegative('-0.01')).toBe(true);
    expect(isNegative('0')).toBe(false);
  });

  it('colours the hedge ratio buckets', () => {
    expect(hedgeStatusColor('within_policy')).toBe('green');
    expect(hedgeStatusColor('under_hedged')).toBe('red');
    expect(hedgeStatusColor('over_hedged')).toBe('orange');
    expect(hedgeStatusColor('reporting_currency')).toBe('blue');
    expect(hedgeStatusColor('no_exposure')).toBe('default');
    expect(hedgeProgressStatus('within_policy')).toBe('success');
    expect(hedgeProgressStatus('under_hedged')).toBe('exception');
    expect(hedgeProgressStatus('over_hedged')).toBe('normal');
  });

  it('colours the safe harbour verdicts', () => {
    expect(safeHarbourColor('compliant')).toBe('green');
    expect(safeHarbourColor('breach')).toBe('red');
    expect(safeHarbourColor('missing_rate')).toBe('orange');
    expect(safeHarbourColor('not_applicable')).toBe('default');
  });

  it('caps the progress bar between 0 and 100', () => {
    expect(progressPercent('84.6')).toBe(85);
    expect(progressPercent('180')).toBe(100);
    expect(progressPercent('-4')).toBe(0);
    expect(progressPercent(null)).toBe(0);
  });

  it('sends only the shocks that move the rate', () => {
    expect(activeShocks({ EUR: 5, USD: 0, GBP: -2.5, JPY: Number.NaN })).toEqual({
      EUR: '5',
      GBP: '-2.5',
    });
    expect(activeShocks({})).toEqual({});
  });

  it('finds the quarter of a date', () => {
    expect(quarterOf('2026-01-01')).toEqual({ year: 2026, quarter: 1 });
    expect(quarterOf('2026-06-30')).toEqual({ year: 2026, quarter: 2 });
    expect(quarterOf('2026-12-31')).toEqual({ year: 2026, quarter: 4 });
  });

  it('knows which contracts are live', () => {
    expect(isLiveContract('active')).toBe(true);
    expect(isLiveContract('partially_allocated')).toBe(true);
    expect(isLiveContract('draft')).toBe(false);
    expect(isLiveContract('settled')).toBe(false);
  });

  it('turns blank form fields into null', () => {
    expect(nullable('  ')).toBeNull();
    expect(nullable(undefined)).toBeNull();
    expect(nullable(' abc ')).toBe('abc');
  });

  it('splits the disclosure into scalars, maps and derivative rows', () => {
    const view = flattenDisclosure({
      standard: 'OIC 32',
      year: 2026,
      skipped: null,
      notional_by_pair: { 'EUR/CHF': '1000.00', 'USD/CHF': 500 },
      derivatives: [{ code: 'FX-1' }],
    });

    expect(view.scalars).toEqual([
      { key: 'standard', value: 'OIC 32' },
      { key: 'year', value: '2026' },
    ]);
    expect(view.maps).toEqual([
      {
        key: 'notional_by_pair',
        entries: [
          { key: 'EUR/CHF', value: '1000.00' },
          { key: 'USD/CHF', value: '500' },
        ],
      },
    ]);
    expect(view.derivatives).toEqual([{ code: 'FX-1' }]);
    expect(flattenDisclosure({ derivatives: 'x' }).derivatives).toEqual([]);
  });

  it('lists the disclosure fields once', () => {
    expect(new Set(DISCLOSURE_FIELDS).size).toBe(DISCLOSURE_FIELDS.length);
  });
});

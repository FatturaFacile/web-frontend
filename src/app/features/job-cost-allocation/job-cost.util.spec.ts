import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { poolFixture } from './job-cost.testing';
import {
  accountCodesValid,
  accountMatches,
  activeFilters,
  basesPayload,
  DEFAULT_POOL_FORM,
  formatScaled,
  isManualDriver,
  isPoolFormValid,
  isValidBase,
  monthKey,
  normaliseWeights,
  parseAccountCodes,
  parseScaled,
  percentOf,
  periodKey,
  poolFormOf,
  poolPayloadOf,
  problemOf,
  ratioOf,
  signOf,
  subtractDecimals,
  sumDecimals,
  warningKey,
  weightInputsOf,
} from './job-cost.util';

const base = (project_id: string, raw_base_value: string) => ({ project_id, raw_base_value });

describe('exact decimal helpers', () => {
  it('parses and formats scaled integers without floats', () => {
    expect(parseScaled('12.345', 2)).toBe(1235n);
    expect(parseScaled('-1.005', 2)).toBe(-101n);
    expect(parseScaled('7,5', 2)).toBe(750n);
    expect(parseScaled('abc', 2)).toBeNull();
    expect(parseScaled(null, 2)).toBeNull();
    expect(formatScaled(-150n, 2)).toBe('-1.50');
    expect(formatScaled(5n, 3)).toBe('0.005');
    expect(formatScaled(0n, 2)).toBe('0.00');
  });

  it('sums and subtracts exactly', () => {
    expect(sumDecimals(['0.10', '0.20', null, 'x'])).toBe('0.30');
    expect(subtractDecimals('1.00', '2.50')).toBe('-1.50');
  });

  it('computes percentages and ratios, null on a zero base', () => {
    expect(percentOf('150.00', '1000.00')).toBe('15.00');
    expect(percentOf('1', '3')).toBe('33.33');
    expect(percentOf('10', '0')).toBeNull();
    expect(percentOf('x', '10')).toBeNull();
    expect(ratioOf('100.00', '8.00')).toBe('12.50');
    expect(ratioOf('1', '0')).toBeNull();
  });

  it('reads the sign of a decimal string', () => {
    expect(signOf('-0.01')).toBe(-1);
    expect(signOf('0.00')).toBe(0);
    expect(signOf('3')).toBe(1);
    expect(signOf(null)).toBe(0);
  });
});

describe('normaliseWeights', () => {
  it('splits proportionally and adds up to exactly 100', () => {
    const result = normaliseWeights([base('a', '50'), base('b', '30'), base('c', '20')]);

    expect(result.weights.map((w) => w.weight_percentage)).toEqual([
      '50.000000',
      '30.000000',
      '20.000000',
    ]);
    expect(result.total_percentage).toBe('100.000000');
    expect(result.is_normalised).toBe(true);
  });

  it('gives the rounding remainder to the first of equal remainders', () => {
    const result = normaliseWeights([base('a', '1'), base('b', '1'), base('c', '1')]);

    expect(result.weights.map((w) => w.weight_percentage)).toEqual([
      '33.333334',
      '33.333333',
      '33.333333',
    ]);
    expect(result.total_percentage).toBe('100.000000');
    expect(result.is_normalised).toBe(true);
  });

  it('gives the rounding remainder to the largest remainder', () => {
    const result = normaliseWeights([base('a', '1'), base('b', '2')]);

    expect(result.weights.map((w) => w.weight_percentage)).toEqual(['33.333333', '66.666667']);
    expect(result.is_normalised).toBe(true);
  });

  it('keeps 100 for any mix of decimal bases', () => {
    const result = normaliseWeights([
      base('a', '12.5'),
      base('b', '7,25'),
      base('c', '0.333'),
      base('d', '1000'),
      base('e', ''),
    ]);

    expect(result.total_percentage).toBe('100.000000');
    expect(result.weights[4].weight_percentage).toBe('0.000000');
  });

  it('is not normalised when every base is blank or zero', () => {
    const result = normaliseWeights([base('a', ''), base('b', '0')]);

    expect(result.is_normalised).toBe(false);
    expect(result.total_percentage).toBe('0.000000');
    expect(result.weights.every((w) => w.weight_percentage === '0.000000')).toBe(true);
  });

  it('treats an invalid base as zero and flags it', () => {
    expect(isValidBase('abc')).toBe(false);
    expect(isValidBase('-3')).toBe(false);
    expect(isValidBase('')).toBe(true);
    expect(isValidBase('4.5')).toBe(true);
    expect(normaliseWeights([base('a', 'abc'), base('b', '5')]).weights[1].weight_percentage).toBe(
      '100.000000',
    );
  });

  it('builds the payload with blank as zero and optionally drops zero bases', () => {
    const inputs = [base('a', '4,5'), base('b', ''), base('c', '0')];

    expect(basesPayload(inputs)).toEqual([
      { project_id: 'a', raw_base_value: '4.5' },
      { project_id: 'b', raw_base_value: '0' },
      { project_id: 'c', raw_base_value: '0' },
    ]);
    expect(basesPayload(inputs, false)).toEqual([{ project_id: 'a', raw_base_value: '4.5' }]);
  });

  it('merges the saved bases with the jobs of the period', () => {
    expect(
      weightInputsOf(
        ['a', 'b'],
        [{ project_id: 'b', raw_base_value: '12.00', weight_percentage: '100.000000' }],
      ),
    ).toEqual([base('a', ''), base('b', '12.00')]);
  });
});

describe('pool form helpers', () => {
  it('parses account filters from lines, commas and semicolons without duplicates', () => {
    expect(parseAccountCodes('6100*\n6200, 6100*;6300')).toEqual(['6100*', '6200', '6300']);
    expect(parseAccountCodes('  ')).toEqual([]);
  });

  it('accepts a code or a trailing star prefix only', () => {
    expect(accountCodesValid(['6100*', '6200.10', 'A_1-2'])).toBe(true);
    expect(accountCodesValid(['*61'])).toBe(false);
    expect(accountCodesValid(['61*00'])).toBe(false);
    expect(accountMatches('61*', '6100')).toBe(true);
    expect(accountMatches('61*', '5100')).toBe(false);
    expect(accountMatches('6100', '61000')).toBe(false);
  });

  it('validates the form value like the API request', () => {
    const valid = { ...DEFAULT_POOL_FORM, code: 'WORKSHOP', name: 'Workshop' };

    expect(isPoolFormValid(valid)).toBe(true);
    expect(isPoolFormValid({ ...valid, code: '' })).toBe(false);
    expect(isPoolFormValid({ ...valid, code: 'bad code' })).toBe(false);
    expect(isPoolFormValid({ ...valid, name: '  ' })).toBe(false);
    expect(isPoolFormValid({ ...valid, account_codes: '*x' })).toBe(false);
    expect(isPoolFormValid({ ...valid, fallback_driver_type: valid.driver_type })).toBe(false);
  });

  it('round trips a pool through the form into the payload', () => {
    const form = poolFormOf(poolFixture());

    expect(form.account_codes).toBe('6100*\n6200');
    expect(poolPayloadOf(form)).toMatchObject({
      code: 'WORKSHOP',
      cost_tier: 'industrial_overhead',
      driver_type: 'machine_hours',
      fallback_driver_type: 'direct_labor_hours',
      source_account_codes: ['6100*', '6200'],
      description: null,
      is_active: true,
    });
    expect(poolFormOf(null)).toEqual(DEFAULT_POOL_FORM);
  });

  it('knows which allocation keys are manual', () => {
    expect(isManualDriver('machine_hours')).toBe(true);
    expect(isManualDriver('workshop_square_meters')).toBe(true);
    expect(isManualDriver('custom_weight_percentage')).toBe(true);
    expect(isManualDriver('direct_labor_hours')).toBe(false);
    expect(isManualDriver(null)).toBe(false);
  });
});

describe('periods, filters and problems', () => {
  it('builds month keys', () => {
    expect(monthKey(new Date(2026, 2, 15))).toBe('2026-03');
    expect(periodKey(2026, 12)).toBe('2026-12');
  });

  it('drops empty filters', () => {
    expect(activeFilters({ a: 'x', b: '', c: null, d: undefined, e: 0 })).toEqual({ a: 'x', e: 0 });
  });

  it('maps a warning code to its dictionary key', () => {
    expect(warningKey('no_eligible_jobs')).toBe('JOBCOST.ERR.NO_ELIGIBLE_JOBS');
  });

  it('reads the RFC 7807 body of a failed request', () => {
    const problem = problemOf(
      new HttpErrorResponse({ status: 422, error: { detail: 'Period locked', code: 'locked' } }),
    );

    expect(problem).toEqual({ code: 'locked', detail: 'Period locked', fields: [] });
    expect(
      problemOf(
        new HttpErrorResponse({ status: 422, error: { errors: { reason: ['Required'] } } }),
      ),
    ).toEqual({ code: null, detail: 'Required', fields: ['reason'] });
    expect(problemOf(new Error('boom'))).toEqual({ code: null, detail: null, fields: [] });
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  arcDash,
  blankToNull,
  clampPct,
  dispatchColor,
  errorKey,
  failureOf,
  formatDuration,
  gaugeColor,
  paretoGeometry,
  pointsAttribute,
  rangeFilters,
  scaleSeries,
  statusColors,
  toIsoDate,
  toNumber,
} from './iot-andon.util';

describe('iot-andon util', () => {
  it('clamps percentages into 0-100', () => {
    expect(clampPct(120)).toBe(100);
    expect(clampPct(-3)).toBe(0);
    expect(clampPct(null)).toBe(0);
    expect(clampPct(Number.NaN)).toBe(0);
    expect(clampPct(42.5)).toBe(42.5);
  });

  it('colours a gauge by threshold', () => {
    expect(gaugeColor(40)).toBe('#cf1322');
    expect(gaugeColor(70)).toBe('#d48806');
    expect(gaugeColor(90)).toBe('#237804');
  });

  it('computes the dash of a radial gauge', () => {
    const full = arcDash(100, 40);
    expect(full.gap).toBeCloseTo(0);
    const half = arcDash(50, 40);
    expect(half.length).toBeCloseTo(half.gap);
  });

  it('formats durations', () => {
    expect(formatDuration(65)).toBe('1m 05s');
    expect(formatDuration(3725)).toBe('1h 02m 05s');
    expect(formatDuration(-5)).toBe('0m 00s');
  });

  it('picks status colours and falls back to offline', () => {
    expect(statusColors('UNPLANNED_BREAKDOWN')[0]).toBe('#cf1322');
    expect(statusColors('???')).toEqual(statusColors('OFFLINE'));
  });

  it('colours dispatch statuses', () => {
    expect(dispatchColor('ACKNOWLEDGED')).toBe('green');
    expect(dispatchColor('FAILED')).toBe('red');
    expect(dispatchColor('QUEUED')).toBe('gold');
  });

  it('converts decimals', () => {
    expect(toNumber('12.50')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
  });

  it('trims blanks to null', () => {
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' ns=2;s=Run ')).toBe('ns=2;s=Run');
  });

  it('formats dates and range filters', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(rangeFilters([new Date(2026, 0, 1), new Date(2026, 0, 31)])).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(rangeFilters([])).toEqual({});
  });

  it('scales a series to the box and centres a flat one', () => {
    const points = scaleSeries([0, 10], 100, 50, 0);
    expect(points[0]).toEqual({ x: 0, y: 50 });
    expect(points[1]).toEqual({ x: 100, y: 0 });
    expect(scaleSeries([5, 5], 100, 50, 0).every((p) => p.y === 25)).toBe(true);
    expect(scaleSeries([], 100, 50)).toEqual([]);
    expect(pointsAttribute([{ x: 1, y: 2.5 }])).toBe('1.0,2.5');
  });

  it('builds the Pareto geometry: tallest bar first, line reaching 100 %', () => {
    const { bars, line } = paretoGeometry(
      [
        { seconds: 600, cumulative_pct: 75 },
        { seconds: 200, cumulative_pct: 100 },
      ],
      200,
      100,
      0,
    );
    expect(bars[0].h).toBe(100);
    expect(bars[1].h).toBeCloseTo(33.33, 1);
    expect(line[1].y).toBe(0);
    expect(paretoGeometry([], 200, 100)).toEqual({ bars: [], line: [] });
  });

  it('maps an API problem to a translation key', async () => {
    expect(errorKey('gateway_not_found')).toBe('iot.error.gateway_not_found');
    expect(errorKey(null)).toBe('iot.error.generic');

    const outcome = await failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { code: 'validation_failed', errors: { code: ['taken'] } },
      }),
    );
    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('iot.error.validation_failed');
    expect(outcome.detail).toBe('taken');
    expect((await failureOf(new Error('x'))).errorKey).toBe('iot.error.generic');
  });
});

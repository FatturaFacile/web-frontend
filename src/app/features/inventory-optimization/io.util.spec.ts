import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { IoPolicyPayload, IoSeasonalityPoint, IoServiceLevels, IoTransfer } from '@core';
import {
  approvableIds,
  apiMessage,
  failure,
  normalizeLevels,
  pendingSavings,
  policyErrors,
  quadrantOf,
  sameLevels,
  seasonBars,
  success,
} from './io.util';

const levels = (value: number): IoServiceLevels => ({
  AX: value,
  AY: value,
  AZ: value,
  BX: value,
  BY: value,
  BZ: value,
  CX: value,
  CY: value,
  CZ: value,
});

const policy = (overrides: Partial<IoPolicyPayload> = {}): IoPolicyPayload => ({
  warehouse_id: null,
  abc_criterion: 'revenue',
  abc_a_pct: 80,
  abc_b_pct: 15,
  abc_c_pct: 5,
  lookback_months: 12,
  xyz_x_max_cv: 0.5,
  xyz_y_max_cv: 1,
  intermittent_zero_ratio: 0.6,
  croston_alpha: 0.2,
  service_levels: levels(95),
  excess_stock_days: 60,
  ordering_cost: 50,
  holding_cost_rate_pct: 20,
  review_period_days: 30,
  default_lead_time_days: 14,
  is_active: true,
  ...overrides,
});

const transfer = (id: string, status: IoTransfer['status'], savings: number): IoTransfer =>
  ({ id, status, estimated_po_savings: savings }) as IoTransfer;

describe('inventory optimization helpers', () => {
  it('builds the quadrant of a class pair', () => {
    expect(quadrantOf('B', 'Y')).toBe('BY');
  });

  it('compares and normalizes service levels', () => {
    expect(sameLevels(levels(95), levels(95))).toBe(true);
    expect(sameLevels(levels(95), { ...levels(95), AX: 99 })).toBe(false);
    expect(normalizeLevels({ AX: '98.5' }).AX).toBe(98.5);
    expect(normalizeLevels({}).CZ).toBe(0);
  });

  it('adds up only the savings of the pending proposals', () => {
    const rows = [
      transfer('a', 'PENDING', 100.5),
      transfer('b', 'APPROVED', 50),
      transfer('c', 'PENDING', 20),
    ];
    expect(pendingSavings(rows)).toBeCloseTo(120.5);
    expect(approvableIds(rows, new Set(['a', 'b']))).toEqual(['a']);
  });

  it('draws one bar per month with the average month on the baseline', () => {
    const points = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      seasonality_index: index === 6 ? 1.5 : 1,
      historical_avg_demand: 0,
      de_seasonalized_demand: 0,
    })) as IoSeasonalityPoint[];
    const bars = seasonBars(points, 360, 120);

    expect(bars).toHaveLength(12);
    expect(bars[6].height).toBeCloseTo(120);
    expect(bars[0].height).toBeCloseTo(80);
    expect(bars[0].baseline).toBeCloseTo(40);
    expect(bars[0].y + bars[0].height).toBeCloseTo(120);
  });

  it('validates the ABC shares, the XYZ order, the Croston alpha and the service levels', () => {
    expect(policyErrors(policy())).toEqual([]);
    expect(policyErrors(policy({ abc_c_pct: 6 }))).toContain('MEIO.UI.policy.abcSum');
    expect(policyErrors(policy({ xyz_y_max_cv: 0.5 }))).toContain('MEIO.UI.policy.xyzOrder');
    expect(policyErrors(policy({ croston_alpha: 0.5 }))).toContain('MEIO.UI.policy.range');
    expect(policyErrors(policy({ service_levels: levels(100) }))).toContain('MEIO.UI.policy.range');
  });

  it('turns a refusal into feedback: forbidden, the text of the API or the default key', () => {
    expect(failure(new HttpErrorResponse({ status: 403 }))).toEqual({
      type: 'error',
      key: 'MEIO.UI.error.forbidden',
    });
    const refused = new HttpErrorResponse({ status: 422, error: { detail: 'No stock.' } });
    expect(apiMessage(refused)).toBe('No stock.');
    expect(failure(refused)).toEqual({
      type: 'error',
      key: 'MEIO.UI.error.unknown',
      text: 'No stock.',
    });
    expect(failure(new Error('x'))).toEqual({ type: 'error', key: 'MEIO.UI.error.unknown' });
    expect(success('K', { a: 1 })).toEqual({ type: 'success', key: 'K', params: { a: 1 } });
  });
});

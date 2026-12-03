import { describe, expect, it } from 'vitest';
import { bucket, HORIZON, matrix, RCCP, row, SCHEDULE, VALIDATION } from './mps.fixtures';
import {
  buildChartModel,
  cellPolicy,
  hasReleaseFindings,
  horizonToPayload,
  loadState,
  metricValue,
  OVERLOAD_COLOR,
  pabState,
  parseQuantity,
  ROW_DEFS,
} from './mps.utils';

describe('cellPolicy', () => {
  it('is free in the liquid zone and warns in the slushy zone', () => {
    expect(cellPolicy(bucket(3))).toBe('free');
    expect(cellPolicy(bucket(1))).toBe('warn');
  });

  it('needs the management override in the frozen zone, for a locked bucket and for a released one', () => {
    expect(cellPolicy(bucket(0))).toBe('override');
    expect(cellPolicy(bucket(3, { is_manually_locked: true }))).toBe('override');
    expect(cellPolicy(bucket(3, { released_at: '2028-02-01T08:00:00+00:00' }))).toBe('override');
    expect(cellPolicy(bucket(3, { is_frozen: true }))).toBe('override');
  });
});

describe('metricValue', () => {
  const plan = row([
    { projected_available_balance_pab: 5 },
    { projected_available_balance_pab: 12, available_to_promise_atp: null },
  ]);

  it('opens the first bucket with the initial stock and the others with the balance of the bucket before', () => {
    expect(metricValue(plan, 0, 'onHand')).toBe(SCHEDULE.initial_on_hand_qty);
    expect(metricValue(plan, 1, 'onHand')).toBe(5);
    expect(metricValue(plan, 2, 'onHand')).toBe(12);
  });

  it('maps every line of the matrix to its bucket field', () => {
    expect(ROW_DEFS.map((def) => def.key)).toEqual([
      'onHand',
      'forecast',
      'firm',
      'net',
      'suggested',
      'confirmed',
      'pab',
      'atp',
    ]);
    expect(metricValue(plan, 1, 'forecast')).toBe(70);
    expect(metricValue(plan, 1, 'firm')).toBe(20);
    expect(metricValue(plan, 1, 'net')).toBe(70);
    expect(metricValue(plan, 1, 'suggested')).toBe(50);
    expect(metricValue(plan, 1, 'confirmed')).toBe(50);
    expect(metricValue(plan, 1, 'pab')).toBe(12);
    expect(metricValue(plan, 1, 'atp')).toBeNull();
  });

  it('only the forecast and the confirmed MPS lines are editable', () => {
    expect(ROW_DEFS.filter((def) => def.editable).map((def) => def.key)).toEqual([
      'forecast',
      'confirmed',
    ]);
  });

  it('is null outside the buckets', () => {
    expect(metricValue(plan, 9, 'pab')).toBeNull();
  });
});

describe('pabState', () => {
  it('flags a negative balance, a balance below the safety stock and a healthy one', () => {
    expect(pabState(SCHEDULE, -1)).toBe('negative');
    expect(pabState(SCHEDULE, 9)).toBe('low');
    expect(pabState(SCHEDULE, 10)).toBe('ok');
    expect(pabState({ ...SCHEDULE, safety_stock_qty: 0 }, 0)).toBe('ok');
  });
});

describe('loadState', () => {
  it('marks above 100 % as overloaded and from 85 % as high', () => {
    expect(loadState(100.1)).toBe('over');
    expect(loadState(100)).toBe('high');
    expect(loadState(85)).toBe('high');
    expect(loadState(60)).toBe('ok');
  });
});

describe('parseQuantity', () => {
  it('reads decimals with a comma or a point and rounds to four digits', () => {
    expect(parseQuantity('12,5')).toBe(12.5);
    expect(parseQuantity(' 7.12346 ')).toBe(7.1235);
    expect(parseQuantity('0')).toBe(0);
  });

  it('gives null for empty input and undefined for invalid or negative input', () => {
    expect(parseQuantity('  ')).toBeNull();
    expect(parseQuantity('abc')).toBeUndefined();
    expect(parseQuantity('-3')).toBeUndefined();
  });
});

describe('horizonToPayload', () => {
  it('copies the horizon and applies the patch', () => {
    const payload = horizonToPayload(HORIZON, { bucket_granularity: 'Monthly' });

    expect(payload.code).toBe('MPS-1');
    expect(payload.bucket_granularity).toBe('Monthly');
    expect(payload.frozen_time_fence_days).toBe(7);
    expect(payload).not.toHaveProperty('id');
  });
});

describe('hasReleaseFindings', () => {
  it('is true for negative balances, overloads and blocking findings only', () => {
    expect(hasReleaseFindings(VALIDATION)).toBe(true);
    expect(
      hasReleaseFindings({
        ...VALIDATION,
        negative_pab: [],
        rccp_overloads: [],
        below_safety_stock: [{ schedule_id: 's', item_code: 'x', period_start: 'd', pab: 1 }],
      }),
    ).toBe(false);
    expect(
      hasReleaseFindings({
        ...VALIDATION,
        negative_pab: [],
        rccp_overloads: [],
        blocking: ['nothing_to_release'],
      }),
    ).toBe(true);
  });
});

describe('buildChartModel', () => {
  it('draws one bar per work centre and bucket with a 100 % line', () => {
    const model = buildChartModel(RCCP, 960, 260);

    expect(model.bars).toHaveLength(2);
    expect(model.max).toBeGreaterThanOrEqual(140);
    expect(model.thresholdY).toBeLessThan(model.plotBottom);
    expect(model.thresholdY).toBeGreaterThan(model.plotTop);
    expect(model.labels).toHaveLength(2);
    expect(model.legend.map((entry) => entry.name)).toEqual(['Press']);
  });

  it('colours the overloaded bar red and makes it taller than the other', () => {
    const [normal, over] = buildChartModel(RCCP, 960, 260).bars;

    expect(over?.overloaded).toBe(true);
    expect(over?.color).toBe(OVERLOAD_COLOR);
    expect(normal?.color).not.toBe(OVERLOAD_COLOR);
    expect((over?.height ?? 0) > (normal?.height ?? 0)).toBe(true);
  });

  it('is empty without work centres', () => {
    const model = buildChartModel(
      { work_centers: [], overloaded_buckets: 0, generated_at: null },
      960,
      260,
    );

    expect(model.bars).toEqual([]);
    expect(model.labels).toEqual([]);
  });
});

describe('fixtures', () => {
  it('build a matrix with a column per bucket', () => {
    expect(matrix().columns).toHaveLength(4);
    expect(matrix().columns.map((column) => column.time_fence_zone)).toEqual([
      'Frozen',
      'Slushy',
      'Slushy',
      'Liquid',
    ]);
  });
});

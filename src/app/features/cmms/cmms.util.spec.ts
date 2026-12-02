import { HttpErrorResponse } from '@angular/common/http';
import { CmmsAssetTreeNode } from '@core';
import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  allowedChildLevels,
  costOption,
  currentMonthRange,
  descendantIds,
  elapsedMinutes,
  flattenTree,
  formatMinutes,
  healthColor,
  isOverdue,
  isoDate,
  levelRank,
  nextStates,
  openTimeLog,
  paretoOption,
  problemOf,
  toTreeOptions,
  upsert,
} from './cmms.util';

const node = (
  id: string,
  children: CmmsAssetTreeNode[] = [],
  overrides: Partial<CmmsAssetTreeNode> = {},
): CmmsAssetTreeNode => ({
  id,
  parent_id: null,
  code: `C-${id}`,
  name: `Asset ${id}`,
  asset_level: 'machine',
  operational_status: 'active',
  criticality: 'medium',
  depth: 0,
  open_work_orders: 0,
  children,
  ...overrides,
});

describe('cmms util', () => {
  it('reads the localised refusal of the API', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { detail: 'Asset has children', code: 'HAS_CHILDREN' },
    });
    expect(problemOf(error)).toEqual({
      code: 'HAS_CHILDREN',
      detail: 'Asset has children',
      fields: [],
    });

    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { code: ['Taken'] } },
    });
    expect(problemOf(validation)).toEqual({ code: null, detail: 'Taken', fields: ['code'] });
    expect(problemOf(new Error('x'))).toEqual({ code: null, detail: null, fields: [] });
  });

  it('upserts at the head and replaces in place', () => {
    expect(upsert([{ id: 'a' }, { id: 'b' }], { id: 'c' }).map((item) => item.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(upsert([{ id: 'a', v: 1 }], { id: 'a', v: 2 })).toEqual([{ id: 'a', v: 2 }]);
  });

  it('formats dates and the month range', () => {
    expect(isoDate(new Date(2026, 1, 3))).toBe('2026-02-03');
    expect(currentMonthRange(new Date(2026, 1, 10))).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });

  it('drops empty filters', () => {
    expect(activeFilters({ a: 1, b: '', c: null, d: undefined, e: false })).toEqual({
      a: 1,
      e: false,
    });
  });

  it('orders the five levels and only allows deeper children', () => {
    expect(levelRank('plant')).toBeLessThan(levelRank('component'));
    expect(allowedChildLevels(null)).toHaveLength(5);
    expect(allowedChildLevels('machine')).toEqual(['sub_assembly', 'component']);
    expect(allowedChildLevels('component')).toEqual([]);
  });

  it('flattens the tree and finds the descendants', () => {
    const tree = [node('1', [node('2', [node('3')]), node('4')]), node('5')];

    expect(flattenTree(tree).map((item) => item.id)).toEqual(['1', '2', '3', '4', '5']);
    expect([...descendantIds(tree, '2')].sort()).toEqual(['2', '3']);
    expect(descendantIds(tree, 'missing').size).toBe(0);
  });

  it('builds the tree options with the title, leaf flag and expanded roots', () => {
    const options = toTreeOptions([node('1', [node('2', [], { depth: 1 })])]);

    expect(options[0]).toMatchObject({
      key: '1',
      title: 'C-1 — Asset 1',
      isLeaf: false,
      expanded: true,
    });
    expect(options[0]?.children[0]).toMatchObject({ key: '2', isLeaf: true, expanded: false });
  });

  it('offers the next states of a work order, preferring the ones of the API', () => {
    expect(nextStates('draft')).toEqual(['open', 'cancelled']);
    expect(nextStates('closed')).toEqual([]);
    expect(nextStates('open', ['scheduled'])).toEqual(['scheduled']);
  });

  it('flags only the open work orders past their due date', () => {
    const today = new Date(2026, 5, 10);
    expect(isOverdue('2026-06-09', 'open', today)).toBe(true);
    expect(isOverdue('2026-06-10', 'open', today)).toBe(false);
    expect(isOverdue('2026-06-01', 'completed', today)).toBe(false);
    expect(isOverdue(null, 'open', today)).toBe(false);
  });

  it('formats minutes and the running timer', () => {
    expect(formatMinutes(125)).toBe('2:05');
    expect(formatMinutes(null)).toBe('—');
    expect(elapsedMinutes('2026-01-01T10:00:00Z', new Date('2026-01-01T11:30:00Z'))).toBe(90);
    expect(elapsedMinutes('2026-01-01T10:00:00Z', new Date('2026-01-01T09:00:00Z'))).toBe(0);
    expect(openTimeLog([{ ended_at: '2026-01-01' }, { ended_at: null }])).toEqual({
      ended_at: null,
    });
    expect(openTimeLog(undefined)).toBeNull();
  });

  it('colours the stock health', () => {
    expect(healthColor('ok')).toBe('green');
    expect(healthColor('low')).toBe('orange');
    expect(healthColor('critical')).toBe('red');
  });

  it('builds the chart options', () => {
    const pareto = paretoOption(
      [{ id: 'a', label: 'Press', count: 3, downtime_minutes: 90, cumulative_percentage: 60 }],
      'Failures',
      'Cumulative',
    ) as {
      series: { data: number[] }[];
    };
    expect(pareto.series[0]?.data).toEqual([3]);
    expect(pareto.series[1]?.data).toEqual([60]);

    const cost = costOption(
      { by_asset: [], by_month: [{ month: '2026-01', labor: 10, parts: 5, total: 15 }] },
      'Labor',
      'Parts',
    ) as {
      series: { data: number[] }[];
    };
    expect(cost.series.map((series) => series.data)).toEqual([[10], [5]]);
    expect(
      (costOption(null, 'a', 'b') as { series: { data: number[] }[] }).series[0]?.data,
    ).toEqual([]);
  });
});

import { IaBabMatrix, IaCostCenter, IaRun, IaSankey, IaVarianceCenter } from '@core';
import { describe, expect, it } from 'vitest';
import {
  babTotal,
  babValue,
  costCenterTree,
  isAdditiveRow,
  monthOptions,
  periodRequest,
  rateGap,
  round,
  sankeyChart,
  varianceChart,
  varianceClass,
  yearOptions,
} from './industrial-accounting.util';

function center(id: string, parentId: string | null): IaCostCenter {
  return {
    id,
    parent_id: parentId,
    code: id,
    name: id,
    category: 'ProductionDirect',
  } as IaCostCenter;
}

const matrix: IaBabMatrix = {
  run: {} as IaRun,
  columns: [],
  transfers: [],
  rows: [
    { key: 'total', values: { a: 2750, b: 3750 } },
    { key: 'secondary_ceded', values: { a: -1000, b: 0 } },
    { key: 'actual_rate', values: { a: 3.4375, b: 4 } },
  ],
};

describe('industrial accounting utilities', () => {
  it('builds the period request of a run with the ERP collection on', () => {
    expect(periodRequest(2027, 3, 'CH_BAB_FER', 'RECIPROCAL_MATRIX')).toEqual({
      period_year: 2027,
      period_month: 3,
      accounting_standard: 'CH_BAB_FER',
      allocation_method: 'RECIPROCAL_MATRIX',
      collect_from_erp: true,
    });
  });

  it('reads a BAB cell, treats a missing one as zero and sums the additive rows only', () => {
    expect(babValue(matrix, 'total', 'a')).toBe(2750);
    expect(babValue(matrix, 'total', 'zzz')).toBe(0);
    expect(babValue(matrix, 'nope', 'a')).toBe(0);
    expect(babTotal(matrix, 'total')).toBe(6500);
    expect(babTotal(matrix, 'secondary_ceded')).toBe(-1000);
    expect(babTotal(matrix, 'actual_rate')).toBe(0);
    expect(isAdditiveRow('actual_rate')).toBe(false);
    expect(isAdditiveRow('total')).toBe(true);
  });

  it('computes the gap between the actual and the standard rate', () => {
    expect(rateGap(3.4375, 5)).toBe(-1.5625);
    expect(rateGap(6, 5)).toBe(1);
  });

  it('orders the cost center tree parents first with the depth and keeps orphans as roots', () => {
    const tree = costCenterTree([
      center('c', 'b'),
      center('a', null),
      center('b', 'a'),
      center('orphan', 'gone'),
    ]);

    expect(tree.map((n) => [n.center.id, n.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['orphan', 0],
    ]);
  });

  it('classifies the sign of a variance (negative is favorable)', () => {
    expect(varianceClass(-5)).toBe('favorable');
    expect(varianceClass(5)).toBe('unfavorable');
    expect(varianceClass(0)).toBe('neutral');
  });

  it('draws one stacked bar series per variance with the center codes on the axis', () => {
    const centers = [
      {
        code: 'P1',
        price_variance: -1250,
        efficiency_variance: 100,
        volume_absorption_variance: 400,
      },
      { code: 'P2', price_variance: 10, efficiency_variance: 0, volume_absorption_variance: 0 },
    ] as IaVarianceCenter[];

    const option = varianceChart(centers, {
      price: 'Price',
      efficiency: 'Efficiency',
      volume: 'Volume',
    }) as {
      xAxis: { data: string[] };
      series: { name: string; data: number[] }[];
    };

    expect(option.xAxis.data).toEqual(['P1', 'P2']);
    expect(option.series.map((s) => s.name)).toEqual(['Price', 'Efficiency', 'Volume']);
    expect(option.series[0]?.data).toEqual([-1250, 10]);
  });

  it('feeds the Sankey with the node ids as names and the links as they are', () => {
    const sankey: IaSankey = {
      run_id: 'r',
      nodes: [
        { id: 'primary:payables', kind: 'primary', label: 'payables' },
        { id: 'center:1', kind: 'center', label: 'P1' },
      ],
      links: [{ source: 'primary:payables', target: 'center:1', value: 100 }],
    };

    const option = sankeyChart(sankey, (node) => node.label.toUpperCase()) as {
      series: { data: { name: string; label: { formatter: () => string } }[]; links: unknown[] }[];
    };

    expect(option.series[0]?.data.map((d) => d.name)).toEqual(['primary:payables', 'center:1']);
    expect(option.series[0]?.data[1]?.label.formatter()).toBe('P1');
    expect(option.series[0]?.links).toEqual(sankey.links);
  });

  it('rounds half up and lists the months and a window of years', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(monthOptions()).toHaveLength(12);
    expect(yearOptions(2027)).toEqual([2023, 2024, 2025, 2026, 2027, 2028, 2029]);
  });
});

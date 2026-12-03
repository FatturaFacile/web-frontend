import {
  IaAccountingStandard,
  IaAllocationMethod,
  IaBabMatrix,
  IaCostCenter,
  IaRunRequest,
  IaSankey,
  IaVarianceCenter,
} from '@core';
import type { EChartsCoreOption } from 'echarts/core';

export const IA_MODULE = 'industrial_costing';

export const IA_STANDARDS: readonly IaAccountingStandard[] = ['CH_BAB_FER', 'IT_OIC13'];
export const IA_METHODS: readonly IaAllocationMethod[] = ['STEP_DOWN', 'RECIPROCAL_MATRIX'];

/** The rows of the BAB sheet in display order; the key is also the suffix of the label key `ica.bab.row.<key>`. */
export const IA_BAB_ROWS = [
  'primary_fixed',
  'primary_variable',
  'kalkulatorische',
  'secondary_received',
  'secondary_ceded',
  'total',
  'actual_hours',
  'standard_hours',
  'normal_hours',
  'actual_rate',
  'standard_rate',
] as const;

export type IaBabRowKey = (typeof IA_BAB_ROWS)[number];

/** Rows that are hours or rates, not money: they are not summed in the total column. */
const NON_ADDITIVE_ROWS: ReadonlySet<string> = new Set(['actual_rate', 'standard_rate']);

export function isAdditiveRow(key: string): boolean {
  return !NON_ADDITIVE_ROWS.has(key);
}

export function periodRequest(
  year: number,
  month: number,
  standard: IaAccountingStandard,
  method: IaAllocationMethod,
): IaRunRequest {
  return {
    period_year: year,
    period_month: month,
    accounting_standard: standard,
    allocation_method: method,
    collect_from_erp: true,
  };
}

/** The value of a BAB row in a column; absent cells are zero. */
export function babValue(matrix: IaBabMatrix, rowKey: string, costCenterId: string): number {
  return matrix.rows.find((row) => row.key === rowKey)?.values[costCenterId] ?? 0;
}

/** Sum of a BAB row over all the centers (rates are not summed). */
export function babTotal(matrix: IaBabMatrix, rowKey: string): number {
  if (!isAdditiveRow(rowKey)) {
    return 0;
  }

  const row = matrix.rows.find((r) => r.key === rowKey);

  return row === undefined
    ? 0
    : round(
        Object.values(row.values).reduce((sum, v) => sum + v, 0),
        4,
      );
}

/** Rate drift of a production center: positive when the actual hourly rate is above the standard (unfavorable). */
export function rateGap(actualRate: number, standardRate: number): number {
  return round(actualRate - standardRate, 6);
}

/** A cost center tree, parents first, with the depth of every node (orphans are roots). */
export function costCenterTree(centers: IaCostCenter[]): { center: IaCostCenter; depth: number }[] {
  const ids = new Set(centers.map((c) => c.id));
  const children = new Map<string | null, IaCostCenter[]>();

  for (const center of centers) {
    const parent = center.parent_id !== null && ids.has(center.parent_id) ? center.parent_id : null;
    children.set(parent, [...(children.get(parent) ?? []), center]);
  }

  const out: { center: IaCostCenter; depth: number }[] = [];
  const visit = (parent: string | null, depth: number): void => {
    for (const center of children.get(parent) ?? []) {
      out.push({ center, depth });
      visit(center.id, depth + 1);
    }
  };

  visit(null, 0);

  return out;
}

export function varianceClass(value: number): 'favorable' | 'unfavorable' | 'neutral' {
  if (value === 0) {
    return 'neutral';
  }

  return value < 0 ? 'favorable' : 'unfavorable';
}

export function varianceChart(
  centers: IaVarianceCenter[],
  labels: { price: string; efficiency: string; volume: string },
): EChartsCoreOption {
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { data: [labels.price, labels.efficiency, labels.volume] },
    grid: { left: 48, right: 16, top: 40, bottom: 32 },
    xAxis: { type: 'category', data: centers.map((c) => c.code) },
    yAxis: { type: 'value' },
    series: [
      {
        name: labels.price,
        type: 'bar',
        stack: 'variance',
        data: centers.map((c) => c.price_variance),
      },
      {
        name: labels.efficiency,
        type: 'bar',
        stack: 'variance',
        data: centers.map((c) => c.efficiency_variance),
      },
      {
        name: labels.volume,
        type: 'bar',
        stack: 'variance',
        data: centers.map((c) => c.volume_absorption_variance),
      },
    ],
  };
}

/** ECharts option of the cost flow Sankey; `kindLabels` translates the node kinds of the primary nodes. */
export function sankeyChart(
  sankey: IaSankey,
  label: (node: IaSankey['nodes'][number]) => string,
): EChartsCoreOption {
  return {
    tooltip: { trigger: 'item', triggerOn: 'mousemove' },
    series: [
      {
        type: 'sankey',
        left: 8,
        right: 120,
        top: 8,
        bottom: 8,
        draggable: false,
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', curveness: 0.5 },
        data: sankey.nodes.map((node) => ({
          name: node.id,
          label: { formatter: () => label(node) },
        })),
        links: sankey.links,
      },
    ],
  };
}

export function round(value: number, digits: number): number {
  const factor = 10 ** digits;

  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function monthOptions(): number[] {
  return Array.from({ length: 12 }, (_, i) => i + 1);
}

export function yearOptions(center: number = new Date().getFullYear()): number[] {
  return Array.from({ length: 7 }, (_, i) => center - 4 + i);
}

/** Downloads a blob under a file name (the export endpoints answer with the file). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

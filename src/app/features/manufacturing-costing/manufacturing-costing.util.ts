import {
  MfcAllocationMethod,
  MfcBucketKey,
  MfcExportDataset,
  MfcExportFormat,
  MfcKpis,
  MfcLedgerStatus,
  MfcManualEntryType,
  MfcNode,
  MfcParetoDimension,
  MfcParetoEntry,
  MfcProductType,
  MfcReportFilters,
  MfcSettlementPlan,
  MfcValuationMethod,
  MfcValuationStandard,
  MfcVarianceColumn,
  MfcVersionStatus,
  MfcWipRow,
  MfcWipTotals,
} from '@core';

/** Module keys of the permission mirror: the module itself, and the two abilities the API reserves to finance. */
export const MFC_MODULE = 'manufacturing_costing';
export const MFC_FREEZE_MODULE = 'manufacturing_costing_freeze';
export const MFC_SETTLE_MODULE = 'manufacturing_costing_settle';

export const MFC_VERSION_STATUSES: readonly MfcVersionStatus[] = [
  'simulated',
  'frozen_active',
  'archived',
];
export const MFC_STANDARDS: readonly MfcValuationStandard[] = [
  'swiss_co_fer17',
  'italian_oic13_tuir',
];
export const MFC_VALUATION_METHODS: readonly MfcValuationMethod[] = [
  'actual_cost',
  'standard_cost',
];
export const MFC_LEDGER_STATUSES: readonly MfcLedgerStatus[] = [
  'open',
  'wip_active',
  'settled_closed',
];
export const MFC_ENTRY_TYPES = [
  'material_issue',
  'material_return',
  'labor_time',
  'machine_time',
  'subcontracting_receipt',
  'overhead_absorption',
  'by_product_recovery',
  'wip_settlement',
  'variance_posting',
] as const;
export const MFC_MANUAL_ENTRY_TYPES: readonly MfcManualEntryType[] = [
  'labor_time',
  'machine_time',
  'overhead_absorption',
  'by_product_recovery',
];
export const MFC_ALLOCATION_METHODS: readonly MfcAllocationMethod[] = [
  'relative_sales_value',
  'net_realizable_value',
  'physical_quantity',
  'fixed_percentage',
];
export const MFC_PRODUCT_TYPES: readonly MfcProductType[] = [
  'main_product',
  'co_product',
  'by_product',
];
export const MFC_VARIANCE_COLUMNS: readonly MfcVarianceColumn[] = [
  'material_usage_variance',
  'material_price_variance',
  'scrap_yield_variance',
  'labor_efficiency_variance',
  'labor_rate_variance',
  'machine_efficiency_variance',
  'machine_rate_variance',
  'subcontracting_variance',
  'overhead_absorption_variance',
];
export const MFC_BUCKET_KEYS: readonly MfcBucketKey[] = [
  'material',
  'labor',
  'machine',
  'subcontracting',
  'overhead',
];
export const MFC_PARETO_DIMENSIONS: readonly MfcParetoDimension[] = [
  'category',
  'work_center',
  'department',
  'item',
];
export const MFC_EXPORT_FORMATS: readonly MfcExportFormat[] = ['csv', 'xlsx', 'pdf', 'json'];
/** The ledger and rollup statuses an order list can be filtered by. */
export const MFC_ORDER_FILTER_STATUSES: readonly MfcLedgerStatus[] = MFC_LEDGER_STATUSES;

/** The amount of a decimal string or a number; missing or malformed values are zero. */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  const parsed = typeof value === 'number' ? value : Number(value);

  return Number.isFinite(parsed) ? parsed : 0;
}

export function round(value: number, digits: number): number {
  const factor = 10 ** digits;

  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Variance sign convention of the module: positive = unfavorable (actual above standard), negative = favorable. */
export function varianceClass(value: number): 'favorable' | 'unfavorable' | 'neutral' {
  if (value === 0) {
    return 'neutral';
  }

  return value < 0 ? 'favorable' : 'unfavorable';
}

export function versionStatusColor(status: MfcVersionStatus): string {
  switch (status) {
    case 'frozen_active':
      return 'green';
    case 'simulated':
      return 'gold';
    default:
      return 'default';
  }
}

export function ledgerStatusColor(status: MfcLedgerStatus): string {
  switch (status) {
    case 'settled_closed':
      return 'green';
    case 'wip_active':
      return 'blue';
    default:
      return 'default';
  }
}

interface LedgerAmounts {
  planned_material_cost: number;
  planned_labor_cost: number;
  planned_machine_cost: number;
  planned_subcontracting_cost: number;
  planned_overhead_cost: number;
  actual_material_cost: number;
  actual_labor_cost: number;
  actual_machine_cost: number;
  actual_subcontracting_cost: number;
  applied_overhead_cost: number;
}

/** Planned (standard) cost charged to the order ledger: the five buckets. */
export function ledgerPlannedTotal(ledger: LedgerAmounts): number {
  return round(
    ledger.planned_material_cost +
      ledger.planned_labor_cost +
      ledger.planned_machine_cost +
      ledger.planned_subcontracting_cost +
      ledger.planned_overhead_cost,
    4,
  );
}

/** Actual cost charged to the order ledger: the five buckets. */
export function ledgerActualTotal(ledger: LedgerAmounts): number {
  return round(
    ledger.actual_material_cost +
      ledger.actual_labor_cost +
      ledger.actual_machine_cost +
      ledger.actual_subcontracting_cost +
      ledger.applied_overhead_cost,
    4,
  );
}

/** A settlement is possible while the order is completed and its ledger is not settled yet. */
export function canSettleOrder(
  orderStatus: string | null | undefined,
  isSettled: boolean,
): boolean {
  return orderStatus === 'completed' && !isSettled;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Rollup tree
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface MfcTreeNode {
  node: MfcNode;
  children: MfcTreeNode[];
}

export interface MfcTreeRow {
  node: MfcNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

const bySequence = (a: MfcNode, b: MfcNode): number => a.level - b.level || a.sequence - b.sequence;

/**
 * Builds the hierarchy of a flat list of rollup nodes (parent links). Nodes whose parent is not in the list are roots; with `rootItemId` only the
 * trees of that root item are kept. The build is cycle-safe: a node is attached once.
 */
export function buildTree(nodes: readonly MfcNode[], rootItemId?: string | null): MfcTreeNode[] {
  const wrappers = new Map<string, MfcTreeNode>(
    nodes.map((n) => [n.id, { node: n, children: [] }]),
  );
  const roots: MfcTreeNode[] = [];
  const attached = new Set<string>();

  for (const wrapper of [...wrappers.values()].sort((a, b) => bySequence(a.node, b.node))) {
    const parent =
      wrapper.node.parent_node_id === null ? undefined : wrappers.get(wrapper.node.parent_node_id);

    if (attached.has(wrapper.node.id)) {
      continue;
    }

    attached.add(wrapper.node.id);

    if (parent === undefined || parent === wrapper) {
      roots.push(wrapper);
    } else {
      parent.children.push(wrapper);
    }
  }

  return rootItemId === undefined || rootItemId === null || rootItemId === ''
    ? roots
    : roots.filter((r) => r.node.root_item_id === rootItemId || r.node.item_id === rootItemId);
}

/** The root items of a rollup, one per tree. */
export function rootItems(
  nodes: readonly MfcNode[],
): { itemId: string; label: string; total: number }[] {
  return buildTree(nodes)
    .filter((r) => r.node.node_type === 'item')
    .map((r) => ({
      itemId: r.node.root_item_id,
      label: r.node.label ?? r.node.root_item_id,
      total: r.node.total_standard_unit_cost,
    }));
}

/** Ids of the nodes that have children (the rows that can be expanded). */
export function expandableIds(tree: readonly MfcTreeNode[]): string[] {
  const ids: string[] = [];
  const visit = (items: readonly MfcTreeNode[]): void => {
    for (const item of items) {
      if (item.children.length > 0) {
        ids.push(item.node.id);
        visit(item.children);
      }
    }
  };

  visit(tree);

  return ids;
}

/** The rows to display: a node is visible when all its ancestors are expanded. */
export function flattenTree(
  tree: readonly MfcTreeNode[],
  expanded: ReadonlySet<string>,
): MfcTreeRow[] {
  const rows: MfcTreeRow[] = [];
  const visit = (items: readonly MfcTreeNode[], depth: number): void => {
    for (const item of items) {
      const isOpen = expanded.has(item.node.id);

      rows.push({
        node: item.node,
        depth,
        hasChildren: item.children.length > 0,
        expanded: isOpen,
      });

      if (isOpen) {
        visit(item.children, depth + 1);
      }
    }
  };

  visit(tree, 0);

  return rows;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Cost composition
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface MfcCostParts {
  component_material_cost: number;
  direct_labor_cost: number;
  machine_run_and_setup_cost: number;
  subcontracting_cost: number;
  manufacturing_overhead_surcharge: number;
  co_product_by_product_credit: number;
}

export const MFC_COST_PARTS: readonly { key: MfcBucketKey; field: keyof MfcCostParts }[] = [
  { key: 'material', field: 'component_material_cost' },
  { key: 'labor', field: 'direct_labor_cost' },
  { key: 'machine', field: 'machine_run_and_setup_cost' },
  { key: 'subcontracting', field: 'subcontracting_cost' },
  { key: 'overhead', field: 'manufacturing_overhead_surcharge' },
];

/** Fill of every cost part in the composition bar and the legends. */
export const MFC_BUCKET_COLORS: Readonly<Record<MfcBucketKey, string>> = {
  material: '#1677ff',
  labor: '#13c2c2',
  machine: '#722ed1',
  subcontracting: '#fa8c16',
  overhead: '#eb2f96',
};

export interface MfcCompositionSegment {
  key: MfcBucketKey;
  value: number;
  percent: number;
}

export interface MfcComposition {
  segments: MfcCompositionSegment[];
  /** Sum of the cost parts, before the co / by-product credit. */
  gross: number;
  credit: number;
  net: number;
}

/** Shares of the cost parts of a standard unit cost; the credit of co / by-products is reported apart and is not part of the stacked bar. */
export function compositionOf(parts: MfcCostParts): MfcComposition {
  const values = MFC_COST_PARTS.map(({ key, field }) => ({
    key,
    value: Math.max(0, parts[field]),
  }));
  const gross = round(
    values.reduce((sum, v) => sum + v.value, 0),
    6,
  );
  const credit = Math.abs(parts.co_product_by_product_credit);

  return {
    segments: values.map((v) => ({
      key: v.key,
      value: v.value,
      percent: gross > 0 ? round((v.value / gross) * 100, 2) : 0,
    })),
    gross,
    credit,
    net: round(gross - credit, 6),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface ChartMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_MARGIN: ChartMargin = { top: 16, right: 16, bottom: 64, left: 64 };

export interface ChartTick {
  value: number;
  y: number;
}

export type WaterfallTone = 'total' | 'favorable' | 'unfavorable' | 'neutral';

export interface WaterfallBar {
  key: string;
  type: 'total' | 'delta';
  value: number;
  from: number;
  to: number;
  x: number;
  y: number;
  width: number;
  height: number;
  tone: WaterfallTone;
  /** Center of the bar, where its label is anchored. */
  cx: number;
}

export interface WaterfallGeometry {
  bars: WaterfallBar[];
  ticks: ChartTick[];
  zeroY: number;
  plotLeft: number;
  plotRight: number;
  width: number;
  height: number;
}

function linearTicks(
  min: number,
  max: number,
  count: number,
  y: (v: number) => number,
): ChartTick[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const value = min + ((max - min) * i) / count;

    return { value: round(value, 2), y: y(value) };
  });
}

/**
 * Geometry of a waterfall: `total` steps are bars from zero, `delta` steps float from the running total. A delta above zero is unfavorable (cost
 * above standard, red) and one below zero favorable (green).
 */
export function waterfallGeometry(
  steps: readonly { key: string; type: 'total' | 'delta'; value: number }[],
  width: number,
  height: number,
  margin: ChartMargin = DEFAULT_MARGIN,
): WaterfallGeometry {
  let running = 0;
  const spans = steps.map((step) => {
    const from = step.type === 'total' ? 0 : running;
    const to = step.type === 'total' ? step.value : running + step.value;

    running = to;

    return { step, from, to };
  });
  const extremes = spans.flatMap((s) => [s.from, s.to]);
  const min = Math.min(0, ...extremes);
  const max = Math.max(0, ...extremes);
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = Math.max(1, height - margin.top - margin.bottom);
  const range = max - min === 0 ? 1 : max - min;
  const y = (value: number): number => margin.top + ((max - value) / range) * plotHeight;
  const band = steps.length === 0 ? plotWidth : plotWidth / steps.length;
  const barWidth = band * 0.68;

  return {
    bars: spans.map(({ step, from, to }, index) => {
      const x = margin.left + index * band + (band - barWidth) / 2;
      const top = Math.min(y(from), y(to));

      return {
        key: step.key,
        type: step.type,
        value: step.value,
        from,
        to,
        x,
        y: top,
        width: barWidth,
        height: Math.abs(y(from) - y(to)),
        tone: step.type === 'total' ? 'total' : deltaTone(step.value),
        cx: x + barWidth / 2,
      };
    }),
    ticks: linearTicks(min, max, 4, y),
    zeroY: y(0),
    plotLeft: margin.left,
    plotRight: margin.left + plotWidth,
    width,
    height,
  };
}

function deltaTone(value: number): WaterfallTone {
  if (value === 0) {
    return 'neutral';
  }

  return value > 0 ? 'unfavorable' : 'favorable';
}

/** Translation key suffix of a waterfall step: the two totals have their own labels, the deltas are the variance columns. */
export function waterfallLabelKey(key: string): string {
  return key === 'standard_cost' || key === 'actual_cost'
    ? `manufacturing.costing.waterfall.${key}`
    : `manufacturing.costing.variance.${key}`;
}

export interface ParetoItem {
  key: string;
  label: string;
  value: number;
  absolute: number;
  cumulativePercentage: number;
}

/** Pareto order: largest absolute amount first, with the cumulative share of the total absolute amount recomputed on the sorted list. */
export function paretoSort(entries: readonly MfcParetoEntry[]): ParetoItem[] {
  const sorted = entries
    .map((entry) => ({
      key: entry.key,
      label: entry.label,
      value: toNumber(entry.value),
      absolute: Math.abs(toNumber(entry.value)),
    }))
    .sort((a, b) => b.absolute - a.absolute);
  const total = sorted.reduce((sum, item) => sum + item.absolute, 0);
  let running = 0;

  return sorted.map((item) => {
    running += item.absolute;

    return { ...item, cumulativePercentage: total > 0 ? round((running / total) * 100, 2) : 0 };
  });
}

export interface ParetoBar extends ParetoItem {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Anchor of the cumulative line point. */
  pointX: number;
  pointY: number;
  tone: 'favorable' | 'unfavorable' | 'neutral';
}

export interface ParetoGeometry {
  bars: ParetoBar[];
  linePoints: string;
  ticks: ChartTick[];
  percentTicks: ChartTick[];
  baseline: number;
  plotLeft: number;
  plotRight: number;
  width: number;
  height: number;
}

const PARETO_MARGIN: ChartMargin = { top: 16, right: 48, bottom: 72, left: 64 };

/** Geometry of a Pareto chart: bars of the absolute amounts (left axis) and the cumulative percentage line (right axis, 0-100). */
export function paretoGeometry(
  entries: readonly MfcParetoEntry[],
  width: number,
  height: number,
  margin: ChartMargin = PARETO_MARGIN,
): ParetoGeometry {
  const items = paretoSort(entries);
  const max = Math.max(0, ...items.map((i) => i.absolute));
  const plotWidth = Math.max(1, width - margin.left - margin.right);
  const plotHeight = Math.max(1, height - margin.top - margin.bottom);
  const y = (value: number): number =>
    margin.top + (max > 0 ? ((max - value) / max) * plotHeight : plotHeight);
  const yPercent = (value: number): number => margin.top + ((100 - value) / 100) * plotHeight;
  const band = items.length === 0 ? plotWidth : plotWidth / items.length;
  const barWidth = band * 0.62;
  const bars = items.map((item, index): ParetoBar => {
    const x = margin.left + index * band + (band - barWidth) / 2;

    return {
      ...item,
      x,
      y: y(item.absolute),
      width: barWidth,
      height: Math.max(0, margin.top + plotHeight - y(item.absolute)),
      pointX: x + barWidth / 2,
      pointY: yPercent(item.cumulativePercentage),
      tone: item.value === 0 ? 'neutral' : item.value > 0 ? 'unfavorable' : 'favorable',
    };
  });

  return {
    bars,
    linePoints: bars.map((b) => `${round(b.pointX, 2)},${round(b.pointY, 2)}`).join(' '),
    ticks: linearTicks(0, max, 4, y),
    percentTicks: [0, 25, 50, 75, 100].map((value) => ({ value, y: yPercent(value) })),
    baseline: margin.top + plotHeight,
    plotLeft: margin.left,
    plotRight: margin.left + plotWidth,
    width,
    height,
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Reports and settlement
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface MfcVarianceKpis {
  total: { value: number; tone: 'favorable' | 'unfavorable' | 'neutral' };
  favorable: number;
  unfavorable: number;
  material: number;
  conversion: number;
  wip: number;
  ordersCount: number;
}

/** The figures of the four KPI cards of the variance analysis (the report sends decimal strings). */
export function varianceKpis(kpis: MfcKpis): MfcVarianceKpis {
  const total = toNumber(kpis.total_variance);

  return {
    total: { value: total, tone: varianceClass(total) },
    favorable: Math.abs(toNumber(kpis.favorable_variance)),
    unfavorable: toNumber(kpis.unfavorable_variance),
    material: toNumber(kpis.material_variance),
    conversion: toNumber(kpis.conversion_variance),
    wip: toNumber(kpis.wip_balance),
    ordersCount: toNumber(kpis.orders_count),
  };
}

/** Variance categories of the report filter (the keys of the backend category map). */
export const MFC_CATEGORIES: readonly MfcBucketKey[] = [
  'material',
  'labor',
  'machine',
  'subcontracting',
  'overhead',
];

/** The steps of a report waterfall as numbers (the report sends decimal strings). */
export function waterfallSteps(
  steps: readonly { key: string; type: 'total' | 'delta'; value: string }[],
): { key: string; type: 'total' | 'delta'; value: number }[] {
  return steps.map((step) => ({ key: step.key, type: step.type, value: toNumber(step.value) }));
}

const WIP_KEYS = [
  'direct_production_cost',
  'absorbed_industrial_overhead',
  'excluded_non_production_cost',
  'production_cost',
  'write_down',
  'valuation',
  'wip_balance',
] as const;

/** Rows of the WIP schedule of a department (all rows when no department is chosen). */
export function wipRowsOf(rows: readonly MfcWipRow[], department: string | null): MfcWipRow[] {
  return department === null || department === ''
    ? [...rows]
    : rows.filter((row) => row.department_code === department);
}

/** Totals of the rows shown, as decimal strings with four digits like the API. */
export function wipTotalsOf(rows: readonly MfcWipRow[]): MfcWipTotals {
  const totals = Object.fromEntries(
    WIP_KEYS.map((key) => [
      key,
      round(
        rows.reduce((sum, row) => sum + toNumber(row[key]), 0),
        4,
      ).toFixed(4),
    ]),
  );

  return totals as unknown as MfcWipTotals;
}

export function wipDepartments(rows: readonly MfcWipRow[]): string[] {
  return [
    ...new Set(rows.map((row) => row.department_code).filter((d): d is string => !!d)),
  ].sort();
}

export interface MfcPlanComparisonRow {
  key: string;
  actual: number;
  standard: number;
  delta: number;
}

const COMPARED_KEYS = [
  'finished_goods_value',
  'total_variance',
  'actual_unit_cost',
  'standard_unit_cost',
  'wip_before',
  'residual_after_co_products',
] as const;

/** Side by side figures of the settlement under actual and under standard valuation (delta = actual - standard). */
export function comparePlans(
  actual: MfcSettlementPlan,
  standard: MfcSettlementPlan,
): MfcPlanComparisonRow[] {
  return COMPARED_KEYS.map((key) => ({
    key,
    actual: toNumber(actual[key]),
    standard: toNumber(standard[key]),
    delta: round(toNumber(actual[key]) - toNumber(standard[key]), 6),
  }));
}

/** Removes the empty filters, so the query string carries only what the user chose. */
export function cleanFilters(filters: MfcReportFilters): MfcReportFilters {
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== null && v !== undefined && v !== ''),
  ) as MfcReportFilters;
}

export function exportFilename(
  dataset: MfcExportDataset,
  format: MfcExportFormat,
  standard: MfcValuationStandard | null,
): string {
  return `manufacturing-costing-${dataset}${standard === null ? '' : `-${standard}`}.${format}`;
}

/** Downloads a blob under a file name (the export endpoint answers with the file). */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function yearOptions(center: number = new Date().getFullYear()): number[] {
  return Array.from({ length: 7 }, (_, i) => center - 4 + i);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// API problems
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface MfcProblem {
  detail: string;
  code: string | null;
  /** Path of item codes that closes a circular bill of materials, else null. */
  path: string | null;
}

/** The RFC 7807 detail of a failed call, its code and, for a circular bill of materials, the item path of the cycle. */
export function apiProblem(error: unknown): MfcProblem {
  const body = (
    error as {
      error?: {
        detail?: unknown;
        message?: unknown;
        code?: unknown;
        context?: { path?: unknown };
      };
    } | null
  )?.error;
  const text = body?.detail ?? body?.message;
  const path = body?.context?.path;

  return {
    detail: typeof text === 'string' ? text : '',
    code: typeof body?.code === 'string' ? body.code : null,
    path: typeof path === 'string' && path !== '' ? path : null,
  };
}

/** Whether an order list row (ledger) or a version can be deleted or frozen is decided by the API; the UI only hides what the status rules out. */
export function canFreeze(status: MfcVersionStatus): boolean {
  return status === 'simulated';
}

export function canArchive(status: MfcVersionStatus): boolean {
  return status === 'frozen_active';
}

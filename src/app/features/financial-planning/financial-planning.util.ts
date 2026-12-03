import { HttpErrorResponse } from '@angular/common/http';
import type { EChartsCoreOption } from 'echarts/core';
import {
  SfpAnnual,
  SfpAssessment,
  SfpCompare,
  SfpLines,
  SfpMonteCarlo,
  SfpMonth,
  SfpProblem,
  SfpScenario,
  SfpSensitivity,
  SfpSimulation,
  SfpStatementKind,
  SfpStatus,
  SfpTornadoMetric,
} from '@core';

// --- Errors ---

const KNOWN_ERROR_CODES: readonly string[] = ['no_ledger_history', 'opening_required', 'preset_not_deletable'];

/** Translation key of a refusal: the texts the module seeds per problem code, else the generic one. */
export function errorKeyOf(code: string | null | undefined): string {
  return code && KNOWN_ERROR_CODES.includes(code) ? `sfp.error.${code}` : 'sfp.error.generic';
}

/** The problem details of a failed call (a failed download carries them in a Blob). */
export async function problemOf(error: unknown): Promise<SfpProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await body.text()) as SfpProblem;
    } catch {
      return null;
    }
  }

  return body !== null && typeof body === 'object' ? (body as SfpProblem) : null;
}

export async function errorKeyOfFailure(error: unknown): Promise<string> {
  return errorKeyOf((await problemOf(error))?.code);
}

/** Saves a downloaded file through a temporary link. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function exportFileName(planName: string, scenarioLabel: string, extension: 'xlsx' | 'pdf'): string {
  const slug = `${planName}-${scenarioLabel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `financial-plan-${slug || 'export'}.${extension}`;
}

// --- Scenarios and statuses ---

/** Dictionary key of the name of a scenario: the presets are named by key, a custom scenario by its own name. */
export function scenarioLabelKey(scenario: Pick<SfpScenario, 'kind'>): string {
  return `sfp.scenario.${scenario.kind}`;
}

export function scenarioLabel(scenario: Pick<SfpScenario, 'kind' | 'name'>, translate: (key: string) => string): string {
  return scenario.kind === 'custom' && scenario.name ? scenario.name : translate(scenarioLabelKey(scenario));
}

export const STATUS_COLORS: Record<SfpStatus, string> = { green: 'green', amber: 'orange', red: 'red' };

export function statusColor(status: SfpStatus): string {
  return STATUS_COLORS[status];
}

export const COVENANT_CODES = ['dscr_6m', 'dscr_12m', 'pfn_ebitda', 'pfn_equity', 'min_liquidity'] as const;

export function assessmentsOfGroup(assessments: readonly SfpAssessment[], group: 'covenant' | 'governance'): SfpAssessment[] {
  return assessments.filter((assessment) => assessment.group === group);
}

/** Remediation key of an amber or red check, null when the light is green. */
export function remedyKey(code: string, status: SfpStatus): string | null {
  return status === 'green' ? null : `sfp.assess.${code}.remedy_${status}`;
}

// --- Drivers ---

export const FEATURED_DRIVERS: readonly string[] = [
  'volume_growth_pct',
  'price_index_pct',
  'cogs_inflation_pct',
  'dso',
  'dpo',
  'dio',
  'interest_shock_bps',
  'fx_delta_pct',
];

export const DRIVER_GROUP_ORDER: readonly string[] = ['revenue', 'costs', 'hr', 'working_capital', 'tax', 'macro', 'liquidity', 'capital'];

export interface DriverGroup {
  group: string;
  keys: string[];
}

/** The non-featured drivers of the meta, grouped in the display order of the groups. */
export function driverGroups(
  definitions: Record<string, { group: string }>,
  featured: readonly string[] = FEATURED_DRIVERS,
): DriverGroup[] {
  const byGroup = new Map<string, string[]>();
  for (const [key, definition] of Object.entries(definitions)) {
    if (featured.includes(key)) {
      continue;
    }
    byGroup.set(definition.group, [...(byGroup.get(definition.group) ?? []), key]);
  }

  return [...byGroup.entries()]
    .sort(([a], [b]) => orderOf(a) - orderOf(b))
    .map(([group, keys]) => ({ group, keys }));
}

function orderOf(group: string): number {
  const index = DRIVER_GROUP_ORDER.indexOf(group);

  return index === -1 ? DRIVER_GROUP_ORDER.length : index;
}

/** Whether the draft differs from the saved values of the scenario. */
export function driversDiffer(draft: Record<string, number>, saved: Record<string, number>): boolean {
  const keys = new Set([...Object.keys(draft), ...Object.keys(saved)]);

  return [...keys].some((key) => (draft[key] ?? null) !== (saved[key] ?? null));
}

/** Clamps a value to the bounds of a driver. */
export function clampDriver(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// --- Statement rows ---

export type StatementRowKind = 'section' | 'line' | 'total';

export interface StatementRow {
  id: string;
  /** Dictionary key of the label. */
  labelKey: string;
  kind: StatementRowKind;
  level: number;
  parentId: string | null;
  hasChildren: boolean;
  /** One value per period, null for a section header. */
  values: (number | null)[];
}

interface LineDef {
  key: string;
  kind?: 'total';
  children?: string[];
}

interface SectionDef {
  section: string | null;
  lines: LineDef[];
}

const STATEMENTS: Record<SfpStatementKind, SectionDef[]> = {
  income: [
    {
      section: null,
      lines: [
        { key: 'revenue' },
        { key: 'cogs' },
        { key: 'gross_margin', kind: 'total' },
        { key: 'personnel', children: ['personnel_gross', 'personnel_charges', 'personnel_pension', 'personnel_tfr'] },
        { key: 'opex' },
        { key: 'ebitda', kind: 'total' },
        { key: 'depreciation' },
        { key: 'ebit', kind: 'total' },
        { key: 'interest_expense' },
        { key: 'interest_income' },
        { key: 'fx_result' },
        { key: 'ebt', kind: 'total' },
        { key: 'taxes' },
        { key: 'net_income', kind: 'total' },
      ],
    },
  ],
  balance: [
    {
      section: 'assets',
      lines: [
        { key: 'cash' },
        { key: 'receivables' },
        { key: 'inventory' },
        { key: 'vat_credit' },
        { key: 'fixed_assets_net' },
        { key: 'total_assets', kind: 'total' },
      ],
    },
    {
      section: 'liabilities',
      lines: [
        { key: 'overdraft' },
        { key: 'payables' },
        { key: 'vat_payable' },
        { key: 'tax_payable' },
        { key: 'provision' },
        { key: 'term_debt' },
        { key: 'total_liabilities', kind: 'total' },
      ],
    },
    {
      section: 'equity',
      lines: [
        { key: 'share_capital' },
        { key: 'legal_reserves' },
        { key: 'retained_earnings' },
        { key: 'current_net_income' },
        { key: 'total_equity', kind: 'total' },
      ],
    },
    { section: null, lines: [{ key: 'total_liabilities_equity', kind: 'total' }, { key: 'check' }] },
  ],
  cashflow: [
    {
      section: 'operating',
      lines: [
        { key: 'net_income' },
        { key: 'depreciation' },
        { key: 'provision_change' },
        { key: 'interest_addback' },
        { key: 'before_working_capital', kind: 'total' },
        { key: 'delta_receivables' },
        { key: 'delta_inventory' },
        { key: 'delta_payables' },
        { key: 'delta_vat' },
        { key: 'delta_taxes' },
        { key: 'operating', kind: 'total' },
      ],
    },
    { section: 'investing', lines: [{ key: 'capex' }, { key: 'investing', kind: 'total' }] },
    {
      section: 'financing',
      lines: [
        { key: 'drawdowns' },
        { key: 'principal_repayments' },
        { key: 'interest_paid' },
        { key: 'dividends' },
        { key: 'financing', kind: 'total' },
      ],
    },
    {
      section: null,
      lines: [{ key: 'net_cash_flow', kind: 'total' }, { key: 'opening_cash' }, { key: 'closing_cash', kind: 'total' }, { key: 'taxes_paid' }],
    },
  ],
  debt: [
    {
      section: null,
      lines: [
        { key: 'principal' },
        { key: 'interest' },
        { key: 'revolver_interest' },
        { key: 'debt_service', kind: 'total' },
        { key: 'net_financial_position' },
        { key: 'liquidity' },
        { key: 'credit_limit' },
        { key: 'min_cash_buffer' },
      ],
    },
  ],
};

/** Builds the hierarchical rows of a statement from the lines of each period (month or year). */
export function buildStatementRows(kind: SfpStatementKind, periods: readonly SfpLines[]): StatementRow[] {
  const rows: StatementRow[] = [];
  const valuesOf = (key: string): (number | null)[] => periods.map((lines) => lines[key] ?? null);

  for (const section of STATEMENTS[kind]) {
    let parentId: string | null = null;
    let level = 0;
    if (section.section !== null) {
      parentId = `${kind}.section.${section.section}`;
      rows.push({
        id: parentId,
        labelKey: `sfp.stmt.section.${section.section}`,
        kind: 'section',
        level: 0,
        parentId: null,
        hasChildren: true,
        values: periods.map(() => null),
      });
      level = 1;
    }

    for (const line of section.lines) {
      const id = `${kind}.${line.key}`;
      rows.push({
        id,
        labelKey: `sfp.line.${kind}.${line.key}`,
        kind: line.kind ?? 'line',
        level,
        parentId,
        hasChildren: (line.children?.length ?? 0) > 0,
        values: valuesOf(line.key),
      });
      for (const child of line.children ?? []) {
        rows.push({
          id: `${kind}.${child}`,
          labelKey: `sfp.line.${kind}.${child}`,
          kind: 'line',
          level: level + 1,
          parentId: id,
          hasChildren: false,
          values: valuesOf(child),
        });
      }
    }
  }

  return rows;
}

/** Rows whose ancestors are all expanded. */
export function visibleRows<T extends { id: string; parentId: string | null }>(rows: readonly T[], collapsed: ReadonlySet<string>): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));

  return rows.filter((row) => {
    let parent = row.parentId;
    while (parent !== null) {
      if (collapsed.has(parent)) {
        return false;
      }
      parent = byId.get(parent)?.parentId ?? null;
    }

    return true;
  });
}

export function statementLines(source: SfpMonth | SfpAnnual, kind: SfpStatementKind): SfpLines {
  return source[kind];
}

export interface VarianceCell {
  /** Current scenario minus the compared one. */
  abs: number | null;
  /** Variance relative to the absolute value of the compared scenario, null when that is zero. */
  pct: number | null;
}

export interface VarianceRow extends Omit<StatementRow, 'values'> {
  cells: VarianceCell[];
}

export function varianceCell(current: number | null, other: number | null): VarianceCell {
  if (current === null || other === null) {
    return { abs: null, pct: null };
  }
  const abs = round2(current - other);

  return { abs, pct: other === 0 ? null : round2((abs / Math.abs(other)) * 100) };
}

/** Delta rows of two statements built over the same periods and layout. */
export function buildVarianceRows(current: readonly StatementRow[], other: readonly StatementRow[]): VarianceRow[] {
  const otherById = new Map(other.map((row) => [row.id, row]));

  return current.map(({ values, ...row }) => {
    const counterpart = otherById.get(row.id);

    return {
      ...row,
      cells: values.map((value, index) => varianceCell(value, counterpart?.values[index] ?? null)),
    };
  });
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** True when every month of the plan balances to the cent (the check line is zero). */
export function isBalanced(months: readonly Pick<SfpMonth, 'balance'>[]): boolean {
  return months.length > 0 && months.every((month) => Math.abs(month.balance['check'] ?? 0) < 0.005);
}

// --- Cash flow bridge ---

export type BridgeStepKey = 'opening' | 'operating' | 'working_capital' | 'capex' | 'debt_service' | 'ending';

export interface BridgeStep {
  key: BridgeStepKey;
  /** Value of the step (a total for the first and the last, a signed flow otherwise). */
  value: number;
  /** Running level before the step. */
  start: number;
  /** Running level after the step. */
  end: number;
  total: boolean;
}

const sum = (months: readonly SfpMonth[], keys: readonly string[]): number =>
  round2(months.reduce((carry, month) => carry + keys.reduce((inner, key) => inner + (month.cashflow[key] ?? 0), 0), 0));

/** Months of a plan year (1-based), or all of them when the year is null. */
export function monthsOfYear(simulation: Pick<SfpSimulation, 'months' | 'annual'>, year: number | null): SfpMonth[] {
  if (year === null) {
    return simulation.months;
  }
  const annual = simulation.annual.find((entry) => entry.index === year);
  if (annual === undefined) {
    return [];
  }
  const from = annual.from.slice(0, 7);
  const to = annual.to.slice(0, 7);

  return simulation.months.filter((month) => month.period >= from && month.period <= to);
}

/** Opening cash, the four groups of cash flows and the ending cash of the selected months. */
export function buildCashBridge(months: readonly SfpMonth[]): BridgeStep[] {
  if (months.length === 0) {
    return [];
  }
  const opening = months[0].cashflow['opening_cash'] ?? 0;
  const ending = months[months.length - 1].cashflow['closing_cash'] ?? 0;
  const flows: { key: BridgeStepKey; value: number }[] = [
    { key: 'operating', value: sum(months, ['before_working_capital']) },
    { key: 'working_capital', value: sum(months, ['delta_receivables', 'delta_inventory', 'delta_payables', 'delta_vat', 'delta_taxes']) },
    { key: 'capex', value: sum(months, ['capex']) },
    { key: 'debt_service', value: sum(months, ['principal_repayments', 'interest_paid', 'dividends', 'drawdowns']) },
  ];

  const steps: BridgeStep[] = [{ key: 'opening', value: opening, start: 0, end: opening, total: true }];
  let level = opening;
  for (const flow of flows) {
    steps.push({ key: flow.key, value: flow.value, start: level, end: round2(level + flow.value), total: false });
    level = round2(level + flow.value);
  }
  steps.push({ key: 'ending', value: ending, start: 0, end: ending, total: true });

  return steps;
}

// --- Tornado ---

export interface TornadoBar {
  driver: string;
  shock: number;
  /** Change of the metric under the downward shock. */
  low: number;
  /** Change of the metric under the upward shock. */
  high: number;
  swing: number;
}

/** Drivers ranked by the swing of the metric between the two shocks. */
export function rankTornado(sensitivity: SfpSensitivity | null, metric: SfpTornadoMetric, limit = 12): TornadoBar[] {
  if (sensitivity === null) {
    return [];
  }

  return sensitivity.drivers
    .map((entry) => {
      const low = entry.delta_low[metric] ?? 0;
      const high = entry.delta_high[metric] ?? 0;

      return { driver: entry.driver, shock: entry.shock, low, high, swing: round2(Math.abs(high - low)) };
    })
    .sort((a, b) => b.swing - a.swing)
    .slice(0, limit);
}

// --- Chart options ---

export interface ChartPalette {
  green: string;
  amber: string;
  red: string;
  blue: string;
  grey: string;
}

export const DEFAULT_PALETTE: ChartPalette = { green: '#52c41a', amber: '#faad14', red: '#f5222d', blue: '#1677ff', grey: '#8c8c8c' };

export interface WaterfallLabels {
  title: string;
  steps: Record<BridgeStepKey, string>;
}

export function waterfallOption(steps: readonly BridgeStep[], labels: WaterfallLabels, format: (value: number) => string, palette: ChartPalette = DEFAULT_PALETTE): EChartsCoreOption {
  const categories = steps.map((step) => labels.steps[step.key]);

  return {
    title: { text: labels.title, left: 0, textStyle: { fontSize: 14 } },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown): string => {
        const first = (Array.isArray(params) ? params[0] : params) as { dataIndex: number };
        const step = steps[first.dataIndex];

        return `${categories[first.dataIndex]}: ${format(step.value)}`;
      },
    },
    grid: { left: 16, right: 16, bottom: 24, top: 48, containLabel: true },
    xAxis: { type: 'category', data: categories, axisLabel: { interval: 0, width: 110, overflow: 'break' } },
    yAxis: { type: 'value', axisLabel: { formatter: (value: number): string => format(value) } },
    series: [
      {
        type: 'custom',
        renderItem: (_params: unknown, api: CustomApi): unknown => {
          const index = api.value(0);
          const start = api.coord([index, api.value(1)]);
          const end = api.coord([index, api.value(2)]);
          const width = api.size([1, 0])[0] * 0.6;

          return {
            type: 'rect',
            shape: { x: start[0] - width / 2, y: Math.min(start[1], end[1]), width, height: Math.max(Math.abs(end[1] - start[1]), 1) },
            style: api.style(),
          };
        },
        data: steps.map((step, index) => ({
          value: [index, step.start, step.end],
          itemStyle: { color: step.total ? palette.blue : step.value >= 0 ? palette.green : palette.red },
        })),
      },
    ],
  };
}

interface CustomApi {
  value(dimension: number): number;
  coord(point: [number, number]): [number, number];
  size(point: [number, number]): [number, number];
  style(): Record<string, unknown>;
}

export interface TornadoLabels {
  title: string;
  low: string;
  high: string;
  drivers: Record<string, string>;
}

export function tornadoOption(bars: readonly TornadoBar[], labels: TornadoLabels, format: (value: number) => string, palette: ChartPalette = DEFAULT_PALETTE): EChartsCoreOption {
  // The category axis lists the first item at the bottom: reverse so that the widest swing is on top.
  const ordered = [...bars].reverse();

  return {
    title: { text: labels.title, left: 0, textStyle: { fontSize: 14 } },
    legend: { data: [labels.low, labels.high], right: 0 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (value: unknown): string => format(Number(value)) },
    grid: { left: 16, right: 24, bottom: 16, top: 56, containLabel: true },
    xAxis: { type: 'value', axisLabel: { formatter: (value: number): string => format(value) } },
    yAxis: { type: 'category', data: ordered.map((bar) => labels.drivers[bar.driver] ?? bar.driver), axisLabel: { width: 180, overflow: 'truncate' } },
    series: [
      { name: labels.low, type: 'bar', stack: 'swing', itemStyle: { color: palette.red }, data: ordered.map((bar) => bar.low) },
      { name: labels.high, type: 'bar', stack: 'swing', itemStyle: { color: palette.green }, data: ordered.map((bar) => bar.high) },
    ],
  };
}

export interface TrajectoryLabels {
  title: string;
  threshold: string;
  band: string;
  median: string;
  scenarios: Record<string, string>;
}

type Series = (number | null)[];

/** A P10 to P90 band (two stacked lines, the lower one transparent) and the P50 line. */
function fanSeries(p10: Series, p50: Series, p90: Series, labels: TrajectoryLabels, palette: ChartPalette): Record<string, unknown>[] {
  const spread = p90.map((high, index) => (high === null || p10[index] === null ? null : round2(high - (p10[index] as number))));

  return [
    { name: `${labels.band} (P10)`, type: 'line', stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, data: p10, tooltip: { show: false } },
    { name: labels.band, type: 'line', stack: 'band', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: palette.blue, opacity: 0.18 }, data: spread },
    { name: labels.median, type: 'line', symbol: 'none', lineStyle: { type: 'dashed', color: palette.blue }, itemStyle: { color: palette.blue }, data: p50 },
  ];
}

function trajectoryOption(
  periods: readonly string[],
  lines: { id: string; values: Series }[],
  threshold: number | null,
  fan: { p10: Series; p50: Series; p90: Series } | null,
  labels: TrajectoryLabels,
  format: (value: number) => string,
  palette: ChartPalette,
): EChartsCoreOption {
  const series: Record<string, unknown>[] = lines.map((line, index) => ({
    name: labels.scenarios[line.id] ?? line.id,
    type: 'line',
    symbol: 'none',
    smooth: false,
    data: line.values,
    ...(index === 0 && threshold !== null
      ? { markLine: { silent: true, symbol: 'none', lineStyle: { color: palette.red, type: 'dashed' }, label: { formatter: labels.threshold }, data: [{ yAxis: threshold }] } }
      : {}),
  }));
  if (fan !== null) {
    series.push(...fanSeries(fan.p10, fan.p50, fan.p90, labels, palette));
  }

  return {
    title: { text: labels.title, left: 0, textStyle: { fontSize: 14 } },
    legend: { type: 'scroll', right: 0, data: series.map((entry) => entry['name']).filter((name) => name !== `${labels.band} (P10)`) },
    tooltip: { trigger: 'axis', valueFormatter: (value: unknown): string => (value === null || value === undefined ? '' : format(Number(value))) },
    grid: { left: 16, right: 24, bottom: 32, top: 56, containLabel: true },
    xAxis: { type: 'category', data: periods, boundaryGap: false },
    yAxis: { type: 'value', axisLabel: { formatter: (value: number): string => format(value) } },
    series,
  };
}

/** Net cash of every compared scenario, with the zero line and the optional Monte Carlo fan of the selected scenario. */
export function cashTrajectoryOption(
  compare: SfpCompare,
  monteCarlo: SfpMonteCarlo | null,
  labels: TrajectoryLabels,
  format: (value: number) => string,
  palette: ChartPalette = DEFAULT_PALETTE,
): EChartsCoreOption {
  const periods = compare.scenarios[0]?.series.periods ?? [];
  const lines = compare.scenarios.map((entry) => ({ id: entry.scenario.id, values: entry.series.closing_cash as Series }));
  const fan =
    monteCarlo === null
      ? null
      : {
          p10: monteCarlo.months.map((month) => month.cash.p10),
          p50: monteCarlo.months.map((month) => month.cash.p50),
          p90: monteCarlo.months.map((month) => month.cash.p90),
        };

  return trajectoryOption(periods, lines, 0, fan, labels, format, palette);
}

/** Twelve month DSCR of every scenario, the covenant threshold as reference line and the optional Monte Carlo fan. */
export function dscrTrajectoryOption(
  compare: SfpCompare,
  threshold: number | null,
  monteCarlo: SfpMonteCarlo | null,
  labels: TrajectoryLabels,
  format: (value: number) => string,
  palette: ChartPalette = DEFAULT_PALETTE,
): EChartsCoreOption {
  const periods = compare.scenarios[0]?.series.periods ?? [];
  const lines = compare.scenarios.map((entry) => ({ id: entry.scenario.id, values: entry.series.dscr_12m as Series }));
  const fan =
    monteCarlo === null || monteCarlo.months.every((month) => month.dscr === null)
      ? null
      : {
          p10: monteCarlo.months.map((month) => month.dscr?.p10 ?? null),
          p50: monteCarlo.months.map((month) => month.dscr?.p50 ?? null),
          p90: monteCarlo.months.map((month) => month.dscr?.p90 ?? null),
        };

  return trajectoryOption(periods, lines, threshold, fan, labels, format, palette);
}

/** Probability (0 to 1) as a percentage with one decimal. */
export function probabilityPct(value: number): number {
  return Math.round(value * 1000) / 10;
}

/** The covenant threshold of a code in a list of thresholds, null when absent or inactive. */
export function covenantThreshold(covenants: readonly { code: string; threshold: number; is_active: boolean }[], code: string): number | null {
  const found = covenants.find((entry) => entry.code === code && entry.is_active);

  return found ? found.threshold : null;
}

/** First day of the month `YYYY-MM-01` of a date (the start month of a new plan). */
export function firstOfNextMonth(now: Date = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
}

// --- Assessments ---

export interface AssessmentSummary {
  /** How the worst value is shown: a number, the undefined text or the no debt service text. */
  value: 'number' | 'unbounded' | 'none';
  /** Dictionary key of the timing line (breach, warning or none) and its parameters. */
  messageKey: 'sfp.msg.breach_from' | 'sfp.msg.warning_from' | 'sfp.msg.no_breach';
  params: { period: string } | null;
}

export function summarizeAssessment(assessment: Pick<SfpAssessment, 'worst_value' | 'unbounded' | 'first_breach_period' | 'first_warning_period'>): AssessmentSummary {
  const value = assessment.unbounded ? 'unbounded' : assessment.worst_value === null ? 'none' : 'number';
  if (assessment.first_breach_period) {
    return { value, messageKey: 'sfp.msg.breach_from', params: { period: assessment.first_breach_period } };
  }
  if (assessment.first_warning_period) {
    return { value, messageKey: 'sfp.msg.warning_from', params: { period: assessment.first_warning_period } };
  }

  return { value, messageKey: 'sfp.msg.no_breach', params: null };
}

/** KPI keys of the strip and the digits each one shows. */
export const KPI_STRIP: readonly { key: string; digits: number; suffix?: string }[] = [
  { key: 'ending_cash', digits: 0 },
  { key: 'min_cash', digits: 0 },
  { key: 'min_liquidity', digits: 0 },
  { key: 'peak_overdraft', digits: 0 },
  { key: 'total_revenue', digits: 0 },
  { key: 'total_ebitda', digits: 0 },
  { key: 'ebitda_margin_pct', digits: 1, suffix: '%' },
  { key: 'total_net_income', digits: 0 },
  { key: 'ending_equity', digits: 0 },
  { key: 'ending_net_financial_position', digits: 0 },
  { key: 'min_dscr_6m', digits: 2 },
  { key: 'min_dscr_12m', digits: 2 },
  { key: 'max_pfn_ebitda', digits: 2 },
];

/** A KPI value of the API: a number, or null when the indicator is not defined (no debt service). */
export function kpiNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

import { HttpErrorResponse } from '@angular/common/http';
import {
  CMMS_ASSET_LEVELS,
  CmmsAssetLevel,
  CmmsAssetTreeNode,
  CmmsCosts,
  CmmsCriticality,
  CmmsOperationalStatus,
  CmmsParetoRow,
  CmmsPriority,
  CmmsReorderStatus,
  CmmsStockHealth,
  CmmsCalendarState,
  CmmsWorkOrderStatus,
} from '@core';

// --- Problem details ---

export interface CmmsProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

/** Reads the RFC 7807 / validation body of a failed request: the screens show the localised refusal of the API. */
export function problemOf(error: unknown): CmmsProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const fieldErrors = Object.entries(body?.errors ?? {});
  const firstFieldError = fieldErrors[0]?.[1]?.[0] ?? null;
  const text = [body?.detail, body?.message].find((value) => !!value?.trim()) ?? firstFieldError;

  return {
    code: body?.code ?? null,
    detail: text ?? null,
    fields: fieldErrors.map(([field]) => field),
  };
}

/** Outcome of a write: the screens show the localised refusal of the API instead of throwing into the template. */
export interface CmmsOutcome<T = null> {
  ok: boolean;
  problem: CmmsProblem | null;
  value: T | null;
}

export async function attempt<T>(work: () => Promise<T>): Promise<CmmsOutcome<T>> {
  try {
    return { ok: true, problem: null, value: await work() };
  } catch (error) {
    return { ok: false, problem: problemOf(error), value: null };
  }
}

export function upsert<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((current) => current.id === item.id)
    ? items.map((current) => (current.id === item.id ? item : current))
    : [item, ...items];
}

// --- Dates ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The ISO instant the API expects for a date time picker value. */
export function isoDateTime(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}

/** First and last day of the month of `today`, the default range of the reports. */
export function currentMonthRange(today: Date = new Date()): { from: string; to: string } {
  const from = new Date(today.getFullYear(), today.getMonth(), 1);
  const to = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return { from: isoDate(from), to: isoDate(to) };
}

/** Removes undefined, null and empty values from a filter object. */
export function activeFilters<T extends object>(filters: T): T {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== undefined && value !== null && value !== '',
    ),
  ) as T;
}

// --- Colours of the badges ---

export function statusColor(status: CmmsOperationalStatus): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'in_maintenance':
      return 'orange';
    case 'standby':
      return 'blue';
    default:
      return 'default';
  }
}

export function criticalityColor(criticality: CmmsCriticality): string {
  switch (criticality) {
    case 'critical':
      return 'red';
    case 'high':
      return 'orange';
    case 'medium':
      return 'gold';
    default:
      return 'default';
  }
}

export function priorityColor(priority: CmmsPriority): string {
  switch (priority) {
    case 'emergency':
      return 'red';
    case 'high':
      return 'orange';
    case 'normal':
      return 'blue';
    default:
      return 'default';
  }
}

export function workOrderStatusColor(status: CmmsWorkOrderStatus): string {
  switch (status) {
    case 'draft':
      return 'default';
    case 'open':
      return 'blue';
    case 'scheduled':
      return 'cyan';
    case 'in_progress':
      return 'orange';
    case 'waiting_parts':
      return 'gold';
    case 'completed':
      return 'green';
    case 'closed':
      return 'success';
    default:
      return 'default';
  }
}

export function healthColor(health: CmmsStockHealth): string {
  return health === 'ok' ? 'green' : health === 'low' ? 'orange' : 'red';
}

export function reorderStatusColor(status: CmmsReorderStatus): string {
  switch (status) {
    case 'pending':
      return 'orange';
    case 'approved':
      return 'blue';
    case 'converted':
      return 'green';
    default:
      return 'default';
  }
}

export function calendarStateColor(state: CmmsCalendarState): string {
  switch (state) {
    case 'overdue':
      return 'red';
    case 'due':
      return 'orange';
    case 'generated':
      return 'green';
    default:
      return 'blue';
  }
}

// --- Asset hierarchy ---

/** Position of a level in the hierarchy: a child must sit deeper than its parent (levels may be skipped). */
export function levelRank(level: CmmsAssetLevel): number {
  return CMMS_ASSET_LEVELS.indexOf(level);
}

/** Levels an asset may take below a parent of `parentLevel` (every level when it is a root). */
export function allowedChildLevels(parentLevel: CmmsAssetLevel | null): CmmsAssetLevel[] {
  const rank = parentLevel === null ? -1 : levelRank(parentLevel);
  return CMMS_ASSET_LEVELS.filter((level) => levelRank(level) > rank);
}

/** The node and all of its descendants flattened (used to forbid moving an asset below itself). */
export function descendantIds(nodes: readonly CmmsAssetTreeNode[], id: string): Set<string> {
  const result = new Set<string>();
  const collect = (node: CmmsAssetTreeNode): void => {
    result.add(node.id);
    node.children.forEach(collect);
  };
  const find = (list: readonly CmmsAssetTreeNode[]): CmmsAssetTreeNode | null => {
    for (const node of list) {
      if (node.id === id) {
        return node;
      }
      const inner = find(node.children);
      if (inner !== null) {
        return inner;
      }
    }
    return null;
  };
  const start = find(nodes);
  if (start !== null) {
    collect(start);
  }
  return result;
}

export function flattenTree(nodes: readonly CmmsAssetTreeNode[]): CmmsAssetTreeNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** Node shape of `nz-tree`. */
export interface CmmsTreeNodeOption {
  key: string;
  title: string;
  isLeaf: boolean;
  expanded: boolean;
  level: CmmsAssetLevel;
  status: CmmsOperationalStatus;
  criticality: CmmsCriticality;
  openWorkOrders: number;
  children: CmmsTreeNodeOption[];
}

export function toTreeOptions(nodes: readonly CmmsAssetTreeNode[]): CmmsTreeNodeOption[] {
  return nodes.map((node) => ({
    key: node.id,
    title: `${node.code} — ${node.name}`,
    isLeaf: node.children.length === 0,
    expanded: node.depth < 1,
    level: node.asset_level,
    status: node.operational_status,
    criticality: node.criticality,
    openWorkOrders: node.open_work_orders,
    children: toTreeOptions(node.children),
  }));
}

// --- Work order workflow ---

/** Next states the API accepts (the work order carries `allowed_transitions`; this is the fallback when it is missing). */
export const DEFAULT_TRANSITIONS: Record<CmmsWorkOrderStatus, CmmsWorkOrderStatus[]> = {
  draft: ['open', 'cancelled'],
  open: ['scheduled', 'in_progress', 'cancelled'],
  scheduled: ['in_progress', 'open', 'cancelled'],
  in_progress: ['waiting_parts', 'completed', 'cancelled'],
  waiting_parts: ['in_progress', 'cancelled'],
  completed: ['closed', 'in_progress'],
  closed: [],
  cancelled: [],
};

export function nextStates(
  status: CmmsWorkOrderStatus,
  allowed?: CmmsWorkOrderStatus[],
): CmmsWorkOrderStatus[] {
  return allowed ?? DEFAULT_TRANSITIONS[status];
}

export function isOverdue(
  due: string | null,
  status: CmmsWorkOrderStatus,
  today: Date = new Date(),
): boolean {
  if (due === null || ['completed', 'closed', 'cancelled'].includes(status)) {
    return false;
  }
  return due.slice(0, 10) < isoDate(today);
}

/** Minutes as `h:mm`. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return '—';
  }
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return `${hours}:${String(rest).padStart(2, '0')}`;
}

/** Elapsed whole minutes between an ISO start and `now` (running timer). */
export function elapsedMinutes(startedAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(startedAt).getTime()) / 60000));
}

/** Entry of a work order that runs a timer: the last time log without an end. */
export function openTimeLog<T extends { ended_at: string | null }>(
  logs: readonly T[] | undefined,
): T | null {
  return (logs ?? []).find((log) => log.ended_at === null) ?? null;
}

// --- Charts ---

export function paretoOption(
  rows: readonly CmmsParetoRow[],
  countLabel: string,
  cumulativeLabel: string,
): Record<string, unknown> {
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: [countLabel, cumulativeLabel] },
    grid: { left: 40, right: 40, bottom: 60, top: 40 },
    xAxis: { type: 'category', data: rows.map((row) => row.label), axisLabel: { rotate: 30 } },
    yAxis: [
      { type: 'value', minInterval: 1 },
      { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
    ],
    series: [
      { name: countLabel, type: 'bar', data: rows.map((row) => row.count) },
      {
        name: cumulativeLabel,
        type: 'line',
        yAxisIndex: 1,
        data: rows.map((row) => row.cumulative_percentage),
      },
    ],
  };
}

export function costOption(
  costs: CmmsCosts | null,
  laborLabel: string,
  partsLabel: string,
): Record<string, unknown> {
  const months = costs?.by_month ?? [];
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: [laborLabel, partsLabel] },
    grid: { left: 50, right: 20, bottom: 30, top: 40 },
    xAxis: { type: 'category', data: months.map((row) => row.month) },
    yAxis: { type: 'value' },
    series: [
      { name: laborLabel, type: 'bar', stack: 'cost', data: months.map((row) => row.labor) },
      { name: partsLabel, type: 'bar', stack: 'cost', data: months.map((row) => row.parts) },
    ],
  };
}

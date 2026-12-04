import { HttpErrorResponse } from '@angular/common/http';
import { NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import { RcCenterNode, RcCenterType, RcPeriod, RcPricingRule, RcProblem } from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const RESPONSIBILITY_CENTERS_MODULE = 'responsibility_centers';

export interface RcOutcome {
  ok: boolean;
  /** Translation key of the refusal (`rc.error.<code>`), null on success. */
  errorKey: string | null;
  detail: string | null;
  errors: Record<string, string[]>;
}

export const RC_OK: RcOutcome = { ok: true, errorKey: null, detail: null, errors: {} };

export function rcErrorKey(code: string | null | undefined): string {
  return `rc.error.${code ? code : 'generic'}`;
}

/** The problem details of a failed call. */
export function rcProblemOf(error: unknown): RcProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as RcProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export function rcFailureOf(error: unknown): RcOutcome {
  const problem = rcProblemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: rcErrorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
  };
}

export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function dateParam(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The calendar year of a date as a period (1 January to the date, or 31 December of a past year). */
export function yearPeriod(now: Date = new Date()): RcPeriod {
  return { from: `${now.getFullYear()}-01-01`, to: dateParam(now) };
}

/** Signed money amount for the statistic cards: a number, never NaN. */
export function amountOf(value: string | number | null | undefined): number {
  return toNumber(value);
}

/** Colour of the center type tag. */
export function centerTypeColor(type: RcCenterType): string {
  switch (type) {
    case 'COST':
      return 'orange';
    case 'REVENUE':
      return 'blue';
    case 'PROFIT':
      return 'green';
    default:
      return 'purple';
  }
}

/** Colour of a signed result: green for a profit, red for a loss. */
export function resultColor(value: string | number | null | undefined): string {
  return toNumber(value) < 0 ? '#cf1322' : '#3f8600';
}

/**
 * The amount the receiving center is charged for an internal transfer, as the API prices it:
 * STANDARD_COST = quantity x unit cost; COST_PLUS = standard cost + mark-up; TRANSFER_PRICE = quantity x agreed price per unit.
 */
export function transferAmount(
  rule: RcPricingRule,
  quantity: number,
  unitCost: number,
  markupPct: number,
  transferPrice: number | null,
): number {
  const standard = Math.round(quantity * unitCost * 100) / 100;
  switch (rule) {
    case 'COST_PLUS':
      return Math.round(standard * (1 + markupPct / 100) * 100) / 100;
    case 'TRANSFER_PRICE':
      return Math.round(quantity * (transferPrice ?? 0) * 100) / 100;
    default:
      return standard;
  }
}

/** Nodes of the NG-ZORRO tree: the key is the center id, the title the code and name. */
export function toTreeNodes(nodes: readonly RcCenterNode[]): NzTreeNodeOptions[] {
  return nodes.map((node) => ({
    key: node.id,
    title: `${node.code} · ${node.name}`,
    isLeaf: node.children.length === 0,
    expanded: true,
    children: toTreeNodes(node.children),
  }));
}

/** Flat list of a tree, parents before children. */
export function flattenTree(nodes: readonly RcCenterNode[]): RcCenterNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** The ids of a center and all its descendants (a center cannot become the child of its own subtree). */
export function descendantIds(nodes: readonly RcCenterNode[], id: string): Set<string> {
  const found = new Set<string>();
  const visit = (list: readonly RcCenterNode[], inside: boolean): void => {
    for (const node of list) {
      const within = inside || node.id === id;
      if (within) {
        found.add(node.id);
      }
      visit(node.children, within);
    }
  };
  visit(nodes, false);
  return found;
}

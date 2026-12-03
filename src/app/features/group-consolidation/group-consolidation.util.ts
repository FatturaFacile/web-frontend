import {
  ConsCheck,
  ConsColumnType,
  ConsExportFormat,
  ConsFxRate,
  ConsMapping,
  ConsMatrix,
  ConsMatrixColumn,
  ConsMatrixRow,
  ConsNode,
  ConsPerimeter,
  ConsRateType,
  ConsReconStatus,
  ConsStatus,
  ConsTreeNode,
} from '@core';

/** Pure helpers of the group consolidation module (Mod 383): translation keys, ownership tree, matrix grouping, journal balance and file download. */

export const CONS_MODULE = 'group_consolidation';
export const CONS_GENERIC_ERROR_KEY = 'CONS.UI.GENERIC_ERROR';
export const CONS_EXPORT_FORMATS: ConsExportFormat[] = ['xlsx', 'xbrl'];
export const CONS_PRESENTATION_CURRENCIES = ['CHF', 'EUR'] as const;
export const CONS_PACKAGE_ACCEPT = '.csv,.xlsx,.json';
const SCALE = 10000;

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Translation keys. The texts live in the API seeders; the code only builds the keys.
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Key of an enumeration label, e.g. enumKey('METHOD', 'full_100') = CONS.ENUM.METHOD.FULL_100. */
export function enumKey(group: string, value: string): string {
  return `CONS.ENUM.${group}.${value.toUpperCase()}`;
}

export function checkKey(code: string): string {
  return `CONS.CHECK.${code.toUpperCase()}`;
}

export function errorKey(code: string): string {
  return `CONS.ERR.${code.toUpperCase()}`;
}

export function accountKey(code: string): string {
  return `CONS.ACC.${code}`;
}

export function matrixColumnKey(column: ConsMatrixColumn): string | null {
  switch (column.type) {
    case 'aggregate':
      return 'CONS.COL.AGGREGATE';
    case 'gaap':
      return 'CONS.COL.GAAP';
    case 'phase_1':
      return 'CONS.COL.PHASE_1';
    case 'phase_2':
      return 'CONS.COL.PHASE_2';
    case 'phase_3':
      return 'CONS.COL.PHASE_3';
    case 'final':
      return 'CONS.COL.FINAL';
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Decimal strings (the API sends amounts as strings with four decimals)
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** An API decimal string as a number; empty or invalid values are zero. */
export function num(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');

  return Number.isFinite(parsed) ? parsed : 0;
}

/** Integer count of 1/10000 units: sums of amounts are compared on it, never on floats. */
export function toMinor(value: string | number | null | undefined): number {
  return Math.round(num(value) * SCALE);
}

export function fromMinor(minor: number): string {
  return (minor / SCALE).toFixed(4);
}

export function sumDecimals(values: readonly (string | number | null | undefined)[]): string {
  return fromMinor(values.reduce<number>((total, value) => total + toMinor(value), 0));
}

/** Negative amounts are shown in red by the pages. */
export function isNegative(value: string | number | null | undefined): boolean {
  return toMinor(value) < 0;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Ownership tree
// ---------------------------------------------------------------------------------------------------------------------------------------------

/** Builds the tree from the flat node list; a node whose parent is not in the list is a root. */
export function buildOwnershipTree(nodes: readonly ConsNode[]): ConsTreeNode[] {
  const byId = new Map<string, ConsTreeNode>();

  for (const node of nodes) {
    byId.set(node.id, { ...node, children: [] });
  }

  const roots: ConsTreeNode[] = [];

  for (const node of byId.values()) {
    const parent = node.parent_node_id === null ? undefined : byId.get(node.parent_node_id);

    if (parent === undefined) {
      roots.push(node);
    } else {
      parent.children.push(node);
    }
  }

  return roots;
}

export interface ConsTreeRow {
  node: ConsTreeNode;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
}

/** Depth first list of the visible rows; the children of a collapsed node are left out. */
export function flattenOwnershipTree(
  roots: readonly ConsTreeNode[],
  collapsed: ReadonlySet<string> = new Set<string>(),
): ConsTreeRow[] {
  const rows: ConsTreeRow[] = [];

  const visit = (node: ConsTreeNode, depth: number): void => {
    const expanded = !collapsed.has(node.id);
    rows.push({ node, depth, hasChildren: node.children.length > 0, expanded });

    if (expanded) {
      for (const child of node.children) {
        visit(child, depth + 1);
      }
    }
  };

  for (const root of roots) {
    visit(root, 0);
  }

  return rows;
}

/** The node and all its descendants: a node cannot be moved under itself. */
export function descendantIds(roots: readonly ConsTreeNode[], nodeId: string): Set<string> {
  const ids = new Set<string>();

  const collect = (node: ConsTreeNode): void => {
    ids.add(node.id);
    node.children.forEach(collect);
  };

  const find = (list: readonly ConsTreeNode[]): ConsTreeNode | null => {
    for (const node of list) {
      if (node.id === nodeId) {
        return node;
      }
      const inner = find(node.children);

      if (inner !== null) {
        return inner;
      }
    }

    return null;
  };

  const start = find(roots);

  if (start !== null) {
    collect(start);
  }

  return ids;
}

/** Effective ownership of a chain of direct percentages (0 to 100 each), as a decimal string with two decimals. */
export function effectiveOwnership(chain: readonly (string | number)[]): string {
  const share = chain.reduce<number>((product, pct) => product * (num(pct) / 100), 1);

  return (share * 100).toFixed(2);
}

/** Share of the third parties (non-controlling interests) in a subsidiary of the given effective ownership. */
export function nciShare(effective: string | number): string {
  return Math.max(0, 100 - num(effective)).toFixed(2);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Matrix
// ---------------------------------------------------------------------------------------------------------------------------------------------

export const CONS_SECTION_ORDER = [
  'assets',
  'liabilities',
  'equity',
  'revenue',
  'expense',
  'other',
] as const;

export interface ConsMatrixGroup {
  section: string;
  rows: ConsMatrixRow[];
  totals: Record<string, string>;
}

/** Rows grouped by section in the statutory order (balance sheet first, then the income statement), with the total of every column per section. */
export function groupMatrixRows(matrix: ConsMatrix): ConsMatrixGroup[] {
  const sections = new Map<string, ConsMatrixRow[]>();

  for (const row of matrix.rows) {
    sections.set(row.section, [...(sections.get(row.section) ?? []), row]);
  }

  const rank = (section: string): number => {
    const index = (CONS_SECTION_ORDER as readonly string[]).indexOf(section);

    return index === -1 ? CONS_SECTION_ORDER.length : index;
  };

  return [...sections.entries()]
    .sort(([left], [right]) => rank(left) - rank(right) || left.localeCompare(right))
    .map(([section, rows]) => ({
      section,
      rows: [...rows].sort((a, b) => a.account_code.localeCompare(b.account_code)),
      totals: columnTotals(rows, matrix.columns),
    }));
}

export function columnTotals(
  rows: readonly ConsMatrixRow[],
  columns: readonly ConsMatrixColumn[],
): Record<string, string> {
  return Object.fromEntries(
    columns.map((column) => [column.key, sumDecimals(rows.map((row) => row.cells[column.key]))]),
  );
}

/** The final column must equal aggregate + GAAP adjustments + phases 1 to 3 on every row; the rows that do not are returned. */
export function matrixRowsOutOfBalance(matrix: ConsMatrix): ConsMatrixRow[] {
  const parts: ConsColumnType[] = ['aggregate', 'gaap', 'phase_1', 'phase_2', 'phase_3'];
  const keys = parts.map((type) => matrix.columns.find((column) => column.type === type)?.key);
  const finalKey = matrix.columns.find((column) => column.type === 'final')?.key;

  if (finalKey === undefined) {
    return [];
  }

  return matrix.rows.filter((row) => {
    const expected = keys.reduce<number>(
      (total, key) => total + (key === undefined ? 0 : toMinor(row.cells[key])),
      0,
    );

    return expected !== toMinor(row.cells[finalKey]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Manual journal
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface ConsJournalDraftLine {
  account_code: string;
  node_id: string | null;
  debit: string;
  credit: string;
}

export function emptyJournalLine(): ConsJournalDraftLine {
  return { account_code: '', node_id: null, debit: '', credit: '' };
}

export interface ConsJournalBalance {
  debit: string;
  credit: string;
  difference: string;
  balanced: boolean;
}

export function journalBalance(lines: readonly ConsJournalDraftLine[]): ConsJournalBalance {
  const debit = lines.reduce<number>((total, line) => total + toMinor(line.debit), 0);
  const credit = lines.reduce<number>((total, line) => total + toMinor(line.credit), 0);

  return {
    debit: fromMinor(debit),
    credit: fromMinor(credit),
    difference: fromMinor(debit - credit),
    balanced: debit === credit && debit > 0,
  };
}

/** A line is valid when it has an account and exactly one of debit and credit is positive. */
export function isJournalLineValid(line: ConsJournalDraftLine): boolean {
  const debit = toMinor(line.debit);
  const credit = toMinor(line.credit);

  return line.account_code.trim() !== '' && debit >= 0 && credit >= 0 && debit > 0 !== credit > 0;
}

export function canPostJournal(
  description: string,
  lines: readonly ConsJournalDraftLine[],
): boolean {
  return (
    description.trim() !== '' &&
    lines.length >= 2 &&
    lines.every(isJournalLineValid) &&
    journalBalance(lines).balanced
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Wizard
// ---------------------------------------------------------------------------------------------------------------------------------------------

export const CONS_WIZARD_STEPS = ['configure', 'packages', 'execute', 'finalize'] as const;
export type ConsWizardStep = (typeof CONS_WIZARD_STEPS)[number];

/** Index of the step a perimeter is at: the stored status decides, the checks of the packages decide whether the run can start. */
export function wizardStepIndex(
  perimeter: Pick<ConsPerimeter, 'status'>,
  nodes: readonly Pick<ConsNode, 'has_package'>[],
): number {
  if (perimeter.status === 'eliminated' || perimeter.status === 'finalized') {
    return 3;
  }

  if (perimeter.status === 'translated') {
    return 2;
  }

  if (nodes.length > 0 && nodes.every((node) => node.has_package)) {
    return 2;
  }

  return nodes.length > 0 ? 1 : 0;
}

export function checksProgress(checks: readonly ConsCheck[]): {
  passed: number;
  total: number;
  percent: number;
  errors: number;
  warnings: number;
} {
  const failed = checks.filter((check) => !check.ok);
  const total = checks.length;
  const passed = total - failed.length;

  return {
    passed,
    total,
    percent: total === 0 ? 0 : Math.round((passed / total) * 100),
    errors: failed.filter((check) => check.severity === 'error').length,
    warnings: failed.filter((check) => check.severity === 'warning').length,
  };
}

export function canExecute(status: ConsStatus): boolean {
  return status !== 'finalized';
}

export function canFinalize(status: ConsStatus): boolean {
  return status === 'eliminated';
}

export function canReopen(status: ConsStatus): boolean {
  return status === 'finalized';
}

export function statusTone(status: ConsStatus): 'default' | 'processing' | 'warning' | 'success' {
  switch (status) {
    case 'translated':
      return 'processing';
    case 'eliminated':
      return 'warning';
    case 'finalized':
      return 'success';
    default:
      return 'default';
  }
}

export function reconTone(status: ConsReconStatus): 'success' | 'processing' | 'warning' | 'error' {
  switch (status) {
    case 'matched':
      return 'success';
    case 'within_tolerance':
      return 'processing';
    case 'in_transit':
      return 'warning';
    default:
      return 'error';
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// API problems and files
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface ConsProblem {
  detail: string;
  code: string | null;
}

export function apiProblem(error: unknown): ConsProblem {
  const body = (error as { error?: { detail?: unknown; message?: unknown; code?: unknown } } | null)
    ?.error;
  const text = body?.detail ?? body?.message;

  return {
    detail: typeof text === 'string' ? text : '',
    code: typeof body?.code === 'string' && body.code !== '' ? body.code : null,
  };
}

/** The translation key of an API problem: the specific error code when the API sent one, the generic key otherwise. */
export function problemKey(problem: ConsProblem): string {
  return problem.code === null ? CONS_GENERIC_ERROR_KEY : errorKey(problem.code);
}

export function exportFilename(
  perimeter: Pick<ConsPerimeter, 'code' | 'fiscal_year'>,
  format: ConsExportFormat,
): string {
  const safe = perimeter.code.replace(/[^A-Za-z0-9_-]+/g, '-');

  return `consolidation-${safe}-${perimeter.fiscal_year}.${format === 'xbrl' ? 'xml' : 'xlsx'}`;
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Extension check of a package file before the upload. */
export function isPackageFile(name: string): boolean {
  return /\.(csv|xlsx|json)$/i.test(name);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// FX rate grid
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface ConsFxRow {
  node_id: string | null;
  node_name: string | null;
  currency: string;
  rate_type: ConsRateType;
  rate: string;
  rate_date: string | null;
}

/**
 * The rates the perimeter needs: closing, average and opening per foreign currency of its entities, and the historical (equity) rate per foreign entity.
 * The stored rates fill the grid; a rate not stored yet is empty.
 */
export function fxRateGrid(
  nodes: readonly Pick<ConsNode, 'id' | 'name' | 'functional_currency'>[],
  stored: readonly ConsFxRate[],
  presentationCurrency: string,
): ConsFxRow[] {
  const foreign = nodes.filter((node) => node.functional_currency !== presentationCurrency);
  const currencies = [...new Set(foreign.map((node) => node.functional_currency))].sort();
  const find = (
    nodeId: string | null,
    currency: string,
    type: ConsRateType,
  ): ConsFxRate | undefined =>
    stored.find(
      (rate) => rate.node_id === nodeId && rate.currency === currency && rate.rate_type === type,
    );
  const rows: ConsFxRow[] = [];

  for (const currency of currencies) {
    for (const type of ['closing', 'average', 'opening'] as const) {
      const rate = find(null, currency, type);
      rows.push({
        node_id: null,
        node_name: null,
        currency,
        rate_type: type,
        rate: rate?.rate ?? '',
        rate_date: rate?.rate_date ?? null,
      });
    }
  }

  for (const node of foreign) {
    const rate = find(node.id, node.functional_currency, 'historical');
    rows.push({
      node_id: node.id,
      node_name: node.name,
      currency: node.functional_currency,
      rate_type: 'historical',
      rate: rate?.rate ?? '',
      rate_date: rate?.rate_date ?? null,
    });
  }

  return rows;
}

/** The rows with a positive rate, as the payload of the save call; opening is optional, the others are required to translate. */
export function fxRatesPayload(rows: readonly ConsFxRow[]): ConsFxRate[] {
  return rows
    .filter((row) => num(row.rate) > 0)
    .map((row) => ({
      node_id: row.node_id,
      currency: row.currency,
      rate_type: row.rate_type,
      rate: row.rate,
      rate_date: row.rate_date,
    }));
}

/** Whether every required (closing, average, historical) rate of the grid is filled. */
export function fxRatesComplete(rows: readonly ConsFxRow[]): boolean {
  return rows.filter((row) => row.rate_type !== 'opening').every((row) => num(row.rate) > 0);
}

/** The mappings as the API takes them: codes trimmed, the rows without a source account left out, one row per entity and source account. */
export function mappingsPayload(rows: readonly ConsMapping[]): ConsMapping[] {
  const seen = new Set<string>();
  const result: ConsMapping[] = [];

  for (const row of rows) {
    const source = row.source_account_code.trim();
    const key = `${row.node_id ?? '*'}|${source}`;

    if (source === '' || row.group_account_code.trim() === '' || seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push({
      node_id: row.node_id,
      source_account_code: source,
      group_account_code: row.group_account_code.trim(),
      ic_tag: row.ic_tag,
      counterparty_node_id: row.counterparty_node_id,
    });
  }

  return result;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// Intercompany lots (unrealized profit)
// ---------------------------------------------------------------------------------------------------------------------------------------------

export interface ConsLotPreview {
  value: string;
  margin_pct: string;
  upi: string;
  dta: string;
}

/**
 * Live preview of the form: an inventory lot is worth the remaining quantity at the transfer price (or the value typed), its unrealized profit is the
 * seller margin on it, the deferred tax asset the buyer tax rate on that profit. A fixed asset carries the transfer price as value and the margin is
 * the gain over the seller carrying value. The API recalculates and is the source of truth.
 */
export function lotPreview(input: {
  kind: 'inventory' | 'fixed_asset';
  remaining_quantity: string;
  unit_transfer_price: string;
  remaining_value: string | null;
  seller_margin_pct: string;
  seller_carrying_value: string | null;
  buyer_tax_rate_pct: string;
}): ConsLotPreview {
  const explicit =
    input.remaining_value !== null && input.remaining_value !== ''
      ? toMinor(input.remaining_value)
      : null;

  if (input.kind === 'fixed_asset') {
    const price = explicit ?? 0;
    const gain = Math.max(0, price - toMinor(input.seller_carrying_value));
    const margin = price === 0 ? 0 : (gain / price) * 100;

    return {
      value: fromMinor(price),
      margin_pct: margin.toFixed(2),
      upi: fromMinor(gain),
      dta: fromMinor(Math.round((gain * num(input.buyer_tax_rate_pct)) / 100)),
    };
  }

  const value =
    explicit ?? Math.round(num(input.remaining_quantity) * toMinor(input.unit_transfer_price));
  const upi = Math.round((value * num(input.seller_margin_pct)) / 100);

  return {
    value: fromMinor(value),
    margin_pct: num(input.seller_margin_pct).toFixed(2),
    upi: fromMinor(upi),
    dta: fromMinor(Math.round((upi * num(input.buyer_tax_rate_pct)) / 100)),
  };
}

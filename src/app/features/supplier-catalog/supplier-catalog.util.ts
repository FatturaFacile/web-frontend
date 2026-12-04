import { HttpErrorResponse } from '@angular/common/http';
import {
  SUP_ACTIVE_STATUSES,
  SupAllocation,
  SupDiffItem,
  SupImport,
  SupImportStatus,
  SupMaterialLine,
  SupMatrix,
  SupOffer,
  SupProblem,
  SupStrategy,
  SupStrategySummary,
} from '@core';

/** The outcome of a write: the refusal of the API travels as data instead of being thrown into the template. */
export interface SupOutcome {
  ok: boolean;
  code: string | null;
  message: string | null;
}

export const SUP_OK: SupOutcome = { ok: true, code: null, message: null };

export interface SupFeedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
  params?: Record<string, string | number>;
}

export const SUP_UNKNOWN_ERROR_KEY = 'SUPCAT.UI.error.unknown';

function problemOf(error: unknown): SupProblem | null {
  if (error instanceof HttpErrorResponse && typeof error.error === 'object' && error.error) {
    return error.error as SupProblem;
  }
  return null;
}

/** The refusal of a failed call: the stable code, and the text the API localised (problem detail, message or first field error). */
export function failureOf(error: unknown): SupOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const message = problem?.detail?.trim()
    ? problem.detail
    : problem?.message?.trim()
      ? problem.message
      : firstFieldError;
  return { ok: false, code: problem?.code ?? null, message: message ?? null };
}

/** Runs a write and returns its outcome. */
export async function attempt(work: () => Promise<unknown>): Promise<SupOutcome> {
  try {
    await work();
    return SUP_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: SupOutcome, successKey: string): SupFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : { type: 'error', key: SUP_UNKNOWN_ERROR_KEY, text: outcome.message };
}

// --- Values ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** "40 + 10 + 5": the cascading discounts of an article without the trailing zeros; empty when there is none. */
export function discountChain(discounts: readonly number[] | null | undefined): string {
  const values = [...(discounts ?? [])];
  while (values.length > 0 && !values[values.length - 1]) {
    values.pop();
  }
  return values.map((value) => String(Number(value.toFixed(3)))).join(' + ');
}

// --- Imports ---

export function isImportActive(status: SupImportStatus): boolean {
  return SUP_ACTIVE_STATUSES.includes(status);
}

/** Progress of an import, 0-100; null while the number of articles is unknown. */
export function importProgress(item: Pick<SupImport, 'status' | 'progress_percent'>): number | null {
  if (item.status === 'completed') {
    return 100;
  }
  return item.progress_percent;
}

export function formatBytes(bytes: number): { value: number; unit: 'B' | 'KB' | 'MB' | 'GB' } {
  const units = ['B', 'KB', 'MB', 'GB'] as const;
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return { value: Math.round(value * 10) / 10, unit: units[index] };
}

// --- Price diff ---

/** Colour of a price change badge: an increase over the threshold is an error, a smaller increase a warning, a decrease success. */
export function deltaColor(delta: number, threshold: number): 'error' | 'warning' | 'success' | 'default' {
  if (delta > threshold) {
    return 'error';
  }
  if (delta > 0) {
    return 'warning';
  }
  return delta < 0 ? 'success' : 'default';
}

/** Whether the row still waits for a margin recalculation. */
export function canRecalculate(item: Pick<SupDiffItem, 'is_promoted_product' | 'recalculated_at'>): boolean {
  return item.is_promoted_product && item.recalculated_at === null;
}

// --- Comparison ---

/** The offer of a supplier in a matrix line, or null when it does not sell the material. */
export function offerOf(line: SupMatrix['lines'][number], supplierId: string): SupOffer | null {
  return line.offers.find((offer) => offer.supplier_id === supplierId) ?? null;
}

/** The allocation a strategy chose for a line. */
export function allocationOf(summary: SupStrategySummary | undefined, lineKey: string): SupAllocation | null {
  return summary?.allocations.find((allocation) => allocation.line_key === lineKey) ?? null;
}

/** A manual choice per line (line key to supplier id) as the allocations the API turns into purchase orders. */
export function allocationsOf(summary: SupStrategySummary | undefined): { item_id: string; quantity: number }[] {
  return (summary?.allocations ?? []).map((allocation) => ({
    item_id: allocation.item_id,
    quantity: allocation.requested_quantity,
  }));
}

/** The strategies to show, in display order, those the API returned. */
export function strategiesOf(matrix: SupMatrix | null): SupStrategy[] {
  const order: SupStrategy[] = ['lowest_cost', 'lowest_landed_cost', 'fastest', 'single_supplier', 'manual'];
  return order.filter((strategy) => matrix?.strategies[strategy] !== undefined);
}

/**
 * Material lines from pasted text: one per row, "EAN or part number ; quantity" (also tab, comma or space separated).
 * A value of 8 to 14 digits is an EAN / GTIN, anything else a manufacturer part number.
 */
export function parseMaterialLines(text: string): SupMaterialLine[] {
  const lines: SupMaterialLine[] = [];

  for (const row of text.split(/\r?\n/)) {
    const cells = row
      .split(/[;\t,]/)
      .map((cell) => cell.trim())
      .filter((cell) => cell !== '');

    if (cells.length === 0) {
      continue;
    }

    const [code, rawQuantity] = cells.length === 1 ? row.trim().split(/\s+/) : cells;
    const quantity = toNumber(rawQuantity?.replace(',', '.'));
    const isGtin = /^\d{8,14}$/.test(code);

    lines.push({
      ...(isGtin ? { ean_gtin: code } : { manufacturer_code: code }),
      quantity: quantity > 0 ? quantity : 1,
    });
  }

  return lines;
}

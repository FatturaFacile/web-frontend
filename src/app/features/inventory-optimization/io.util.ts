import { HttpErrorResponse } from '@angular/common/http';
import {
  IO_QUADRANTS,
  IoPolicyPayload,
  IoQuadrant,
  IoSeasonalityPoint,
  IoServiceLevels,
  IoTransfer,
} from '@core';

/** Result of an action of the screens: the text comes from the API (already in the language of the user) or from a key. */
export interface IoFeedback {
  type: 'success' | 'error' | 'warning' | 'info';
  key: string;
  params?: Record<string, string | number>;
  text?: string;
}

/** The message the API sent with a refusal, if any. */
export function apiMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: unknown; detail?: unknown } | null;
  if (typeof body?.detail === 'string') {
    return body.detail;
  }
  return typeof body?.message === 'string' ? body.message : null;
}

/** A refused action: a 403 says the user may not manage the stock, anything else carries the text of the API when there is one. */
export function failure(error: unknown, key = 'MEIO.UI.error.unknown'): IoFeedback {
  if (error instanceof HttpErrorResponse && error.status === 403) {
    return { type: 'error', key: 'MEIO.UI.error.forbidden' };
  }
  const text = apiMessage(error);
  return text === null ? { type: 'error', key } : { type: 'error', key, text };
}

export function success(key: string, params: Record<string, string | number> = {}): IoFeedback {
  return { type: 'success', key, params };
}

/** The quadrant of the matrix at a row (ABC class) and column (XYZ class). */
export function quadrantOf(abc: string, xyz: string): IoQuadrant {
  return `${abc}${xyz}` as IoQuadrant;
}

/** Whether two sets of service levels are the same for every quadrant. */
export function sameLevels(left: IoServiceLevels, right: IoServiceLevels): boolean {
  return IO_QUADRANTS.every((quadrant) => Number(left[quadrant]) === Number(right[quadrant]));
}

/** Service levels with every quadrant as a number (the API may send decimals as strings). */
export function normalizeLevels(
  levels: Partial<Record<IoQuadrant, number | string>>,
): IoServiceLevels {
  const result = {} as IoServiceLevels;
  for (const quadrant of IO_QUADRANTS) {
    result[quadrant] = Number(levels[quadrant] ?? 0);
  }
  return result;
}

/** Potential savings of the proposals that still wait for a decision. */
export function pendingSavings(transfers: readonly IoTransfer[]): number {
  return transfers
    .filter((transfer) => transfer.status === 'PENDING')
    .reduce((sum, transfer) => sum + Number(transfer.estimated_po_savings), 0);
}

/** Ids of the pending proposals among the selected ones (only a pending proposal can be approved). */
export function approvableIds(
  transfers: readonly IoTransfer[],
  selected: ReadonlySet<string>,
): string[] {
  return transfers
    .filter((transfer) => transfer.status === 'PENDING' && selected.has(transfer.id))
    .map((transfer) => transfer.id);
}

export interface IoBar {
  month: number;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  baseline: number;
}

/**
 * Bars of the 12-month seasonality chart in a viewBox of `width` x `height`: the height is proportional to the index and the
 * baseline marks the index 1.00 (the average month).
 */
export function seasonBars(
  points: readonly IoSeasonalityPoint[],
  width = 360,
  height = 120,
): IoBar[] {
  const max = Math.max(1.5, ...points.map((point) => Number(point.seasonality_index)));
  const slot = width / 12;
  const baseline = height - (1 / max) * height;
  return points.map((point) => {
    const index = Number(point.seasonality_index);
    const barHeight = (index / max) * height;
    return {
      month: point.month,
      index,
      x: (point.month - 1) * slot + slot * 0.15,
      y: height - barHeight,
      width: slot * 0.7,
      height: barHeight,
      baseline,
    };
  });
}

/** Validation keys (dictionary `MEIO.UI.policy.*`) of a policy form; an empty list means the policy can be saved. */
export function policyErrors(policy: IoPolicyPayload): string[] {
  const errors: string[] = [];
  const sum = Number(policy.abc_a_pct) + Number(policy.abc_b_pct) + Number(policy.abc_c_pct);
  if (Math.abs(sum - 100) > 0.0001) {
    errors.push('MEIO.UI.policy.abcSum');
  }
  if (Number(policy.xyz_y_max_cv) <= Number(policy.xyz_x_max_cv)) {
    errors.push('MEIO.UI.policy.xyzOrder');
  }
  const alpha = Number(policy.croston_alpha);
  if (!(alpha >= 0.1 && alpha <= 0.3)) {
    errors.push('MEIO.UI.policy.range');
  }
  for (const quadrant of IO_QUADRANTS) {
    const level = Number(policy.service_levels[quadrant]);
    if (!(level >= 50 && level <= 99.99)) {
      errors.push('MEIO.UI.policy.range');
      break;
    }
  }
  return errors;
}

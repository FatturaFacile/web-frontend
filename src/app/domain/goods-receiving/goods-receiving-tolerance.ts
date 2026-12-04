import { GrEnforcementMode, GrToleranceStatus } from './goods-receiving.models';

/** Colour family of the live tolerance badge. */
export type GrToleranceSeverity = 'green' | 'amber' | 'red' | 'blue';

export interface GrToleranceInput {
  orderedQuantity: number;
  previouslyReceivedQuantity: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  isFinalDelivery: boolean;
  /** Allowed over-delivery in percent of the ordered quantity. */
  overPct: number;
  /** Allowed under-delivery in percent, applied to the final delivery only. */
  underPct: number;
  mode: GrEnforcementMode;
  /** A buyer already authorised the variance (the receipt came back from the tolerance approval). */
  approvedOverride?: boolean;
}

export interface GrToleranceResult {
  status: GrToleranceStatus;
  /** Delivered quantity of the order line after this receipt: previous + received - rejected. */
  cumulativeQuantity: number;
  /** (cumulative - ordered) / ordered x 100, four decimals; negative when the order is under-delivered. */
  variancePct: number;
  /** The tolerance that applies to the direction of the variance, null when within tolerance. */
  allowedPct: number | null;
}

/** Rounds to 4 decimals so a variance that is exactly on the limit is not pushed over it by binary floating point. */
function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Client-side mirror of the backend tolerance rule (Mod 047), for the live badge of the receiving workbench.
 * `cumulative = previously_received + received - rejected`; `variance_pct = (cumulative - ordered) / ordered x 100`.
 * Over: variance > over% gives a warning (mode `warn`) or a block (mode `block_require_buyer_approval`).
 * Under (only on the final delivery): -variance > under% gives the same. Otherwise within tolerance.
 */
export function computeTolerance(input: GrToleranceInput): GrToleranceResult {
  const cumulative =
    input.previouslyReceivedQuantity + input.receivedQuantity - input.rejectedQuantity;
  let variancePct = 0;
  if (input.orderedQuantity > 0) {
    variancePct = round4(((cumulative - input.orderedQuantity) * 100) / input.orderedQuantity);
  } else if (cumulative > 0) {
    variancePct = 100;
  }

  const blocks = input.mode === 'block_require_buyer_approval';
  let status: GrToleranceStatus = 'within_tolerance';
  let allowedPct: number | null = null;

  if (variancePct > input.overPct) {
    status = blocks ? 'over_tolerance_blocked' : 'over_tolerance_warning';
    allowedPct = input.overPct;
  } else if (input.isFinalDelivery && -variancePct > input.underPct) {
    status = blocks ? 'under_tolerance_blocked' : 'under_tolerance_warning';
    allowedPct = input.underPct;
  }

  if (input.approvedOverride === true && status !== 'within_tolerance') {
    status = 'approved_override';
  }

  return { status, cumulativeQuantity: cumulative, variancePct, allowedPct };
}

/** Badge colour of a tolerance status: green within, amber warning, red blocked, blue approved override. */
export function toleranceSeverity(status: GrToleranceStatus): GrToleranceSeverity {
  switch (status) {
    case 'within_tolerance':
      return 'green';
    case 'over_tolerance_warning':
    case 'under_tolerance_warning':
      return 'amber';
    case 'over_tolerance_blocked':
    case 'under_tolerance_blocked':
      return 'red';
    case 'approved_override':
      return 'blue';
  }
}

/** True for the statuses that stop the posting until a buyer approves. */
export function isToleranceBlocked(status: GrToleranceStatus): boolean {
  return status === 'over_tolerance_blocked' || status === 'under_tolerance_blocked';
}

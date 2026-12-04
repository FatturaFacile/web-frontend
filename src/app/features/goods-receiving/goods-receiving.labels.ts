import {
  GrEnforcementMode,
  GrPackageCondition,
  GrQcScope,
  GrQualityOutcome,
  GrQualityStatus,
  GrStatus,
  GrToleranceScope,
  GrToleranceStatus,
} from '@domain/goods-receiving/goods-receiving.models';
import { GrToleranceSeverity } from '@domain/goods-receiving/goods-receiving-tolerance';

/** Dictionary keys of the enumerations (`GR.STATUS.<value>`, `GR.PACKAGE.<value>`...). */
export const statusKey = (value: GrStatus): string => `GR.STATUS.${value}`;
export const packageKey = (value: GrPackageCondition): string => `GR.PACKAGE.${value}`;
export const toleranceKey = (value: GrToleranceStatus): string => `GR.TOLERANCE.${value}`;
export const qualityKey = (value: GrQualityStatus): string => `GR.QUALITY.${value}`;
export const modeKey = (value: GrEnforcementMode): string => `GR.MODE.${value}`;
export const outcomeKey = (value: GrQualityOutcome): string => `GR.OUTCOME.${value}`;
export const scopeKey = (value: GrToleranceScope | GrQcScope): string => `GR.SCOPE.${value}`;

/** NG-ZORRO tag colours of the receipt statuses. */
export const STATUS_COLORS: Readonly<Record<GrStatus, string>> = {
  draft: 'default',
  pending_tolerance_approval: 'orange',
  in_quality_inspection: 'purple',
  posted: 'green',
  cancelled: 'red',
};

/** NG-ZORRO tag colours of the quality statuses of a line. */
export const QUALITY_COLORS: Readonly<Record<GrQualityStatus, string>> = {
  not_required: 'default',
  pending_inspection: 'purple',
  passed: 'green',
  downgraded: 'orange',
  rejected_to_return: 'red',
};

/** NG-ZORRO tag colours of the tolerance severities. */
export const SEVERITY_COLORS: Readonly<Record<GrToleranceSeverity, string>> = {
  green: 'green',
  amber: 'orange',
  red: 'red',
  blue: 'blue',
};

export interface PostNotice {
  level: 'success' | 'warning' | 'info';
  key: string;
}

/** What to tell the user after `post`: the status of the answer says whether it was posted, quarantined or is waiting for the buyer. */
export function postNotice(status: GrStatus): PostNotice {
  switch (status) {
    case 'posted':
      return { level: 'success', key: 'GR.MSG.POSTED' };
    case 'in_quality_inspection':
      return { level: 'info', key: 'GR.MSG.POSTED_QUARANTINE' };
    case 'pending_tolerance_approval':
      return { level: 'warning', key: 'GR.MSG.PENDING_APPROVAL' };
    default:
      return { level: 'info', key: 'GR.MSG.SAVED' };
  }
}

/** Formats a quantity without trailing zeros (`12`, `12.5`, `0.333`). */
export function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000);
}

import {
  SHELF_LIFE_EXCLUDED_REASONS,
  ShelfLifeAllocationItem,
  ShelfLifeAllocationItemInput,
  ShelfLifeAllocationMode,
  ShelfLifeAllocationRequest,
  ShelfLifeEnforcementMode,
  ShelfLifeExcludedReason,
  ShelfLifeOverrideReason,
  ShelfLifeProblem,
  ShelfLifeRulePayload,
  ShelfLifeSalesChannel,
  ShelfLifeShortfall,
  ShelfLifeTrafficLight,
  ShelfLifeViolation,
} from '@core';

/** Module key of the access map: the shelf-life screens belong to the inventory module. */
export const SHELF_LIFE_MODULE = 'inventory';

export const SHELF_LIFE_PAGE_SIZE = 20;

/** Minimum length of the justification the API accepts for an override. */
export const MIN_JUSTIFICATION_LENGTH = 5;

/** Days above which the stock is green and below which it turns red (the thresholds of the dashboard buckets). */
export const GREEN_ABOVE_DAYS = 90;
export const RED_BELOW_DAYS = 30;

/** What a store write answers; `status` is the HTTP status of a refusal and null on success. */
export interface ShelfLifeOutcome {
  ok: boolean;
  status: number | null;
  /** Field errors of a 422. */
  errors: Record<string, string[]>;
}

export const SHELF_LIFE_OK: ShelfLifeOutcome = { ok: true, status: null, errors: {} };

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Tag colour of a traffic light (NG-ZORRO preset names or a hex value). */
export function trafficLightColor(light: ShelfLifeTrafficLight | null | undefined): string {
  switch (light) {
    case 'green':
      return 'green';
    case 'yellow':
      return 'gold';
    case 'red':
      return 'red';
    case 'black':
      return '#262626';
    default:
      return 'default';
  }
}

/** Stroke colour of the residual shelf-life progress bar. */
export function trafficLightStroke(light: ShelfLifeTrafficLight | null | undefined): string {
  switch (light) {
    case 'green':
      return '#52c41a';
    case 'yellow':
      return '#faad14';
    case 'red':
      return '#f5222d';
    case 'black':
      return '#262626';
    default:
      return '#d9d9d9';
  }
}

/** Traffic light of a number of remaining days, the same cut-offs the API uses for its buckets. */
export function trafficLightOfDays(remainingDays: number | null | undefined): ShelfLifeTrafficLight | null {
  if (remainingDays === null || remainingDays === undefined) {
    return null;
  }
  if (remainingDays < 0) {
    return 'black';
  }
  if (remainingDays < RED_BELOW_DAYS) {
    return 'red';
  }
  return remainingDays <= GREEN_ABOVE_DAYS ? 'yellow' : 'green';
}

/** Residual shelf life clamped to the 0-100 range of a progress bar, rounded to a whole percent. */
export function progressPercent(percent: number | null | undefined): number {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(percent)));
}

/** NG-ZORRO tag colour of the lot compliance status. */
export function lotStatusColor(status: string | null | undefined): string {
  switch (status) {
    case 'released':
      return 'green';
    case 'quarantine':
      return 'orange';
    case 'blocked':
      return 'red';
    case 'expired':
      return 'volcano';
    case 'recalled':
      return 'magenta';
    default:
      return 'default';
  }
}

/** True when the lot can still be moved to quarantine from the dashboard. */
export function canQuarantine(status: string | null | undefined, inQuarantineLocation: boolean): boolean {
  return (status === 'released' || status === 'expired') && !inQuarantineLocation;
}

/** Translation key of a zone type (quarantine, scrap) shown next to the bin; null for an ordinary zone. */
export function zoneKey(zoneType: string | null | undefined): string | null {
  return zoneType === 'quarantine' || zoneType === 'scrap_expired' ? `shelfLife.zone.${zoneType}` : null;
}

// --- Customer rules ---

export type ShelfLifeRuleError =
  | 'shelfLife.rules.error.scopeRequired'
  | 'shelfLife.rules.error.thresholdRequired'
  | 'shelfLife.rules.error.percentRange'
  | 'shelfLife.rules.error.daysRange';

/** Mirror of the API validation: a customer or a channel, and a number of days or a percentage. */
export function validateRule(
  value: Pick<
    ShelfLifeRulePayload,
    'customer_id' | 'sales_channel' | 'min_residual_days' | 'min_residual_percent'
  >,
): ShelfLifeRuleError[] {
  const errors: ShelfLifeRuleError[] = [];

  if (!value.customer_id && !value.sales_channel) {
    errors.push('shelfLife.rules.error.scopeRequired');
  }
  const hasDays = value.min_residual_days !== null && value.min_residual_days !== undefined;
  const hasPercent = value.min_residual_percent !== null && value.min_residual_percent !== undefined;
  if (!hasDays && !hasPercent) {
    errors.push('shelfLife.rules.error.thresholdRequired');
  }
  if (hasPercent && (value.min_residual_percent! < 0 || value.min_residual_percent! > 100)) {
    errors.push('shelfLife.rules.error.percentRange');
  }
  if (hasDays && value.min_residual_days! < 0) {
    errors.push('shelfLife.rules.error.daysRange');
  }
  return errors;
}

/** Blank selects and inputs become null so the API clears the field. */
export function nullable<T>(value: T | '' | undefined | null): T | null {
  return value === '' || value === undefined || value === null ? null : value;
}

// --- Allocation ---

/** The reasons of a shortfall that excluded some stock, with the excluded quantity. */
export function excludedEntries(
  shortfall: ShelfLifeShortfall | null | undefined,
): { reason: ShelfLifeExcludedReason; quantity: string }[] {
  if (!shortfall) {
    return [];
  }
  return SHELF_LIFE_EXCLUDED_REASONS.filter((reason) => toNumber(shortfall.excluded[reason]) > 0).map(
    (reason) => ({ reason, quantity: shortfall.excluded[reason] }),
  );
}

/** Items whose stock exists but fails the agreed shelf life (the screen highlights them). */
export function blockedByShelfLife(items: readonly ShelfLifeAllocationItem[]): ShelfLifeAllocationItem[] {
  return items.filter((item) => item.shortfall?.blocked_by_shelf_life === true);
}

/** Quantity without trailing zeros (`"12.5000"` -> `"12.5"`). */
export function trimQuantity(value: string | number | null | undefined): string {
  const parsed = toNumber(value);
  return Number.isInteger(parsed) ? String(parsed) : String(Number(parsed.toFixed(4)));
}

// --- Pick confirmation ---

/** True when the refusal asks for the override form (a hard block and a warning both do). */
export function requiresOverride(problem: ShelfLifeProblem | null | undefined): boolean {
  return problem?.requires_override === true;
}

export function violationKey(violation: ShelfLifeViolation): string {
  return `shelfLife.violation.${violation.type}`;
}

/** Translation key of the severity banner of a refusal. */
export function severityTitleKey(severity: ShelfLifeEnforcementMode | string | null | undefined): {
  title: string;
  body: string;
} {
  return severity === 'hard_block'
    ? { title: 'shelfLife.pick.hardBlockTitle', body: 'shelfLife.pick.hardBlockBody' }
    : { title: 'shelfLife.pick.warnTitle', body: 'shelfLife.pick.warnBody' };
}

export interface OverrideFormValue {
  reasonCode: ShelfLifeOverrideReason | null;
  notes: string;
  authorizerMode: 'self' | 'other';
  authorizerId: string;
  authorizerPassword: string;
}

/** True when the override form can be submitted: a reason, a justification and, for another manager, id and password. */
export function overrideIsValid(value: OverrideFormValue): boolean {
  if (!value.reasonCode || value.notes.trim().length < MIN_JUSTIFICATION_LENGTH) {
    return false;
  }
  if (value.authorizerMode === 'other') {
    return value.authorizerId.trim() !== '' && value.authorizerPassword !== '';
  }
  return true;
}

/** The `override` object of the confirm call. The caller authorizes themselves unless another manager is named. */
export function buildOverride(value: OverrideFormValue): {
  reason_code: ShelfLifeOverrideReason;
  justification_notes: string;
  authorizer_id?: string;
  authorizer_password?: string;
} | null {
  if (!overrideIsValid(value) || !value.reasonCode) {
    return null;
  }
  const base = { reason_code: value.reasonCode, justification_notes: value.notes.trim() };
  return value.authorizerMode === 'other'
    ? {
        ...base,
        authorizer_id: value.authorizerId.trim(),
        authorizer_password: value.authorizerPassword,
      }
    : base;
}

/** Today as `YYYY-MM-DD` in the local time zone. */
export function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** `YYYY-MM-DD` of a date picked in a date control (local time zone), or null. */
export function toIsoDate(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

// --- Allocation request ---

export type AllocationSource = 'sales_order' | 'pick_list' | 'items';

export interface AllocationItemRow {
  stock_item_id: string | null;
  quantity: number | null;
}

export interface AllocationFormValue {
  warehouseId: string | null;
  source: AllocationSource;
  salesOrderId: string;
  pickListId: string;
  items: AllocationItemRow[];
  customerId: string | null;
  channel: ShelfLifeSalesChannel | null;
  /** `YYYY-MM-DD`, empty for the default reference date of the requirement. */
  referenceDate: string;
}

/** Items of the manual list that are complete (an item and a positive quantity). */
export function completeItems(rows: readonly AllocationItemRow[]): ShelfLifeAllocationItemInput[] {
  return rows
    .filter((row) => !!row.stock_item_id && (row.quantity ?? 0) > 0)
    .map((row) => ({ stock_item_id: row.stock_item_id!, quantity: row.quantity! }));
}

/** The allocation request of the form, or null while the warehouse or the chosen source is incomplete. */
export function buildAllocationRequest(
  value: AllocationFormValue,
  mode: ShelfLifeAllocationMode,
): ShelfLifeAllocationRequest | null {
  if (!value.warehouseId) {
    return null;
  }
  const request: ShelfLifeAllocationRequest = { warehouse_id: value.warehouseId, mode };

  switch (value.source) {
    case 'sales_order':
      if (!value.salesOrderId.trim()) {
        return null;
      }
      request.sales_order_id = value.salesOrderId.trim();
      break;
    case 'pick_list':
      if (!value.pickListId.trim()) {
        return null;
      }
      request.pick_list_id = value.pickListId.trim();
      break;
    default: {
      const items = completeItems(value.items);
      if (items.length === 0) {
        return null;
      }
      request.items = items;
    }
  }

  if (value.customerId) {
    request.customer_id = value.customerId;
  }
  if (value.channel) {
    request.sales_channel = value.channel;
  }
  if (value.referenceDate) {
    request.reference_date = value.referenceDate;
  }
  return request;
}

/** A pick line that can still be confirmed. */
export function isOpenPickLine(line: {
  quantity_to_pick: string;
  quantity_picked: string;
  status: string;
}): boolean {
  return (
    !['cancelled', 'completed', 'picked'].includes(line.status) &&
    toNumber(line.quantity_picked) < toNumber(line.quantity_to_pick)
  );
}

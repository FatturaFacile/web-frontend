import { HttpErrorResponse } from '@angular/common/http';
import {
  ConsignmentAllocation,
  ConsignmentConsumptionLine,
  ConsignmentConsumptionMode,
  ConsignmentGeneratedDocumentType,
  ConsignmentLot,
  ConsignmentTrafficLight,
} from '@core';

/** Days left at or below which the traffic light is amber / red (statutory one year limit of the call-off stock). */
export const AMBER_DAYS = 30;
export const RED_DAYS = 7;

// --- Problem details ---

export interface ConsignmentProblem {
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

/** Reads the RFC 7807 body of a failed request: the screens show the localised refusal of the API. */
export function problemOf(error: unknown): ConsignmentProblem {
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

// --- Dates and traffic light ---

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Green above 30 days, amber from 30 down to 8 days, red at 7 days or less and once expired (negative days). */
export function trafficLightOf(daysRemaining: number): ConsignmentTrafficLight {
  if (daysRemaining <= RED_DAYS) {
    return 'red';
  }
  return daysRemaining <= AMBER_DAYS ? 'amber' : 'green';
}

/** `nz-tag` colour of a traffic light. */
export function trafficLightColor(light: ConsignmentTrafficLight): string {
  return light === 'green' ? 'green' : light === 'amber' ? 'orange' : 'red';
}

/** Whole calendar days from `today` to an ISO deadline date (negative once the deadline has passed). */
export function daysUntil(deadline: string, today: Date = new Date()): number {
  const [year, month, day] = deadline.slice(0, 10).split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - start) / 86_400_000);
}

export interface DeadlineLabel {
  /** Dictionary key; the placeholder `{days}` receives `params.days`. */
  key: string;
  params: { days: number };
}

/** Countdown text of a lot: "12 days left", "due today" or "3 days overdue". */
export function deadlineLabel(daysRemaining: number): DeadlineLabel {
  if (daysRemaining === 0) {
    return { key: 'CONSIGNMENT.UI.due_today', params: { days: 0 } };
  }
  return daysRemaining > 0
    ? { key: 'CONSIGNMENT.UI.days_left', params: { days: daysRemaining } }
    : { key: 'CONSIGNMENT.UI.days_overdue', params: { days: Math.abs(daysRemaining) } };
}

/** The lot is still at the partner and its statutory limit has passed or is about to (red). */
export function needsAttention(
  lot: Pick<ConsignmentLot, 'traffic_light' | 'remaining_open_qty_at_partner'>,
): boolean {
  return lot.traffic_light === 'red' && lot.remaining_open_qty_at_partner > 0;
}

/** A lot with open quantity can be consumed, returned or force-invoiced. */
export function isOpenLot(
  lot: Pick<ConsignmentLot, 'status' | 'remaining_open_qty_at_partner'>,
): boolean {
  return (
    (lot.status === 'open' || lot.status === 'partially_consumed') &&
    lot.remaining_open_qty_at_partner > 0
  );
}

// --- Quantities and FIFO ---

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export interface ShelfDifference {
  /** Quantity sold by the partner since the last count: remaining on the books minus the counted shelf. */
  consumed: number;
  /** The shelf holds more than the books: the count cannot be accepted. */
  invalid: boolean;
}

/** Inventory by shelf difference: `consumed = remaining_open_qty - counted_remaining_qty` (same rule as the server). */
export function shelfDifference(
  remainingOpenQty: number,
  countedRemainingQty: number | null,
): ShelfDifference {
  if (
    countedRemainingQty === null ||
    !Number.isFinite(countedRemainingQty) ||
    countedRemainingQty < 0
  ) {
    return { consumed: 0, invalid: countedRemainingQty !== null };
  }
  const consumed = round3(remainingOpenQty - countedRemainingQty);
  return { consumed: Math.max(consumed, 0), invalid: consumed < 0 };
}

/** Consumed quantity of an input line for the selected mode, never above the open quantity. */
export function consumedQty(
  mode: ConsignmentConsumptionMode,
  remainingOpenQty: number,
  input: { consumed: number | null; counted: number | null },
): number {
  if (mode === 'shelf_difference') {
    return shelfDifference(remainingOpenQty, input.counted).consumed;
  }
  const value = input.consumed ?? 0;
  return value > 0 ? Math.min(round3(value), remainingOpenQty) : 0;
}

export interface FifoResult {
  allocations: ConsignmentAllocation[];
  /** Quantity that no open DDT position can cover. */
  shortfall: number;
}

/** Allocates a consumed quantity to the open DDT positions of a product, oldest DDT first (the server computes the authoritative attribution). */
export function fifoAllocate(lots: readonly ConsignmentLot[], quantity: number): FifoResult {
  const ordered = lots
    .filter((lot) => lot.remaining_open_qty_at_partner > 0)
    .sort(
      (a, b) => a.ddt_date.localeCompare(b.ddt_date) || a.ddt_number.localeCompare(b.ddt_number),
    );
  const allocations: ConsignmentAllocation[] = [];
  let left = quantity;

  for (const lot of ordered) {
    if (left <= 0) {
      break;
    }
    const taken = Math.min(left, lot.remaining_open_qty_at_partner);
    allocations.push({
      lot_position_id: lot.id,
      ddt_number: lot.ddt_number,
      ddt_date: lot.ddt_date,
      quantity: round3(taken),
      unit_price: lot.agreed_unit_price_at_delivery,
      batch_or_serial_number: lot.batch_or_serial_number,
    });
    left = round3(left - taken);
  }

  return { allocations, shortfall: Math.max(left, 0) };
}

/** Net amount of the allocations (quantity x agreed price of each DDT position). */
export function allocationsNet(
  allocations: readonly Pick<ConsignmentAllocation, 'quantity' | 'unit_price'>[],
): number {
  return round2(allocations.reduce((sum, row) => sum + row.quantity * row.unit_price, 0));
}

export interface PreviewTotals {
  quantity: number;
  net: number;
  allocationCount: number;
}

/** Totals of a consumption preview: consumed quantity, net amount and number of DDT attributions. */
export function previewTotals(lines: readonly ConsignmentConsumptionLine[]): PreviewTotals {
  return {
    quantity: round3(lines.reduce((sum, line) => sum + line.consumed_qty, 0)),
    net: round2(lines.reduce((sum, line) => sum + allocationsNet(line.allocations), 0)),
    allocationCount: lines.reduce((sum, line) => sum + line.allocations.length, 0),
  };
}

// --- Open quantity of a product across lots ---

export interface ProductPosition {
  product_id: string;
  product_name: string;
  sku: string;
  remaining_open_qty: number;
  lots: ConsignmentLot[];
}

/** Open quantity of each product of an agreement, grouped from its lot positions. */
export function positionsOf(lots: readonly ConsignmentLot[]): ProductPosition[] {
  const byProduct = new Map<string, ProductPosition>();
  for (const lot of lots) {
    if (!isOpenLot(lot)) {
      continue;
    }
    const current = byProduct.get(lot.product_id) ?? {
      product_id: lot.product_id,
      product_name: lot.product_name,
      sku: lot.sku,
      remaining_open_qty: 0,
      lots: [],
    };
    current.remaining_open_qty = round3(
      current.remaining_open_qty + lot.remaining_open_qty_at_partner,
    );
    current.lots.push(lot);
    byProduct.set(lot.product_id, current);
  }
  return [...byProduct.values()].sort((a, b) => a.product_name.localeCompare(b.product_name));
}

/** The maximum threshold cannot be below the minimum one; an empty threshold is always valid. */
export function thresholdsValid(min: number | null, max: number | null): boolean {
  return min === null || max === null || max >= min;
}

// --- Links to the generated documents ---

export function ddtRoute(deliveryNoteId: string): string[] {
  return ['/logistics', 'delivery-notes', deliveryNoteId, 'edit'];
}

/** Route of the invoice or purchase order generated by a declaration, forced invoice or restock. */
export function documentRoute(type: ConsignmentGeneratedDocumentType | null): string[] | null {
  if (type === 'sales_invoice') {
    return ['/sales', 'invoices'];
  }
  return type === 'purchase_order' ? ['/procurement', 'orders'] : null;
}

/** Removes empty filter values so the query string only carries the active filters. */
export function activeFilters<T extends object>(filters: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  ) as Partial<T>;
}

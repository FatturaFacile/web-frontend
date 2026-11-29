import { HttpErrorResponse } from '@angular/common/http';
import {
  WpLineStatus,
  WpLocation,
  WpPackingLine,
  WpParcel,
  WpScanStep,
  WpStrategy,
  WpTask,
  WpTaskLine,
  WpWaveOrderStatus,
  WpWaveRequest,
  WpWaveStatus,
} from '@core';

/** Result of an action of the screens: the text comes from the API (already in the language of the user) or from a key. */
export interface WpFeedback {
  type: 'success' | 'error' | 'warning' | 'info';
  key: string;
  params?: Record<string, string | number>;
  text?: string;
}

/** What a failed request says: the API message of the first validation error or of the problem details, if any. */
export function apiMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as {
    message?: unknown;
    detail?: unknown;
    errors?: Record<string, unknown>;
  } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : null;
  if (typeof first === 'string') {
    return first;
  }
  if (typeof body?.detail === 'string') {
    return body.detail;
  }
  return typeof body?.message === 'string' ? body.message : null;
}

export function failure(error: unknown, key = 'WMSPICK.UI.error.unknown'): WpFeedback {
  const text = apiMessage(error);
  return text === null ? { type: 'error', key } : { type: 'error', key, text };
}

/** Tag colour of a wave status (the status text is always shown with it). */
export function waveStatusColor(status: WpWaveStatus): string {
  switch (status) {
    case 'draft':
      return 'default';
    case 'released':
      return 'blue';
    case 'in_progress':
    case 'partially_picked':
      return 'processing';
    case 'picked':
      return 'cyan';
    case 'packing':
      return 'purple';
    case 'completed':
      return 'success';
    case 'cancelled':
      return 'error';
  }
}

export function waveStatusIcon(status: WpWaveStatus): string {
  switch (status) {
    case 'draft':
      return 'fa-solid fa-pen-ruler';
    case 'released':
      return 'fa-solid fa-paper-plane';
    case 'in_progress':
      return 'fa-solid fa-person-walking';
    case 'partially_picked':
      return 'fa-solid fa-hourglass-half';
    case 'picked':
      return 'fa-solid fa-boxes-stacked';
    case 'packing':
      return 'fa-solid fa-box';
    case 'completed':
      return 'fa-solid fa-circle-check';
    case 'cancelled':
      return 'fa-solid fa-ban';
  }
}

export function lineStatusColor(status: WpLineStatus): string {
  switch (status) {
    case 'pending':
      return 'default';
    case 'picked':
      return 'success';
    case 'short_picked':
      return 'warning';
    case 'skipped':
      return 'orange';
  }
}

export function orderStatusColor(status: WpWaveOrderStatus): string {
  switch (status) {
    case 'pending':
      return 'default';
    case 'picking':
      return 'processing';
    case 'picked':
    case 'staged':
      return 'cyan';
    case 'packed':
      return 'success';
    case 'short_picked':
      return 'warning';
  }
}

/** Whole percentage of picked units (0 to 100). */
export function progressPercent(
  picked: string | number | null | undefined,
  total: string | number | null | undefined,
): number {
  const done = Number(picked ?? 0);
  const all = Number(total ?? 0);
  if (!Number.isFinite(done) || !Number.isFinite(all) || all <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((done / all) * 100)));
}

/** Meters as shown on the screens: one decimal, a thousands separator above 1 km. */
export function formatMeters(value: string | number | null | undefined): string {
  const meters = Number(value ?? 0);
  if (!Number.isFinite(meters)) {
    return '0';
  }
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${meters.toFixed(1)} m`;
}

/** A quantity or weight as a number; the API sends decimals as strings. */
export function toNumber(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Quantity without trailing zeros ("4.0000" becomes "4", "1.5000" becomes "1.5"). */
export function trimQuantity(value: string | number | null | undefined): string {
  return String(toNumber(value));
}

/** The aisle-bay-level address the picker walks to ("A1-03-2"). */
export function locationAddress(location: WpLocation | null | undefined): string {
  if (!location) {
    return '-';
  }
  return [location.aisle, location.bay ?? '-', location.level ?? '-'].join('-');
}

/** The scans a stop needs, in order: the bin, the item, and the cart compartment when the stop has one. */
export function requiredSteps(
  line: Pick<WpTaskLine, 'target_cart_slot_id' | 'allocations'>,
): WpScanStep[] {
  const needsSlot =
    line.target_cart_slot_id !== null ||
    (line.allocations ?? []).some((allocation) => allocation.target_cart_slot_id !== null);
  return needsSlot ? ['location', 'item', 'slot'] : ['location', 'item'];
}

/** Stops of a task still to pick (pending or skipped), in route order. */
export function openLines(task: Pick<WpTask, 'lines'> | null | undefined): WpTaskLine[] {
  return (task?.lines ?? [])
    .filter((line) => line.status === 'pending' || line.status === 'skipped')
    .sort((left, right) => left.route_sequence - right.route_sequence);
}

/** The stop to walk to next: the first pending one, then the skipped ones. */
export function nextLine(task: Pick<WpTask, 'lines'> | null | undefined): WpTaskLine | null {
  const open = openLines(task);
  return open.find((line) => line.status === 'pending') ?? open[0] ?? null;
}

export function closedLineCount(task: Pick<WpTask, 'lines'> | null | undefined): number {
  return (task?.lines ?? []).filter(
    (line) => line.status === 'picked' || line.status === 'short_picked',
  ).length;
}

/** What is left to put in parcels, summed over the lines (units). */
export function remainingUnits(lines: readonly WpPackingLine[]): number {
  return lines.reduce((sum, line) => sum + toNumber(line.remaining), 0);
}

/** Units of a line already in the open parcels besides the one being edited. */
export function packedElsewhere(
  lineId: string,
  parcels: readonly WpParcel[],
  exceptParcelId: string | null,
): number {
  return parcels
    .filter((parcel) => parcel.id !== exceptParcelId)
    .flatMap((parcel) => parcel.items ?? [])
    .filter((item) => item.sales_order_line_id === lineId)
    .reduce((sum, item) => sum + toNumber(item.quantity), 0);
}

/** Theoretical weight of a content: unit weights times quantities plus the tare of the packaging (kilograms, 3 decimals). */
export function theoreticalWeight(
  content: readonly { sales_order_line_id: string; quantity: number }[],
  lines: readonly WpPackingLine[],
  tareKg: number,
): number {
  const total = content.reduce((sum, item) => {
    const line = lines.find(
      (candidate) => candidate.sales_order_line_id === item.sales_order_line_id,
    );
    return sum + item.quantity * toNumber(line?.unit_weight_kg);
  }, tareKg);
  return Math.round(total * 1000) / 1000;
}

/** The weight of a parcel as the workbench shows it: the actual one, else the theoretical one. */
export function parcelWeight(
  parcel: Pick<WpParcel, 'actual_weight_kg' | 'theoretical_weight_kg'>,
): number {
  return toNumber(parcel.actual_weight_kg ?? parcel.theoretical_weight_kg);
}

// --- Route map ---

export interface WpMapSize {
  width: number;
  height: number;
  padding: number;
}

export interface WpMapBin {
  binId: string;
  code: string;
  x: number;
  y: number;
  aisle: string;
  level: number | null;
  sequences: number[];
}

export interface WpMapAisle {
  label: string;
  x: number;
  y1: number;
  y2: number;
  width: number;
}

export interface WpMapStep {
  sequence: number;
  x: number;
  y: number;
  lineId: string;
  status: WpLineStatus;
}

export interface WpRouteMap {
  size: WpMapSize;
  bins: WpMapBin[];
  aisles: WpMapAisle[];
  steps: WpMapStep[];
  /** SVG polyline points of the walk, depot first and last. */
  path: string;
  /** Short arrow heads along the path: position and angle in degrees. */
  arrows: { x: number; y: number; angle: number }[];
  depot: { x: number; y: number };
}

/**
 * Lays the stops of a route out on a drawing: aisles run vertically (floor Y is the position along the aisle, floor X
 * the aisle), the depot sits at the front (bottom left). The drawing keeps the floor proportions and fits the size.
 * Several shelf levels of one bin share a point and are listed as its sequences.
 */
export function buildRouteMap(
  lines: readonly WpTaskLine[],
  locations: readonly WpLocation[],
  size: WpMapSize = { width: 720, height: 420, padding: 36 },
): WpRouteMap {
  const byBin = new Map(locations.map((location) => [location.bin_id, location]));
  const ordered = [...lines]
    .filter((line) => line.source_location_id !== null && byBin.has(line.source_location_id))
    .sort((left, right) => left.route_sequence - right.route_sequence);
  const used = [...new Set(ordered.map((line) => line.source_location_id as string))].map(
    (id) => byBin.get(id) as WpLocation,
  );
  const maxX = Math.max(1, ...used.map((location) => location.x));
  const maxY = Math.max(1, ...used.map((location) => location.y));
  const scale = Math.min(
    (size.width - 2 * size.padding) / maxX,
    (size.height - 2 * size.padding) / maxY,
  );
  const toX = (floorX: number) => Math.round((size.padding + floorX * scale) * 10) / 10;
  const toY = (floorY: number) =>
    Math.round((size.height - size.padding - floorY * scale) * 10) / 10;

  const aisleMap = new Map<string, WpMapAisle>();
  for (const location of used) {
    const key = `${location.zone_code}/${location.aisle}`;
    const existing = aisleMap.get(key);
    aisleMap.set(key, {
      label: existing?.label ?? `${location.zone_code}·${location.aisle}`,
      x: toX(location.x),
      y1: Math.min(existing?.y1 ?? Infinity, toY(maxY)),
      y2: Math.max(existing?.y2 ?? -Infinity, toY(0)),
      width: 14,
    });
  }

  const bins: WpMapBin[] = used.map((location) => ({
    binId: location.bin_id,
    code: location.bin_code,
    x: toX(location.x),
    y: toY(location.y),
    aisle: location.aisle,
    level: location.level,
    sequences: ordered
      .filter((line) => line.source_location_id === location.bin_id)
      .map((line) => line.route_sequence),
  }));

  const steps: WpMapStep[] = ordered.map((line) => {
    const location = byBin.get(line.source_location_id as string) as WpLocation;
    return {
      sequence: line.route_sequence,
      x: toX(location.x),
      y: toY(location.y),
      lineId: line.id,
      status: line.status,
    };
  });

  const depot = { x: toX(0), y: toY(0) };
  const points = [depot, ...steps, depot];
  const arrows: WpRouteMap['arrows'] = [];
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (from.x === to.x && from.y === to.y) {
      continue;
    }
    arrows.push({
      x: Math.round(((from.x + to.x) / 2) * 10) / 10,
      y: Math.round(((from.y + to.y) / 2) * 10) / 10,
      angle: Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI),
    });
  }

  return {
    size,
    bins,
    aisles: [...aisleMap.values()],
    steps,
    path: points.map((point) => `${point.x},${point.y}`).join(' '),
    arrows,
    depot,
  };
}

/** Starts the download of a blob under a file name (labels, pick lists). */
export function saveBlob(blob: Blob, fileName: string, documentRef: Document = document): void {
  const url = URL.createObjectURL(blob);
  const anchor = documentRef.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Opens a blob in a new tab (PDF labels and documents); returns false when the browser blocked the window. */
export function openBlob(blob: Blob, windowRef: Window = window): boolean {
  const url = URL.createObjectURL(blob);
  const opened = windowRef.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return opened !== null;
}

// --- Wave planner form ---

/** What the filter bar of the planner holds. */
export interface WpPlannerState {
  ruleId: string | null;
  warehouseId: string | null;
  strategy: WpStrategy | null;
  customerId: string | null;
  carrierIds: string[];
  deliveryFrom: string;
  deliveryTo: string;
  cutoffTime: string;
  categoryId: string | null;
  singleLineOnly: boolean;
  cartId: string | null;
  operatorId: string | null;
  autoRelease: boolean;
}

export function blankPlanner(): WpPlannerState {
  return {
    ruleId: null,
    warehouseId: null,
    strategy: 'wave',
    customerId: null,
    carrierIds: [],
    deliveryFrom: '',
    deliveryTo: '',
    cutoffTime: '',
    categoryId: null,
    singleLineOnly: false,
    cartId: null,
    operatorId: null,
    autoRelease: false,
  };
}

/** The request of the API from the filter bar: empty filters are left out, so a saved rule keeps its own values. */
export function buildWaveRequest(state: WpPlannerState): WpWaveRequest {
  const request: WpWaveRequest = {};
  const set = <K extends keyof WpWaveRequest>(
    key: K,
    value: WpWaveRequest[K] | null | undefined | '',
  ): void => {
    if (
      value !== null &&
      value !== undefined &&
      value !== '' &&
      !(Array.isArray(value) && value.length === 0)
    ) {
      request[key] = value as WpWaveRequest[K];
    }
  };

  set('rule_id', state.ruleId);
  set('warehouse_id', state.warehouseId);
  set('strategy', state.strategy);
  set('customer_id', state.customerId);
  set('carrier_ids', state.carrierIds);
  set('delivery_date_from', state.deliveryFrom);
  set('delivery_date_to', state.deliveryTo);
  set('cutoff_time', state.cutoffTime);
  set('product_category_id', state.categoryId);
  set('cart_id', state.cartId);
  set('assigned_user_id', state.operatorId);

  if (state.singleLineOnly) {
    request.single_line_only = true;
  }
  if (state.autoRelease) {
    request.auto_release = true;
  }

  return request;
}

/** Whether the planner has what the API needs to select orders: a rule or a warehouse. */
export function plannerReady(state: WpPlannerState): boolean {
  return state.ruleId !== null || state.warehouseId !== null;
}

import {
  GoodsReceipt,
  GrEnforcementMode,
  GrLinePayload,
  GrPackageCondition,
  GrReceiptPayload,
  GrTrackingRequirements,
  GrTrackingRow,
  PoLookupResult,
} from '@domain/goods-receiving/goods-receiving.models';
import { computeTolerance, GrToleranceResult } from '@domain/goods-receiving/goods-receiving-tolerance';

/** A scanner types the code in a burst: every key within this many milliseconds of the previous one. */
export const SCAN_MAX_INTERVAL_MS = 40;
/** Shortest burst that counts as a scan (a hand typing a short PO number never gets there). */
export const SCAN_MIN_LENGTH = 6;

/** One lot / serial row of the technical characteristics drawer. */
export interface TrackingDraft {
  key: string;
  lotNumber: string;
  serialNumber: string;
  expirationDate: string | null;
  manufacturingDate: string | null;
  quantity: number;
  storageLocationId: string | null;
}

/** A purchase order line being received. */
export interface WorkbenchLine {
  purchaseOrderLineId: string;
  lineNumber: number | null;
  itemId: string | null;
  sku: string | null;
  description: string;
  uom: string | null;
  orderedQuantity: number;
  previouslyReceivedQuantity: number;
  remainingQuantity: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  isFinalDelivery: boolean;
  destinationLocationId: string | null;
  notes: string | null;
  requiresQualityControl: boolean;
  requirements: GrTrackingRequirements;
  overPct: number;
  underPct: number;
  mode: GrEnforcementMode;
  /** A buyer already authorised the variance of this line. */
  approvedOverride: boolean;
  trackingRows: TrackingDraft[];
}

export interface WorkbenchHeader {
  purchaseOrderId: string | null;
  warehouseId: string | null;
  supplierDdtNumber: string;
  supplierDdtDate: string | null;
  physicalArrivalDate: string | null;
  carrierName: string;
  trackingNumber: string;
  packageCount: number | null;
  packageCondition: GrPackageCondition;
  packageConditionNotes: string;
  notes: string;
}

/** A problem that stops the save: a dictionary key with its placeholders, and the order line it belongs to. */
export interface WorkbenchIssue {
  key: string;
  params: Record<string, string | number>;
  purchaseOrderLineId: string | null;
}

let nextRowKey = 0;

export function newTrackingDraft(patch: Partial<TrackingDraft> = {}): TrackingDraft {
  nextRowKey += 1;
  return {
    key: `row-${nextRowKey}`,
    lotNumber: '',
    serialNumber: '',
    expirationDate: null,
    manufacturingDate: null,
    quantity: 0,
    storageLocationId: null,
    ...patch,
  };
}

/** Decides whether the typed value came from a scanner (a fast burst of keys) or from a person. */
export function classifyScanInput(keyTimes: readonly number[], value: string): 'barcode' | 'query' {
  const text = value.trim();
  if (text.length < SCAN_MIN_LENGTH || keyTimes.length < text.length - 1) {
    return 'query';
  }
  for (let index = 1; index < keyTimes.length; index += 1) {
    if (keyTimes[index] - keyTimes[index - 1] > SCAN_MAX_INTERVAL_MS) {
      return 'query';
    }
  }
  return 'barcode';
}

/** Receipt lines of the purchase order found by the lookup, nothing received yet. */
export function linesFromLookup(order: PoLookupResult): WorkbenchLine[] {
  return order.lines.map((line) => ({
    purchaseOrderLineId: line.purchase_order_line_id,
    lineNumber: line.line_number,
    itemId: line.item_id,
    sku: line.sku,
    description: line.description,
    uom: line.uom,
    orderedQuantity: line.ordered_quantity,
    previouslyReceivedQuantity: line.received_quantity,
    remainingQuantity: line.remaining_quantity,
    receivedQuantity: 0,
    rejectedQuantity: 0,
    isFinalDelivery: false,
    destinationLocationId: null,
    notes: null,
    requiresQualityControl: line.requires_quality_control,
    requirements: line.tracking_requirements,
    overPct: line.over_delivery_tolerance_pct,
    underPct: line.under_delivery_tolerance_pct,
    mode: line.enforcement_mode,
    approvedOverride: false,
    trackingRows: [],
  }));
}

/** Lines of a saved draft; the lines of the order that were left empty come back from the lookup, when it is given. */
export function linesFromReceipt(receipt: GoodsReceipt, order?: PoLookupResult | null): WorkbenchLine[] {
  const fromReceipt: WorkbenchLine[] = (receipt.lines ?? []).map((line) => ({
    purchaseOrderLineId: line.purchase_order_line_id,
    lineNumber: line.line_number,
    itemId: line.item_id,
    sku: line.item_sku,
    description: line.description,
    uom: line.unit_of_measure,
    orderedQuantity: line.ordered_quantity,
    previouslyReceivedQuantity: line.previously_received_quantity,
    remainingQuantity: line.remaining_quantity,
    receivedQuantity: line.received_quantity,
    rejectedQuantity: line.rejected_quantity,
    isFinalDelivery: line.is_final_delivery,
    destinationLocationId: line.destination_location_id,
    notes: line.notes,
    requiresQualityControl: line.requires_quality_control,
    requirements: line.tracking_requirements,
    overPct: line.over_delivery_pct_applied ?? 0,
    underPct: line.under_delivery_pct_applied ?? 0,
    mode: line.enforcement_mode ?? 'warn',
    approvedOverride: line.tolerance_status === 'approved_override',
    trackingRows: line.tracking.map((row) =>
      newTrackingDraft({
        lotNumber: row.lot_number ?? '',
        serialNumber: row.serial_number ?? '',
        expirationDate: row.expiration_date,
        manufacturingDate: row.manufacturing_date,
        quantity: row.quantity,
        storageLocationId: row.storage_location_id,
      }),
    ),
  }));

  if (!order) {
    return fromReceipt;
  }
  const known = new Set(fromReceipt.map((line) => line.purchaseOrderLineId));
  const extras = linesFromLookup(order).filter((line) => !known.has(line.purchaseOrderLineId));
  return [...fromReceipt, ...extras].sort((a, b) => (a.lineNumber ?? 0) - (b.lineNumber ?? 0));
}

/** True when something is being received (or refused) on the line. */
export function isActiveLine(line: WorkbenchLine): boolean {
  return line.receivedQuantity > 0 || line.rejectedQuantity > 0;
}

/** Quantity that goes to stock or quarantine: received minus rejected. */
export function acceptedQuantity(line: WorkbenchLine): number {
  return Math.max(0, line.receivedQuantity - line.rejectedQuantity);
}

export function lineTolerance(line: WorkbenchLine): GrToleranceResult {
  return computeTolerance({
    orderedQuantity: line.orderedQuantity,
    previouslyReceivedQuantity: line.previouslyReceivedQuantity,
    receivedQuantity: line.receivedQuantity,
    rejectedQuantity: line.rejectedQuantity,
    isFinalDelivery: line.isFinalDelivery,
    overPct: line.overPct,
    underPct: line.underPct,
    mode: line.mode,
    approvedOverride: line.approvedOverride,
  });
}

/** True when the line needs lot, serial or expiry data. */
export function needsTracking(line: WorkbenchLine): boolean {
  const { lot_required, serial_required, expiry_required } = line.requirements;
  return lot_required || serial_required || expiry_required;
}

/** Serial numbers typed or scanned in bulk: one per line, commas, semicolons or tabs also separate them. */
export function parseSerials(text: string): string[] {
  return text
    .split(/[\r\n,;\t]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
}

/** The values that appear more than once (case-sensitive, as the serial numbers are). */
export function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (value === '') {
      continue;
    }
    if (seen.has(value)) {
      duplicates.add(value);
    }
    seen.add(value);
  }
  return [...duplicates];
}

/** One row per serial number (quantity 1), copying lot, dates and bin of the template row. */
export function serialRows(serials: readonly string[], template?: TrackingDraft): TrackingDraft[] {
  return serials.map((serialNumber) =>
    newTrackingDraft({
      serialNumber,
      quantity: 1,
      lotNumber: template?.lotNumber ?? '',
      expirationDate: template?.expirationDate ?? null,
      manufacturingDate: template?.manufacturingDate ?? null,
      storageLocationId: template?.storageLocationId ?? null,
    }),
  );
}

/** Problems of the tracking rows of one line; the rows only count when the item has tracking requirements. */
export function validateTracking(line: WorkbenchLine): WorkbenchIssue[] {
  const accepted = acceptedQuantity(line);
  if (!needsTracking(line) || accepted === 0) {
    return [];
  }
  const issues: WorkbenchIssue[] = [];
  const base = {
    line: line.lineNumber ?? 0,
    sku: line.sku ?? '',
  };
  const add = (key: string, params: Record<string, string | number> = {}): void => {
    issues.push({ key, params: { ...base, ...params }, purchaseOrderLineId: line.purchaseOrderLineId });
  };
  const rows = line.trackingRows;
  const { lot_required, serial_required, expiry_required } = line.requirements;

  if (serial_required) {
    if (rows.length !== accepted || rows.some((row) => row.quantity !== 1)) {
      add('GR.VALIDATION.serialCountMismatch', { expected: accepted, actual: rows.length });
    }
    if (rows.some((row) => row.serialNumber.trim() === '')) {
      add('GR.VALIDATION.serialRequired');
    }
    const duplicates = findDuplicates(rows.map((row) => row.serialNumber.trim()));
    if (duplicates.length > 0) {
      add('GR.VALIDATION.serialDuplicate', { serials: duplicates.join(', ') });
    }
  } else {
    const total = rows.reduce((sum, row) => sum + row.quantity, 0);
    if (Math.abs(total - accepted) > 1e-9) {
      add('GR.VALIDATION.trackingQuantityMismatch', { expected: accepted, actual: total });
    }
  }
  if (lot_required && rows.some((row) => row.lotNumber.trim() === '')) {
    add('GR.VALIDATION.lotRequired');
  }
  if (expiry_required && rows.some((row) => !row.expirationDate)) {
    add('GR.VALIDATION.expiryRequired');
  }
  return issues;
}

/** Everything that stops the save of the receipt: header, quantities and tracking (the contract rules). */
export function validateWorkbench(
  header: WorkbenchHeader,
  lines: readonly WorkbenchLine[],
): WorkbenchIssue[] {
  const issues: WorkbenchIssue[] = [];
  const general = (key: string): void => {
    issues.push({ key, params: {}, purchaseOrderLineId: null });
  };

  if (!header.purchaseOrderId) {
    general('GR.VALIDATION.orderRequired');
  }
  if (!header.warehouseId) {
    general('GR.VALIDATION.warehouseRequired');
  }
  if (header.packageCondition !== 'intact' && header.packageConditionNotes.trim() === '') {
    general('GR.VALIDATION.packageNotesRequired');
  }

  const active = lines.filter(isActiveLine);
  if (active.length === 0) {
    general('GR.VALIDATION.noLines');
  }

  for (const line of active) {
    const params = { line: line.lineNumber ?? 0, sku: line.sku ?? '' };
    if (line.receivedQuantity < 0 || line.rejectedQuantity < 0) {
      issues.push({ key: 'GR.VALIDATION.quantityNegative', params, purchaseOrderLineId: line.purchaseOrderLineId });
    } else if (line.rejectedQuantity > line.receivedQuantity) {
      issues.push({ key: 'GR.VALIDATION.rejectedExceedsReceived', params, purchaseOrderLineId: line.purchaseOrderLineId });
    }
    issues.push(...validateTracking(line));
  }

  // The same serial number cannot arrive twice on one receipt, not even on different lines of the same item.
  const serialsByItem = new Map<string, string[]>();
  for (const line of active.filter((entry) => entry.requirements.serial_required)) {
    const itemKey = line.itemId ?? line.purchaseOrderLineId;
    const list = serialsByItem.get(itemKey) ?? [];
    list.push(...line.trackingRows.map((row) => row.serialNumber.trim()));
    serialsByItem.set(itemKey, list);
  }
  for (const [itemKey, serials] of serialsByItem) {
    const duplicates = findDuplicates(serials);
    const line = active.find((entry) => (entry.itemId ?? entry.purchaseOrderLineId) === itemKey);
    const alreadyReported = issues.some(
      (issue) => issue.key === 'GR.VALIDATION.serialDuplicate' && issue.purchaseOrderLineId === line?.purchaseOrderLineId,
    );
    if (duplicates.length > 0 && !alreadyReported) {
      issues.push({
        key: 'GR.VALIDATION.serialDuplicate',
        params: { line: line?.lineNumber ?? 0, sku: line?.sku ?? '', serials: duplicates.join(', ') },
        purchaseOrderLineId: line?.purchaseOrderLineId ?? null,
      });
    }
  }
  return issues;
}

function nullIfBlank(value: string): string | null {
  const text = value.trim();
  return text === '' ? null : text;
}

function trackingPayload(line: WorkbenchLine): GrTrackingRow[] {
  if (!needsTracking(line) || acceptedQuantity(line) === 0) {
    return [];
  }
  return line.trackingRows.map((row) => ({
    lot_number: nullIfBlank(row.lotNumber),
    serial_number: line.requirements.serial_required ? nullIfBlank(row.serialNumber) : null,
    expiration_date: row.expirationDate,
    manufacturing_date: row.manufacturingDate,
    quantity: line.requirements.serial_required ? 1 : row.quantity,
    storage_location_id: row.storageLocationId,
  }));
}

/** The request body of create / update: only the lines where something is received or refused. */
export function buildPayload(header: WorkbenchHeader, lines: readonly WorkbenchLine[]): GrReceiptPayload {
  const linePayloads: GrLinePayload[] = lines.filter(isActiveLine).map((line) => ({
    purchase_order_line_id: line.purchaseOrderLineId,
    received_quantity: line.receivedQuantity,
    rejected_quantity: line.rejectedQuantity,
    is_final_delivery: line.isFinalDelivery,
    destination_location_id: line.destinationLocationId,
    notes: nullIfBlank(line.notes ?? ''),
    tracking: trackingPayload(line),
  }));

  return {
    purchase_order_id: header.purchaseOrderId ?? '',
    warehouse_id: header.warehouseId ?? '',
    supplier_ddt_number: nullIfBlank(header.supplierDdtNumber),
    supplier_ddt_date: header.supplierDdtDate,
    physical_arrival_date: header.physicalArrivalDate,
    carrier_name: nullIfBlank(header.carrierName),
    tracking_number: nullIfBlank(header.trackingNumber),
    package_count: header.packageCount,
    package_condition: header.packageCondition,
    package_condition_notes: nullIfBlank(header.packageConditionNotes),
    notes: nullIfBlank(header.notes),
    lines: linePayloads,
  };
}

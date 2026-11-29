import { HttpErrorResponse } from '@angular/common/http';
import {
  WeLoadUnit,
  WeLoadUnitStatus,
  WeMapBin,
  WeMapMetric,
  WePutawayBreakdown,
  WeShipmentStatus,
  WeTreeNode,
} from '@core';

/** Result of an action of the screens: the text comes from the API (already in the language of the user) or from a key. */
export interface WeFeedback {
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

export function failure(error: unknown, key = 'WMSENT.UI.error.unknown'): WeFeedback {
  const text = apiMessage(error);
  return text === null ? { type: 'error', key } : { type: 'error', key, text };
}

export function success(key: string, params: Record<string, string | number> = {}): WeFeedback {
  return { type: 'success', key, params };
}

/** Starts the download of a blob under a file name. */
export function saveBlob(blob: Blob, fileName: string, documentRef: Document = document): void {
  const url = URL.createObjectURL(blob);
  const anchor = documentRef.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

// --- Map colours ---

/** CSS class of a bucket of the map: the colours come from the design tokens in the stylesheet. */
export function bucketClass(bucket: string): string {
  return `we-bucket we-bucket--${bucket.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

/** Icon that repeats the bucket for those who cannot rely on colour. */
export function bucketIcon(metric: WeMapMetric, bucket: string): string {
  if (bucket === 'blocked') {
    return 'fa-solid fa-lock';
  }
  switch (metric) {
    case 'occupancy':
      return bucket === 'full'
        ? 'fa-solid fa-box-archive'
        : bucket === 'empty'
          ? 'fa-regular fa-square'
          : 'fa-solid fa-boxes-stacked';
    case 'abc':
      return 'fa-solid fa-gauge-high';
    case 'temperature':
      return bucket === 'frozen'
        ? 'fa-regular fa-snowflake'
        : bucket === 'warm'
          ? 'fa-solid fa-sun'
          : 'fa-solid fa-temperature-half';
    case 'blocked':
      return 'fa-solid fa-lock-open';
  }
}

/** Legend of a lens: the buckets in the order they are shown. */
export function legendOf(metric: WeMapMetric): readonly string[] {
  switch (metric) {
    case 'occupancy':
      return ['empty', 'low', 'medium', 'high', 'full', 'blocked', 'unknown'];
    case 'abc':
      return ['A', 'B', 'C', 'none'];
    case 'temperature':
      return ['frozen', 'chilled', 'ambient', 'warm', 'none'];
    case 'blocked':
      return ['blocked', 'free'];
  }
}

/** Accessible text of a bin tile: path, occupancy and the lock. */
export function binSummary(bin: WeMapBin): string {
  const parts = [bin.full_path_code ?? bin.code];
  if (bin.occupancy_pct !== null) {
    parts.push(`${bin.occupancy_pct}%`);
  }
  if (bin.is_locked) {
    parts.push(bin.block_reason ?? '');
  }
  return parts.filter((part) => part !== '').join(' · ');
}

// --- Load units ---

export function loadUnitStatusColor(status: WeLoadUnitStatus): string {
  switch (status) {
    case 'created':
      return 'default';
    case 'open':
      return 'blue';
    case 'sealed':
      return 'purple';
    case 'stored':
      return 'cyan';
    case 'in_transit':
      return 'processing';
    case 'staged':
      return 'gold';
    case 'shipped':
      return 'success';
    case 'consumed':
      return 'default';
    case 'damaged':
      return 'error';
  }
}

export function loadUnitStatusIcon(status: WeLoadUnitStatus): string {
  switch (status) {
    case 'created':
      return 'fa-regular fa-file';
    case 'open':
      return 'fa-solid fa-box-open';
    case 'sealed':
      return 'fa-solid fa-box';
    case 'stored':
      return 'fa-solid fa-warehouse';
    case 'in_transit':
      return 'fa-solid fa-dolly';
    case 'staged':
      return 'fa-solid fa-truck-ramp-box';
    case 'shipped':
      return 'fa-solid fa-truck-fast';
    case 'consumed':
      return 'fa-solid fa-circle-check';
    case 'damaged':
      return 'fa-solid fa-triangle-exclamation';
  }
}

export function shipmentStatusColor(status: WeShipmentStatus): string {
  switch (status) {
    case 'draft':
      return 'default';
    case 'labelled':
      return 'blue';
    case 'manifested':
      return 'purple';
    case 'dispatched':
      return 'success';
    case 'cancelled':
      return 'error';
  }
}

export function shipmentStatusIcon(status: WeShipmentStatus): string {
  switch (status) {
    case 'draft':
      return 'fa-solid fa-pen';
    case 'labelled':
      return 'fa-solid fa-tag';
    case 'manifested':
      return 'fa-solid fa-clipboard-list';
    case 'dispatched':
      return 'fa-solid fa-truck-fast';
    case 'cancelled':
      return 'fa-solid fa-ban';
  }
}

/** Operations a load unit allows in its state (the API refuses the others). */
export interface WeUnitAbilities {
  pack: boolean;
  nest: boolean;
  move: boolean;
  split: boolean;
  seal: boolean;
  reopen: boolean;
  remove: boolean;
}

export function unitAbilities(
  unit: Pick<WeLoadUnit, 'status' | 'parent_load_unit_id' | 'bin_id'>,
): WeUnitAbilities {
  const editable = ['created', 'open', 'stored'].includes(unit.status);
  const terminal = ['shipped', 'consumed'].includes(unit.status);
  const located = unit.bin_id !== null;
  return {
    pack: editable && located,
    nest: editable && located,
    move: !terminal && located && unit.parent_load_unit_id === null,
    split: editable && located,
    seal: ['open', 'stored'].includes(unit.status),
    reopen: unit.status === 'sealed',
    remove: !['staged', 'shipped'].includes(unit.status),
  };
}

/** Flat rows of the tree (depth first) for the explorer table. */
export function flattenTree(node: WeTreeNode, depth = 0): { node: WeTreeNode; depth: number }[] {
  return [{ node, depth }, ...node.children.flatMap((child) => flattenTree(child, depth + 1))];
}

/** Quantity without trailing zeros: `10.0000` becomes `10`, `2.5000` becomes `2.5`. */
export function trimQuantity(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '0';
  }
  const text = String(value);
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

/** Sum of the parts of a putaway score. */
export function scoreTotal(breakdown: WePutawayBreakdown): number {
  return (
    Math.round(
      (breakdown.velocity + breakdown.capacity + breakdown.consolidation + breakdown.distance) * 10,
    ) / 10
  );
}

/** Share of a criterion in its maximum, as a percentage for the progress bars. */
export function scorePercent(value: number, weight: number): number {
  return weight <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value / weight) * 100)));
}

/** `HH:MM:SS` of a countdown, or null once the cut-off has passed. */
export function formatCountdown(seconds: number | null): string | null {
  if (seconds === null || seconds < 0) {
    return null;
  }
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return [hours, minutes, rest].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Whether a scan equals a code, ignoring case and the surrounding spaces. */
export function sameCode(scanned: string, code: string | null | undefined): boolean {
  return (
    code !== null &&
    code !== undefined &&
    scanned.trim().toLowerCase() === code.trim().toLowerCase()
  );
}

/** Strips the GS1 application identifier `(00)` or `00` of a scanned SSCC, keeping the 18 digits. */
export function normalizeScan(scanned: string): string {
  const trimmed = scanned.replace(/[()\s]/g, '');
  return /^00\d{18}$/.test(trimmed) ? trimmed.slice(2) : trimmed;
}

/** The number of bins a bulk layout would create. */
export function bulkTotal(spec: {
  aisles: number;
  racks: number;
  shelves: number;
  bins: number;
}): number {
  return spec.aisles * spec.racks * spec.shelves * spec.bins;
}

/** Most bins a bulk generation may create (limit of the API). */
export const WE_MAX_BULK_BINS = 5000;

/** Converts a form value to a number, or null when the field is empty. */
export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

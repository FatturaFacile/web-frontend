import { HttpErrorResponse } from '@angular/common/http';
import {
  CutCutLine,
  CutDefectZone,
  CutDemandItem,
  CutDemandPayload,
  CutExecutionStatus,
  CutGrainDirection,
  CutJob,
  CutJobPayload,
  CutJobStatus,
  CutLeftoverZone,
  CutOptimizationType,
  CutPattern,
  CutPlacement,
  CutPoint,
  CutProblem,
  CutRemnantLot,
  CutRemnantStatus,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and operations managers plan, production roles execute. */
export const CUTTING_MODULE = 'cutting';

// --- Outcomes of the writes ---

export interface CutOutcome {
  ok: boolean;
  code: string | null;
  message: string | null;
}

export const CUT_OK: CutOutcome = { ok: true, code: null, message: null };

export interface CutFeedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

export const CUT_UNKNOWN_ERROR_KEY = 'CUTTING.UI.error.unknown';

function problemOf(error: unknown): CutProblem | null {
  if (error instanceof HttpErrorResponse && typeof error.error === 'object' && error.error) {
    return error.error as CutProblem;
  }
  return null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): CutOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const message = problem?.detail?.trim()
    ? problem.detail
    : problem?.message?.trim()
      ? problem.message
      : firstFieldError;
  return { ok: false, code: problem?.code ?? null, message: message ?? null };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<CutOutcome> {
  try {
    await work();
    return CUT_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: CutOutcome, successKey: string): CutFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : { type: 'error', key: CUT_UNKNOWN_ERROR_KEY, text: outcome.message };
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

/** `1234.5` -> `1234.5`, `1000` -> `1000` (no trailing zeros, at most 1 decimal). */
export function formatMm(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function percent(value: number): string {
  return `${(Math.round(value * 10) / 10).toFixed(1)}%`;
}

// --- Status colours (NG-ZORRO tag presets, theme aware) ---

export function jobStatusColor(status: CutJobStatus): string {
  switch (status) {
    case 'Solved':
      return 'blue';
    case 'PartiallyExecuted':
      return 'orange';
    case 'Executed':
      return 'green';
    case 'Cancelled':
      return 'default';
    default:
      return 'default';
  }
}

export function remnantStatusColor(status: CutRemnantStatus): string {
  switch (status) {
    case 'Available':
      return 'green';
    case 'Reserved':
      return 'gold';
    case 'Consumed':
      return 'default';
    case 'Scrapped':
      return 'red';
  }
}

export function executionColor(status: CutExecutionStatus): string {
  switch (status) {
    case 'Executed':
      return 'green';
    case 'InProgress':
      return 'processing';
    default:
      return 'default';
  }
}

// --- Job rules ---

export function isLinear(type: CutOptimizationType): boolean {
  return type === '1D_Linear';
}

/** A job can be changed and solved until it is executed or cancelled. */
export function isJobEditable(job: Pick<CutJob, 'status'>): boolean {
  return job.status === 'Draft' || job.status === 'Solved';
}

/** The shop floor can execute a solved job that is not a simulation. */
export function canExecute(job: Pick<CutJob, 'status' | 'simulation'>): boolean {
  return !job.simulation && (job.status === 'Solved' || job.status === 'PartiallyExecuted');
}

export function totalPieces(items: readonly Pick<CutDemandItem, 'quantity'>[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function allocatedPieces(
  items: readonly Pick<CutDemandItem, 'allocated_quantity'>[],
): number {
  return items.reduce((sum, item) => sum + item.allocated_quantity, 0);
}

// --- KPI strip ---

export interface CutKpis {
  virginUsed: number;
  remnantsReused: number;
  yieldPercent: number;
  reusablePercent: number;
  scrapPercent: number;
  costAfter: number;
  costBefore: number;
  saving: number;
  savingPercent: number;
  unplaced: number;
}

export function kpisOf(job: Pick<CutJob, 'metrics'>): CutKpis {
  const m = job.metrics;
  const saving = m.baseline_material_cost - m.estimated_material_cost;
  return {
    virginUsed: m.total_stock_used,
    remnantsReused: m.existing_remnants_used,
    yieldPercent: m.yield_percent,
    reusablePercent: m.reusable_remnant_percent,
    scrapPercent: m.scrap_percent,
    costAfter: m.estimated_material_cost,
    costBefore: m.baseline_material_cost,
    saving,
    savingPercent: m.baseline_material_cost > 0 ? (saving / m.baseline_material_cost) * 100 : 0,
    unplaced: m.unplaced_pieces,
  };
}

// --- Pattern geometry (SVG viewer) ---

export interface CutViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Margin around the stock (mm) so the labels and the dimensions are not clipped. */
export const VIEW_MARGIN = 60;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 40;

/** The viewport that shows the whole stock item with a margin; a bar is drawn at least 40 mm high so it stays visible. */
export function fitViewBox(pattern: Pick<CutPattern, 'stock'>): CutViewBox {
  const { length_mm: length, width_mm: width } = pattern.stock;
  const height = Math.max(width, 40);
  return {
    x: -VIEW_MARGIN,
    y: -VIEW_MARGIN,
    w: length + VIEW_MARGIN * 2,
    h: height + VIEW_MARGIN * 2,
  };
}

/** Zoom around a point (in stock coordinates) keeping that point under the pointer; `factor` > 1 zooms in. */
export function zoomViewBox(
  box: CutViewBox,
  base: CutViewBox,
  factor: number,
  cx: number,
  cy: number,
): CutViewBox {
  const current = base.w / box.w;
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current * factor));
  const w = base.w / next;
  const h = base.h / next;
  return { x: cx - ((cx - box.x) / box.w) * w, y: cy - ((cy - box.y) / box.h) * h, w, h };
}

export function panViewBox(box: CutViewBox, dx: number, dy: number): CutViewBox {
  return { ...box, x: box.x + dx, y: box.y + dy };
}

export function zoomLevel(box: CutViewBox, base: CutViewBox): number {
  return Math.round((base.w / box.w) * 100) / 100;
}

export function viewBoxAttr(box: CutViewBox): string {
  return `${round(box.x)} ${round(box.y)} ${round(box.w)} ${round(box.h)}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function pointsAttr(points: readonly CutPoint[]): string {
  return points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ');
}

/** The contour of a placement: the true shape (or mitred outline) when the API gives one, else its rectangle. */
export function placementOutline(
  placement: Pick<CutPlacement, 'outline' | 'x_mm' | 'y_mm' | 'width_mm' | 'height_mm'>,
): CutPoint[] {
  if (placement.outline && placement.outline.length >= 3) {
    return placement.outline;
  }
  const { x_mm: x, y_mm: y, width_mm: w, height_mm: h } = placement;
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Bounding box height used to draw a bar piece: a bar shows its profile width, a sheet its real extent. */
export function placementHeight(
  placement: Pick<CutPlacement, 'width_mm' | 'height_mm'>,
  linear: boolean,
): number {
  return linear ? Math.max(placement.width_mm, 1) : placement.height_mm;
}

export function patternHeight(pattern: Pick<CutPattern, 'stock'>): number {
  return Math.max(pattern.stock.width_mm, 40);
}

export function leftoverRect(
  zone: Pick<CutLeftoverZone, 'x' | 'y' | 'length' | 'width'>,
  patternHeightMm: number,
): { x: number; y: number; w: number; h: number } {
  return { x: zone.x, y: zone.y, w: zone.length, h: zone.width > 0 ? zone.width : patternHeightMm };
}

/** Centre of the contour: where the piece number goes. */
export function centroid(points: readonly CutPoint[]): CutPoint {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** Stable colour of a group (production order / customer / label): the same key always gets the same hue. */
export function groupColor(key: string | null | undefined): string {
  const text = key && key.trim() !== '' ? key : '-';
  let hash = 0;
  for (let index = 0; index < text.length; index++) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return `hsl(${(hash * 47) % 360} 62% 52%)`;
}

export function groupKeyOf(
  placement: Pick<
    CutPlacement,
    'source_reference' | 'customer_reference' | 'label' | 'demand_item_id'
  >,
): string {
  return (
    placement.source_reference ||
    placement.customer_reference ||
    placement.label ||
    placement.demand_item_id
  );
}

/** Cut steps in machine order. */
export function stepsOf(pattern: Pick<CutPattern, 'cut_sequence'>): number[] {
  return [...new Set(pattern.cut_sequence.map((cut) => cut.sequence))].sort((a, b) => a - b);
}

/** The cuts a playback up to `step` has made. */
export function cutsUpTo(pattern: Pick<CutPattern, 'cut_sequence'>, step: number): CutCutLine[] {
  return pattern.cut_sequence.filter((cut) => cut.sequence <= step);
}

/** The pieces released by the cuts up to `step`. */
export function releasedUpTo(placements: readonly CutPlacement[], step: number): CutPlacement[] {
  return placements.filter((placement) => placement.step_sequence <= step);
}

/** The first step the operator has not confirmed yet, or null when every piece is cut. */
export function nextPendingStep(pattern: CutPattern): number | null {
  const placements = pattern.placements ?? [];
  const pending = placements.filter((placement) => !placement.cut_confirmed);

  if (pending.length === 0) {
    return null;
  }

  return Math.min(...pending.map((placement) => placement.step_sequence));
}

export function confirmedPieces(pattern: Pick<CutPattern, 'placements'>): number {
  return (pattern.placements ?? []).filter((placement) => placement.cut_confirmed).length;
}

// --- Demand drafts ---

export interface DemandDraft {
  label: string;
  quantity: number;
  length_mm: number | null;
  width_mm: number | null;
  thickness_mm: number | null;
  left_angle_deg: number;
  right_angle_deg: number;
  grain_direction: CutGrainDirection;
  assembly_position: string;
  customer_reference: string;
  contour_text: string;
}

export function blankDemand(): DemandDraft {
  return {
    label: '',
    quantity: 1,
    length_mm: null,
    width_mm: null,
    thickness_mm: null,
    left_angle_deg: 90,
    right_angle_deg: 90,
    grain_direction: 'None',
    assembly_position: '',
    customer_reference: '',
    contour_text: '',
  };
}

export function demandPayload(draft: DemandDraft): CutDemandPayload {
  const contour = parseContour(draft.contour_text);
  return {
    label: blankToNull(draft.label),
    quantity: Math.max(1, Math.round(draft.quantity)),
    length_mm: toNumber(draft.length_mm),
    width_mm: draft.width_mm === null ? null : toNumber(draft.width_mm),
    thickness_mm: draft.thickness_mm === null ? null : toNumber(draft.thickness_mm),
    left_angle_deg: draft.left_angle_deg,
    right_angle_deg: draft.right_angle_deg,
    grain_direction: draft.grain_direction,
    assembly_position: blankToNull(draft.assembly_position),
    customer_reference: blankToNull(draft.customer_reference),
    contour_json: contour.length >= 3 ? contour : null,
  };
}

export function isDemandValid(draft: DemandDraft): boolean {
  const contour = parseContour(draft.contour_text);
  return (
    draft.quantity >= 1 &&
    (contour.length >= 3 || toNumber(draft.length_mm) > 0) &&
    draft.left_angle_deg >= 10 &&
    draft.left_angle_deg <= 170 &&
    draft.right_angle_deg >= 10 &&
    draft.right_angle_deg <= 170
  );
}

/**
 * A contour typed or pasted as JSON (`[[0,0],[10,0],[10,5]]`), as `x,y` pairs one per line / separated by `;`,
 * or copied from a DXF (the first LWPOLYLINE is read).
 */
export function parseContour(text: string): CutPoint[] {
  const source = text.trim();

  if (source === '') {
    return [];
  }

  if (source.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(source);
      return Array.isArray(parsed) ? pointsOf(parsed) : [];
    } catch {
      return [];
    }
  }

  if (/\bLWPOLYLINE\b/.test(source)) {
    return contourFromDxf(source);
  }

  return pointsOf(
    source
      .split(/[;\n]/)
      .map((pair) => pair.split(/[,\s]+/).filter((part) => part !== ''))
      .filter((pair) => pair.length === 2),
  );
}

function pointsOf(raw: unknown[]): CutPoint[] {
  const points: CutPoint[] = [];
  for (const entry of raw) {
    if (Array.isArray(entry) && entry.length >= 2) {
      const x = Number(entry[0]);
      const y = Number(entry[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        points.push([x, y]);
      }
    }
  }
  return points;
}

/** The vertices (group codes 10 / 20) of the first LWPOLYLINE of an ASCII DXF. */
export function contourFromDxf(text: string): CutPoint[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const start = lines.findIndex((line, index) => line === 'LWPOLYLINE' && lines[index - 1] === '0');

  if (start < 0) {
    return [];
  }

  const points: CutPoint[] = [];
  let x: number | null = null;

  for (let index = start + 1; index + 1 < lines.length; index += 2) {
    const code = lines[index];
    const value = lines[index + 1];

    if (code === '0') {
      break;
    }
    if (code === '10') {
      x = Number(value);
    } else if (code === '20' && x !== null) {
      points.push([x, Number(value)]);
      x = null;
    }
  }

  return points.filter(([px, py]) => Number.isFinite(px) && Number.isFinite(py));
}

export function demandTitle(item: Pick<CutDemandItem, 'label' | 'length_mm' | 'width_mm'>): string {
  const size = item.width_mm > 0 ? `${item.length_mm} × ${item.width_mm}` : `${item.length_mm}`;
  return item.label ? `${item.label} (${size})` : size;
}

// --- Job payload ---

export interface JobDraft {
  name: string;
  optimization_type: CutOptimizationType;
  material: string;
  alloy: string;
  thickness_mm: number | null;
  finish: string;
  color: string;
  simulation: boolean;
  notes: string;
}

export function blankJob(): JobDraft {
  return {
    name: '',
    optimization_type: '1D_Linear',
    material: '',
    alloy: '',
    thickness_mm: null,
    finish: '',
    color: '',
    simulation: false,
    notes: '',
  };
}

export function jobPayload(draft: JobDraft): CutJobPayload {
  return {
    name: draft.name.trim(),
    optimization_type: draft.optimization_type,
    material: draft.material.trim(),
    alloy: blankToNull(draft.alloy),
    thickness_mm: draft.thickness_mm,
    finish: blankToNull(draft.finish),
    color: blankToNull(draft.color),
    simulation: draft.simulation,
    notes: blankToNull(draft.notes),
  };
}

export function isJobValid(draft: JobDraft): boolean {
  return draft.name.trim() !== '' && draft.material.trim() !== '';
}

// --- Defect editor and rack ---

export interface Bounds {
  length: number;
  width: number;
}

/** The rectangle between two corners (stock coordinates) clamped to the slab; null when it is too small to be a defect. */
export function rectFromCorners(
  a: CutPoint,
  b: CutPoint,
  bounds: Bounds,
  minSize = 5,
): CutDefectZone | null {
  const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);
  const x1 = clamp(Math.min(a[0], b[0]), bounds.length);
  const x2 = clamp(Math.max(a[0], b[0]), bounds.length);
  const y1 = clamp(Math.min(a[1], b[1]), bounds.width);
  const y2 = clamp(Math.max(a[1], b[1]), bounds.width);

  if (x2 - x1 < minSize || y2 - y1 < minSize) {
    return null;
  }

  return { x: round(x1), y: round(y1), width: round(x2 - x1), height: round(y2 - y1) };
}

/** Remnants by rack location for the visual rack view; the ones without a location go to the empty key. */
export function groupByLocation(lots: readonly CutRemnantLot[]): Map<string, CutRemnantLot[]> {
  const groups = new Map<string, CutRemnantLot[]>();
  for (const lot of [...lots].sort((a, b) => (a.location ?? '').localeCompare(b.location ?? ''))) {
    const key = lot.location ?? '';
    groups.set(key, [...(groups.get(key) ?? []), lot]);
  }
  return groups;
}

export function remnantMeasure(
  lot: Pick<CutRemnantLot, 'kind' | 'length_mm' | 'width_mm' | 'thickness_mm'>,
): string {
  const base = lot.kind === 'SHEET' ? `${lot.length_mm} × ${lot.width_mm}` : `${lot.length_mm}`;
  return lot.thickness_mm > 0 ? `${base} × ${lot.thickness_mm}` : base;
}

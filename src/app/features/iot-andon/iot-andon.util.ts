import { HttpErrorResponse } from '@angular/common/http';
import { IotDisplayStatus, IotDispatchStatus, IotProblem } from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const IOT_MODULE = 'industrial_iot';

/** Seconds between two refreshes of the Andon board. */
export const BOARD_REFRESH_SECONDS = 10;

export interface IotOutcome {
  ok: boolean;
  /** Translation key of the refusal (`iot.error.<code>`), null on success. */
  errorKey: string | null;
  detail: string | null;
  errors: Record<string, string[]>;
}

export const IOT_OK: IotOutcome = { ok: true, errorKey: null, detail: null, errors: {} };

export function errorKey(code: string | null | undefined): string {
  return `iot.error.${code ? code : 'generic'}`;
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function problemOf(error: unknown): Promise<IotProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as IotProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as IotProblem) : null;
}

export async function failureOf(error: unknown): Promise<IotOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
  };
}

/** High-contrast colour of an Andon tile: `[background, foreground]`. */
export const STATUS_COLORS: Record<IotDisplayStatus, readonly [string, string]> = {
  RUNNING_PRODUCTION: ['#237804', '#ffffff'],
  SETUP: ['#d48806', '#000000'],
  IDLE_STARVED: ['#fadb14', '#000000'],
  UNPLANNED_BREAKDOWN: ['#cf1322', '#ffffff'],
  PLANNED_MAINTENANCE: ['#096dd9', '#ffffff'],
  OFFLINE: ['#595959', '#ffffff'],
};

export function statusColors(status: string): readonly [string, string] {
  return STATUS_COLORS[status as IotDisplayStatus] ?? STATUS_COLORS.OFFLINE;
}

/** Colour of a gauge value: red below 60 %, amber below 85 %, green from there. */
export function gaugeColor(value: number): string {
  if (value < 60) {
    return '#cf1322';
  }
  return value < 85 ? '#d48806' : '#237804';
}

export function clampPct(value: number | null | undefined): number {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}

export function dispatchColor(status: IotDispatchStatus): string {
  switch (status) {
    case 'ACKNOWLEDGED':
      return 'green';
    case 'FAILED':
      return 'red';
    default:
      return 'gold';
  }
}

/** `1h 05m 03s`-style duration of a stop. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${two(m)}m ${two(s)}s` : `${m}m ${two(s)}s`;
}

export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Point of a radial gauge: arc length of a `value` % on a circle of radius `radius`. */
export function arcDash(value: number, radius: number): { length: number; gap: number } {
  const circumference = 2 * Math.PI * radius;
  const length = (clampPct(value) / 100) * circumference;
  return { length, gap: circumference - length };
}

export interface ChartPoint {
  x: number;
  y: number;
}

/** Scales a series to an SVG box (y grows downwards); a flat series is drawn in the middle. */
export function scaleSeries(values: number[], width: number, height: number, padding = 4): ChartPoint[] {
  if (values.length === 0) {
    return [];
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const step = values.length > 1 ? (width - 2 * padding) / (values.length - 1) : 0;
  return values.map((value, index) => ({
    x: padding + index * step,
    y: span === 0 ? height / 2 : height - padding - ((value - min) / span) * (height - 2 * padding),
  }));
}

export function pointsAttribute(points: ChartPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/** Saves a downloaded blob under `fileName`. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** `YYYY-MM-DD` of a local date. */
export function toIsoDate(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The filters of a date range picker value (`[from, to]` or empty). */
export function rangeFilters(range: Date[] | null | undefined): { from?: string; to?: string } {
  return range && range.length === 2 ? { from: toIsoDate(range[0]), to: toIsoDate(range[1]) } : {};
}

/** Bars and cumulative line of a Pareto chart in an SVG box of `width` x `height`. */
export function paretoGeometry(
  items: { seconds: number; cumulative_pct: number }[],
  width: number,
  height: number,
  padding = 24,
): { bars: { x: number; y: number; w: number; h: number }[]; line: ChartPoint[] } {
  if (items.length === 0) {
    return { bars: [], line: [] };
  }
  const max = Math.max(...items.map((i) => i.seconds), 1);
  const slot = (width - 2 * padding) / items.length;
  const plotH = height - 2 * padding;
  const bars = items.map((item, index) => {
    const h = (item.seconds / max) * plotH;
    return { x: padding + index * slot + slot * 0.15, y: height - padding - h, w: slot * 0.7, h };
  });
  const line = items.map((item, index) => ({
    x: padding + index * slot + slot / 2,
    y: height - padding - (clampPct(item.cumulative_pct) / 100) * plotH,
  }));
  return { bars, line };
}

/** Empty string to null, the rest trimmed. */
export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

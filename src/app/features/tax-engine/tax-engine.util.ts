import { HttpErrorResponse } from '@angular/common/http';
import {
  TeDeterminationPayload,
  TeLine,
  TeProblem,
  TeCountrySales,
  TeTaxCategory,
  TeVatCode,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const TAX_ENGINE_MODULE = 'tax_engine';

// --- Outcomes of the writes ---

/** What a write answers: the screens show the refusal of the API through the dictionary. */
export interface TeOutcome {
  ok: boolean;
  /** Code of the refusal (`no_rate_for_date`, ...): the text is `TAXENG.ERR.<code>`. Null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API (used when the dictionary has no text for the code). */
  message: string | null;
  context: Record<string, string | number> | undefined;
}

export const TE_OK: TeOutcome = { ok: true, code: null, message: null, context: undefined };

export function failureOf(error: unknown): TeOutcome {
  const problem: TeProblem | null =
    error instanceof HttpErrorResponse && typeof error.error === 'object' ? error.error : null;
  const context: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (typeof value === 'string' || typeof value === 'number') {
      context[key] = value;
    }
  }
  return {
    ok: false,
    code: problem?.code ?? null,
    message: problem?.detail ?? null,
    context: Object.keys(context).length > 0 ? context : undefined,
  };
}

/** Runs a request and turns a refusal into an outcome. */
export async function attempt(work: () => Promise<unknown>): Promise<TeOutcome> {
  try {
    await work();
    return TE_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: TeOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = `TAXENG.ERR.${outcome.code}`;
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }
  return outcome.message ?? translate('TAXENG.FEEDBACK.unknown');
}

/** Saves a blob as a file download (browser only). */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// --- Dates, numbers and quarters ---

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Decimal string with two fraction digits for a form value. */
export function toAmount(value: number | string | null | undefined): string {
  return toNumber(value).toFixed(2);
}

export function formatMoney(value: string | number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(toNumber(value));
}

/** Quarter label of a date, `2026-Q1`. */
export function quarterOf(date: Date): string {
  return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
}

/** The quarters of a year, newest first, as `YYYY-Qn` labels. */
export function quartersOfYear(year: number): string[] {
  return [4, 3, 2, 1].map((quarter) => `${year}-Q${quarter}`);
}

/** Year and quarter number of a `YYYY-Qn` label. */
export function parseQuarter(label: string): { year: number; quarter: number } | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(label);
  return match ? { year: Number(match[1]), quarter: Number(match[2]) } : null;
}

// --- Decision trace ---

/** Share of the criteria of a trace step that held, 0 to 100. */
export function passedShare(criteria: { passed: boolean }[]): number {
  return criteria.length === 0
    ? 0
    : Math.round((criteria.filter((criterion) => criterion.passed).length / criteria.length) * 100);
}

// --- Pro rata timeline ---

export interface TeTimelineSegment {
  line: TeLine;
  /** Left offset and width of the segment on the bar, percent of the period. */
  left: number;
  width: number;
  /** Index of the segment, used to alternate the colours. */
  index: number;
}

/** The segments of the split on a bar that spans the whole period: widths follow the allocation units. */
export function timelineSegments(lines: TeLine[]): TeTimelineSegment[] {
  const total = lines.reduce((sum, line) => sum + line.allocation_units, 0);
  let offset = 0;
  return lines.map((line, index) => {
    const width = total === 0 ? 100 / lines.length : (line.allocation_units / total) * 100;
    const segment = { line, left: offset, width, index };
    offset += width;
    return segment;
  });
}

// --- Rates ---

/** The rate valid on a date of a code, from its intervals (null when none covers the date). */
export function rateOn(code: Pick<TeVatCode, 'intervals'>, date: string): string | null {
  const interval = code.intervals.find(
    (candidate) =>
      candidate.valid_from_date <= date &&
      (candidate.valid_to_date === null || candidate.valid_to_date >= date),
  );
  return interval?.percentage_rate ?? null;
}

/** Whether a new interval collides with the existing ones (inclusive dates, null end = open). */
export function overlapsAny(
  intervals: { id: string; valid_from_date: string; valid_to_date: string | null }[],
  from: string,
  to: string | null,
  ignoreId?: string,
): boolean {
  return intervals.some(
    (interval) =>
      interval.id !== ignoreId &&
      (to === null || interval.valid_from_date <= to) &&
      (interval.valid_to_date === null || from <= interval.valid_to_date),
  );
}

export const CATEGORY_COLORS: Record<TeTaxCategory, string> = {
  standard: 'blue',
  reduced: 'green',
  super_reduced: 'cyan',
  hotel_special: 'purple',
  exempt: 'gold',
  reverse_charge: 'magenta',
  out_of_scope: 'default',
};

// --- Tile map of Europe ---

/** Position of every country on the tile grid (column, row): a cartogram, so no map data or CDN is needed. */
export const TILE_GRID: Record<string, readonly [number, number]> = {
  SE: [5, 0],
  FI: [6, 0],
  DK: [4, 1],
  EE: [6, 1],
  IE: [1, 2],
  NL: [3, 2],
  DE: [4, 2],
  PL: [5, 2],
  LV: [6, 2],
  BE: [3, 3],
  CZ: [4, 3],
  SK: [5, 3],
  LT: [6, 3],
  FR: [2, 4],
  LU: [3, 4],
  AT: [4, 4],
  HU: [5, 4],
  RO: [6, 4],
  BG: [7, 4],
  PT: [0, 5],
  ES: [1, 5],
  CH: [3, 5],
  IT: [4, 5],
  SI: [5, 5],
  HR: [6, 5],
  MT: [4, 6],
  GR: [6, 6],
  CY: [8, 6],
};

export const TILE_SIZE = 52;
export const TILE_GAP = 4;

export interface TeTile {
  iso: string;
  x: number;
  y: number;
  level: number;
  sales: TeCountrySales | null;
}

/** Colour level 0 (no sales) to 5 of a country against the best one. */
export function choroplethLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) {
    return 0;
  }
  return Math.min(5, Math.max(1, Math.ceil((value / max) * 5)));
}

/** Tiles of the map with the colour level of the revenue of each country. */
export function mapTiles(countries: TeCountrySales[]): TeTile[] {
  const byIso = new Map(countries.map((country) => [country.country_iso2, country]));
  const max = Math.max(0, ...countries.map((country) => toNumber(country.revenue_eur)));
  return Object.entries(TILE_GRID).map(([iso, [column, row]]) => {
    const sales = byIso.get(iso) ?? null;
    return {
      iso,
      x: column * (TILE_SIZE + TILE_GAP),
      y: row * (TILE_SIZE + TILE_GAP),
      level: choroplethLevel(toNumber(sales?.revenue_eur), max),
      sales,
    };
  });
}

// --- Gauges ---

export type TeGaugeStatus = 'success' | 'active' | 'exception';

/** Status of a threshold progress bar: reached is an exception (the regime applies), above 80 % warns. */
export function gaugeStatus(percent: number, exceeded: boolean): TeGaugeStatus {
  if (exceeded) {
    return 'exception';
  }
  return percent >= 80 ? 'active' : 'success';
}

// --- Simulator form ---

export interface TeSimulatorForm {
  seller_country: string;
  ship_from_country: string;
  ship_to_country: string;
  buyer_type: TeDeterminationPayload['buyer_type'];
  product_tax_group: TeDeterminationPayload['product_tax_group'];
  net_amount: number;
  currency: string;
  invoice_date: Date | null;
  service_start: Date | null;
  service_end: Date | null;
  vies_valid: boolean;
  allocation_method: TeDeterminationPayload['allocation_method'];
  document_locale: TeDeterminationPayload['document_locale'];
}

/** The request body of the simulator form (blank dates become null; the VIES flag only means something for a business buyer). */
export function determinationPayload(form: TeSimulatorForm, today: Date = new Date()): TeDeterminationPayload {
  return {
    seller_country: form.seller_country,
    ship_from_country: form.ship_from_country || form.seller_country,
    ship_to_country: form.ship_to_country,
    buyer_type: form.buyer_type,
    product_tax_group: form.product_tax_group,
    net_amount: toAmount(form.net_amount),
    currency: form.currency.toUpperCase(),
    invoice_date: toIsoDate(form.invoice_date ?? today),
    service_period_start_date: form.service_start ? toIsoDate(form.service_start) : null,
    service_period_end_date: form.service_end ? toIsoDate(form.service_end) : null,
    buyer_vies_valid: form.buyer_type === 'B2B_ValidViesOrUid' ? form.vies_valid : null,
    buyer_vat_number: null,
    document_locale: form.document_locale,
    oss_threshold_exceeded: null,
    ch_mail_order_threshold_exceeded: null,
    consignment_value_eur: null,
    consignment_tax_chf: null,
    allocation_method: form.allocation_method,
  };
}

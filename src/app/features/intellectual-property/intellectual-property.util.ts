import { HttpErrorResponse } from '@angular/common/http';
import {
  ContactResource,
  IpAnnuity,
  IpAnnuityStatus,
  IpCoverageState,
  IpMoneyMap,
  IpProblem,
  IpRoyaltyTier,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) and of the feature flag. */
export const INTELLECTUAL_PROPERTY_MODULE = 'intellectual_property';

/** Weight of the qualifying costs in the OECD nexus fraction (the 30% uplift of the modified nexus approach). */
export const NEXUS_UPLIFT = 1.3;

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface IpOutcome {
  ok: boolean;
  /** Translation key of the refusal (`intellectualProperty.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
}

export const IP_OK: IpOutcome = { ok: true, errorKey: null, detail: null, errors: {} };

export function errorKey(code: string | null | undefined): string {
  return `intellectualProperty.error.${code ? code : 'generic'}`;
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
export async function problemOf(error: unknown): Promise<IpProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as IpProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as IpProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<IpOutcome> {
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

// --- Numbers, dates, money ---

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

export function numberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function toDateParam(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayParam(now: Date = new Date()): string {
  return toDateParam(now);
}

/** The date a date picker hands over (`Date`, ISO text, `YYYY-MM-DD`) as `YYYY-MM-DD`, null when empty. */
export function dateParamOf(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : toDateParam(value);
  }
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/** A `YYYY-MM-DD` text as a local date (no timezone shift), null when it is not a date. */
export function parseDateParam(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const start = parseDateParam(from);
  const end = parseDateParam(to);
  if (start === null || end === null) {
    return 0;
  }
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** The `[currency, amount]` pairs of a money map; the API sends an empty map as `[]`. */
export function moneyEntries(map: IpMoneyMap | null | undefined): [string, number][] {
  if (!map || Array.isArray(map)) {
    return [];
  }
  return Object.entries(map);
}

/** Sum of the amounts of a money map (only meaningful when it holds a single currency). */
export function moneyTotal(map: IpMoneyMap | null | undefined): number {
  return moneyEntries(map).reduce((sum, [, amount]) => sum + amount, 0);
}

// --- Quarters ---

export interface QuarterOption {
  /** `YYYY-Q` */
  value: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  start: string;
  end: string;
}

function lastDayOf(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** First and last day of a calendar quarter. */
export function quarterRange(year: number, quarter: 1 | 2 | 3 | 4): { start: string; end: string } {
  const firstMonth = (quarter - 1) * 3 + 1;
  const lastMonth = firstMonth + 2;
  return {
    start: `${year}-${pad(firstMonth)}-01`,
    end: `${year}-${pad(lastMonth)}-${pad(lastDayOf(year, lastMonth))}`,
  };
}

export function quarterOption(year: number, quarter: 1 | 2 | 3 | 4): QuarterOption {
  return { value: `${year}-${quarter}`, year, quarter, ...quarterRange(year, quarter) };
}

/** The quarter that contains the date. */
export function quarterOf(now: Date = new Date()): QuarterOption {
  return quarterOption(now.getFullYear(), (Math.floor(now.getMonth() / 3) + 1) as 1 | 2 | 3 | 4);
}

/** The latest quarters, newest first, starting from the one that contains the date. */
export function quarterOptions(count = 12, now: Date = new Date()): QuarterOption[] {
  const options: QuarterOption[] = [];
  let { year, quarter } = quarterOf(now);
  for (let index = 0; index < count; index++) {
    options.push(quarterOption(year, quarter));
    if (quarter === 1) {
      quarter = 4;
      year -= 1;
    } else {
      quarter = (quarter - 1) as 1 | 2 | 3 | 4;
    }
  }
  return options;
}

// --- OECD nexus ---

/** `min(1, (a + b) x 1.30 / (a + b + c + d))`; one when there are no costs at all. Preview only: the API is the authority. */
export function nexusRatio(
  internal: number,
  outsourcedUnrelated: number,
  relatedParty: number,
  acquisition: number,
): number {
  const qualifying = Math.max(0, internal) + Math.max(0, outsourcedUnrelated);
  const total = qualifying + Math.max(0, relatedParty) + Math.max(0, acquisition);
  if (total <= 0) {
    return 1;
  }
  return Math.min(1, (qualifying * NEXUS_UPLIFT) / total);
}

/** A ratio (0..1) as a percentage rounded to one decimal for the gauge (0..100). */
export function ratioToPercent(ratio: number | null | undefined): number {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return 0;
  }
  return Math.round(Math.min(1, Math.max(0, ratio)) * 1000) / 10;
}

/** Colour of the nexus gauge: full relief, partial relief, or little relief. */
export function nexusColor(ratio: number): string {
  if (ratio >= 0.9) {
    return '#52c41a';
  }
  return ratio >= 0.6 ? '#faad14' : '#f5222d';
}

// --- Royalty tiers ---

export function emptyTier(min = 0): IpRoyaltyTier {
  return { min, max: null, rate_percent: null, fixed_unit_amount: null };
}

/** Whether the tiers start at zero, are contiguous and only the last one is open ended (mirrors the API rule). */
export function areTiersValid(tiers: readonly IpRoyaltyTier[]): boolean {
  if (tiers.length === 0 || tiers[0].min !== 0) {
    return false;
  }
  return tiers.every((tier, index) => {
    const last = index === tiers.length - 1;
    if (last) {
      return tier.max === null || tier.max > tier.min;
    }
    return tier.max !== null && tier.max > tier.min && tiers[index + 1].min === tier.max;
  });
}

// --- Display helpers ---

/** Colour of an annuity status tag. */
export function annuityColor(status: IpAnnuityStatus): string {
  switch (status) {
    case 'PAID':
      return 'green';
    case 'DUE_SOON':
      return 'orange';
    case 'IN_GRACE_PERIOD':
      return 'red';
    case 'LAPSED':
      return 'volcano';
    case 'WAIVED_ABANDONED':
      return 'default';
    default:
      return 'blue';
  }
}

/** Days left of the grace period (negative once it is over); null when the annuity is closed. */
export function graceDaysLeft(row: IpAnnuity, today: string = todayParam()): number | null {
  if (row.payment_status === 'PAID' || row.payment_status === 'WAIVED_ABANDONED') {
    return null;
  }
  return daysBetween(today, row.grace_period_end_date);
}

/** Whether an annuity can still be paid or waived. */
export function isOpenAnnuity(row: IpAnnuity): boolean {
  return row.payment_status !== 'PAID' && row.payment_status !== 'WAIVED_ABANDONED';
}

export const COVERAGE_FILL: Record<IpCoverageState, string> = {
  GRANTED: '#52c41a',
  PENDING: '#1677ff',
  EXPIRING: '#fa541c',
  NONE: '#d9d9d9',
};

/** Name of a contact for the pickers. */
export function contactLabel(contact: ContactResource): string {
  const company = (contact.company_name ?? '').trim();
  if (company !== '') {
    return company;
  }
  return [contact.first_name, contact.last_name].filter(Boolean).join(' ').trim() || contact.id;
}

/** Only the trademarks and the industrial designs carry Nice classes. */
export function supportsNiceClasses(ipType: string | null | undefined): boolean {
  return ipType === 'TRADEMARK' || ipType === 'INDUSTRIAL_DESIGN';
}

/** The office or country code a filing at the office is usually recorded under (`EP` EPO, `EM` EUIPO, `WO` WIPO). */
export const OFFICE_COUNTRY: Record<string, string> = {
  IPI_CH: 'CH',
  UIBM_IT: 'IT',
  EPO: 'EP',
  EUIPO: 'EM',
  WIPO_PCT: 'WO',
  WIPO_MADRID: 'WO',
  USPTO: 'US',
  CNIPA: 'CN',
};

/** Country and regional codes the filing form offers (ISO 3166 alpha-2 plus the EP, EM and WO regional codes). */
export const COUNTRY_CODES: readonly string[] = [
  'CH',
  'IT',
  'EP',
  'EM',
  'WO',
  'DE',
  'FR',
  'GB',
  'ES',
  'AT',
  'NL',
  'BE',
  'LU',
  'PT',
  'IE',
  'SE',
  'DK',
  'FI',
  'NO',
  'PL',
  'CZ',
  'HU',
  'RO',
  'GR',
  'TR',
  'US',
  'CA',
  'MX',
  'BR',
  'AR',
  'CN',
  'JP',
  'KR',
  'IN',
  'SG',
  'HK',
  'TW',
  'AU',
  'NZ',
  'AE',
  'SA',
  'ZA',
  'RU',
  'IL',
];

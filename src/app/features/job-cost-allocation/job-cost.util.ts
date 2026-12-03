import { HttpErrorResponse } from '@angular/common/http';
import {
  JOBCOST_MANUAL_DRIVERS,
  JobCostDriverBasePayload,
  JobCostDriverType,
  JobCostDriverWeight,
  JobCostEligibilityFilters,
  JobCostPool,
  JobCostPoolPayload,
  JobCostRunStatus,
  JobCostTier,
  JobCostWeightsResult,
} from '@core';

// --- Problem details ---

export interface JobCostProblem {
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

/** Reads the RFC 7807 body of a failed request: the screens show the localised `detail` of the API. */
export function problemOf(error: unknown): JobCostProblem {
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

/** Dictionary key of a warning code of the allocation engine (`JOBCOST.ERR.<UPPERCASE_CODE>`). */
export function warningKey(code: string): string {
  return `JOBCOST.ERR.${code.toUpperCase()}`;
}

/** Drops the null / empty values of a filter object before it becomes a query string. */
export function activeFilters<T extends object>(filters: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([, value]) => value !== null && value !== undefined && value !== '',
    ),
  ) as Partial<T>;
}

// --- Exact decimal arithmetic on API strings (BigInt, no floats) ---

const DECIMAL_PATTERN = /^([+-]?)(\d+)(?:\.(\d+))?$/;

function powTen(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

/** Quotient rounded half away from zero. */
function divideRounded(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n !== denominator < 0n;
  const absNumerator = numerator < 0n ? -numerator : numerator;
  const absDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = (absNumerator * 2n + absDenominator) / (absDenominator * 2n);
  return negative ? -quotient : quotient;
}

/** Parses a decimal string into an integer scaled by `10^scale` (rounded half away from zero); `null` for anything that is not a number. */
export function parseScaled(value: string | null | undefined, scale: number): bigint | null {
  if (value === null || value === undefined) {
    return null;
  }
  const match = DECIMAL_PATTERN.exec(value.trim().replace(',', '.'));
  if (match === null) {
    return null;
  }
  const [, sign, integer, fraction = ''] = match;
  const digits = BigInt(integer + fraction);
  const scaled = divideRounded(digits * powTen(scale), powTen(fraction.length));
  return sign === '-' ? -scaled : scaled;
}

/** Formats an integer scaled by `10^scale` as a decimal string ("-12.50"). */
export function formatScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const base = powTen(scale);
  const integer = (absolute / base).toString();
  const fraction = scale === 0 ? '' : `.${(absolute % base).toString().padStart(scale, '0')}`;
  return `${negative && absolute !== 0n ? '-' : ''}${integer}${fraction}`;
}

/** Exact sum of decimal strings (values that are not numbers count as zero), `scale` decimals. */
export function sumDecimals(values: readonly (string | null | undefined)[], scale = 2): string {
  const total = values.reduce<bigint>((sum, value) => sum + (parseScaled(value, scale) ?? 0n), 0n);
  return formatScaled(total, scale);
}

/** Exact `left - right` of two decimal strings, `scale` decimals. */
export function subtractDecimals(
  left: string | null | undefined,
  right: string | null | undefined,
  scale = 2,
): string {
  return formatScaled((parseScaled(left, scale) ?? 0n) - (parseScaled(right, scale) ?? 0n), scale);
}

/** `part / base * 100` with `decimals` decimals; `null` when the base is zero or a value is not a number. */
export function percentOf(
  part: string | null | undefined,
  base: string | null | undefined,
  decimals = 2,
): string | null {
  const numerator = parseScaled(part, 2);
  const denominator = parseScaled(base, 2);
  if (numerator === null || denominator === null || denominator === 0n) {
    return null;
  }
  return formatScaled(divideRounded(numerator * 100n * powTen(decimals), denominator), decimals);
}

/** `numerator / denominator` with `decimals` decimals (inputs read with `inputScale` decimals); `null` when the denominator is zero or a value is not a number. */
export function ratioOf(
  numerator: string | null | undefined,
  denominator: string | null | undefined,
  decimals = 2,
  inputScale = 4,
): string | null {
  const top = parseScaled(numerator, inputScale);
  const bottom = parseScaled(denominator, inputScale);
  if (top === null || bottom === null || bottom === 0n) {
    return null;
  }
  return formatScaled(divideRounded(top * powTen(decimals), bottom), decimals);
}

/** Sign of a decimal string: -1, 0 or 1 (`null` and invalid values are 0). */
export function signOf(value: string | null | undefined): -1 | 0 | 1 {
  const scaled = parseScaled(value, 6);
  if (scaled === null || scaled === 0n) {
    return 0;
  }
  return scaled < 0n ? -1 : 1;
}

// --- Allocation keys ---

export function isManualDriver(driver: JobCostDriverType | null | undefined): boolean {
  return driver !== null && driver !== undefined && JOBCOST_MANUAL_DRIVERS.includes(driver);
}

/** `nz-tag` colour of a cost tier badge. */
export function tierColor(tier: JobCostTier | null): string {
  return tier === 'industrial_overhead' ? 'blue' : tier === 'general_admin' ? 'purple' : 'default';
}

/** `nz-tag` colour of a run status. */
export function runStatusColor(status: JobCostRunStatus): string {
  return status === 'consolidated' ? 'green' : status === 'reversed' ? 'red' : 'gold';
}

// --- Manual driver weights ---

export const WEIGHT_SCALE = 6;
const HUNDRED_PERCENT = 100n * powTen(WEIGHT_SCALE);

export interface WeightBaseInput {
  project_id: string;
  /** Raw text typed by the controller; blank counts as zero. */
  raw_base_value: string;
}

/** A base is valid when blank (zero) or a non negative decimal number. */
export function isValidBase(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return true;
  }
  const scaled = parseScaled(trimmed, WEIGHT_SCALE);
  return scaled !== null && scaled >= 0n && !trimmed.startsWith('-');
}

/**
 * Live normalisation of the manual driver bases: every job gets `base / total * 100` with 6 decimals, the rounding remainder goes to the largest
 * remainders (largest remainder method) so the percentages add up to exactly 100. All zero (or invalid) bases give zero weights and an invalid total.
 */
export function normaliseWeights(bases: readonly WeightBaseInput[]): JobCostWeightsResult {
  const scaled = bases.map((base) => {
    const value = isValidBase(base.raw_base_value)
      ? (parseScaled(base.raw_base_value.trim() === '' ? '0' : base.raw_base_value, WEIGHT_SCALE) ??
        0n)
      : 0n;
    return value < 0n ? 0n : value;
  });
  const total = scaled.reduce((sum, value) => sum + value, 0n);

  if (total === 0n) {
    return {
      weights: bases.map((base) => ({
        project_id: base.project_id,
        raw_base_value: base.raw_base_value,
        weight_percentage: formatScaled(0n, WEIGHT_SCALE),
      })),
      total_percentage: formatScaled(0n, WEIGHT_SCALE),
      is_normalised: false,
    };
  }

  const shares = scaled.map((value) => ({
    units: (value * HUNDRED_PERCENT) / total,
    remainder: (value * HUNDRED_PERCENT) % total,
  }));
  let leftover = HUNDRED_PERCENT - shares.reduce((sum, share) => sum + share.units, 0n);
  const order = shares
    .map((share, index) => ({ index, remainder: share.remainder }))
    .sort((a, b) =>
      a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
    );
  for (const entry of order) {
    if (leftover <= 0n) {
      break;
    }
    shares[entry.index].units += 1n;
    leftover -= 1n;
  }

  const totalUnits = shares.reduce((sum, share) => sum + share.units, 0n);
  return {
    weights: bases.map((base, index) => ({
      project_id: base.project_id,
      raw_base_value: base.raw_base_value,
      weight_percentage: formatScaled(shares[index].units, WEIGHT_SCALE),
    })),
    total_percentage: formatScaled(totalUnits, WEIGHT_SCALE),
    is_normalised: totalUnits === HUNDRED_PERCENT,
  };
}

/** Bases to send to the API: every job with a positive base (blank counts as zero and is omitted by the caller through `includeZero`). */
export function basesPayload(
  bases: readonly WeightBaseInput[],
  includeZero = true,
): JobCostDriverBasePayload[] {
  return bases
    .map((base) => ({
      project_id: base.project_id,
      raw_base_value:
        base.raw_base_value.trim() === '' ? '0' : base.raw_base_value.trim().replace(',', '.'),
    }))
    .filter((base) => includeZero || (parseScaled(base.raw_base_value, WEIGHT_SCALE) ?? 0n) > 0n);
}

/** Merges the jobs of the period with the saved bases: a job without a saved weight starts blank. */
export function weightInputsOf(
  jobIds: readonly string[],
  saved: readonly JobCostDriverWeight[],
): WeightBaseInput[] {
  const byProject = new Map(saved.map((weight) => [weight.project_id, weight.raw_base_value]));
  return jobIds.map((id) => ({ project_id: id, raw_base_value: byProject.get(id) ?? '' }));
}

// --- Pool form ---

export interface PoolFormValue {
  code: string;
  name: string;
  description: string;
  cost_tier: JobCostTier;
  driver_type: JobCostDriverType;
  fallback_driver_type: JobCostDriverType | null;
  /** One GL account code or prefix per line / comma, a trailing `*` matches every account that starts with the prefix. */
  account_codes: string;
  source_cost_center_ids: string[];
  project_types: string[];
  statuses: string[];
  excluded_project_ids: string[];
  is_active: boolean;
}

export const DEFAULT_POOL_FORM: PoolFormValue = {
  code: '',
  name: '',
  description: '',
  cost_tier: 'industrial_overhead',
  driver_type: 'direct_labor_hours',
  fallback_driver_type: null,
  account_codes: '',
  source_cost_center_ids: [],
  project_types: [],
  statuses: [],
  excluded_project_ids: [],
  is_active: true,
};

export const POOL_CODE_PATTERN = /^[A-Za-z0-9_.-]+$/;
const ACCOUNT_CODE_PATTERN = /^[A-Za-z0-9._-]+\*?$/;

/** Splits the typed GL account filters (lines, commas or semicolons) into trimmed unique codes. */
export function parseAccountCodes(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((code) => code.trim())
        .filter((code) => code !== ''),
    ),
  ];
}

export function accountCodesValid(codes: readonly string[]): boolean {
  return codes.every((code) => code.length <= 40 && ACCOUNT_CODE_PATTERN.test(code));
}

/** Whether an account code matches a filter: an exact code or a prefix ending with `*`. */
export function accountMatches(filter: string, account: string): boolean {
  return filter.endsWith('*') ? account.startsWith(filter.slice(0, -1)) : account === filter;
}

export function isPoolFormValid(form: PoolFormValue): boolean {
  return (
    form.code.length > 0 &&
    form.code.length <= 40 &&
    POOL_CODE_PATTERN.test(form.code) &&
    form.name.trim().length > 0 &&
    form.name.length <= 160 &&
    accountCodesValid(parseAccountCodes(form.account_codes)) &&
    (form.fallback_driver_type === null || form.fallback_driver_type !== form.driver_type)
  );
}

export function poolFormOf(pool: JobCostPool | null): PoolFormValue {
  if (pool === null) {
    return { ...DEFAULT_POOL_FORM };
  }
  return {
    code: pool.code,
    name: pool.name,
    description: pool.description ?? '',
    cost_tier: pool.cost_tier,
    driver_type: pool.driver_type,
    fallback_driver_type: pool.fallback_driver_type,
    account_codes: pool.source_account_codes.join('\n'),
    source_cost_center_ids: [...pool.source_cost_center_ids],
    project_types: [...(pool.eligibility_filters.project_types ?? [])],
    statuses: [...(pool.eligibility_filters.statuses ?? [])],
    excluded_project_ids: [...(pool.eligibility_filters.excluded_project_ids ?? [])],
    is_active: pool.is_active,
  };
}

export function poolPayloadOf(form: PoolFormValue): JobCostPoolPayload {
  const filters: JobCostEligibilityFilters = {
    project_types: form.project_types,
    statuses: form.statuses,
    excluded_project_ids: form.excluded_project_ids,
  };
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    description: form.description.trim() === '' ? null : form.description.trim(),
    cost_tier: form.cost_tier,
    driver_type: form.driver_type,
    fallback_driver_type: form.fallback_driver_type,
    source_account_codes: parseAccountCodes(form.account_codes),
    source_cost_center_ids: form.source_cost_center_ids,
    eligibility_filters: filters,
    is_active: form.is_active,
  };
}

// --- Periods ---

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM` of a date (local time). */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

/** `YYYY-MM` from year and month numbers. */
export function periodKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

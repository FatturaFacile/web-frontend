/** Decimal strings of the API (`"2.7500"`) as numbers; null for a missing or non numeric value. */
export function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function toNumberOr(value: string | number | null | undefined, fallback: number): number {
  return toNumber(value) ?? fallback;
}

/** A number as the string the API expects for a decimal (no exponent, no trailing zeros noise). */
export function decimalString(value: number): string {
  return String(Number(value.toFixed(4)));
}

/** Only values the API is allowed to answer are accepted: anything else becomes the fallback. */
export function oneOf<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function oneOfOrNull<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
): T | null {
  return allowed.includes(value as T) ? (value as T) : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  return value === undefined || value === null || value.trim() === '' ? null : value;
}

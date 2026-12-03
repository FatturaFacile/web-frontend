/**
 * Client-side tolerance evaluation of an inspected characteristic. It applies the same rule as the API (`ToleranceEvaluator`), so the operator
 * sees the verdict while typing; the API stays the authority and answers the stored outcome when the results are saved.
 *
 * - quantitative: fail outside [lsl, usl]; near limit when inside but closer than `warning_margin_pct` of the band width to a limit; pass otherwise.
 *   With a single limit the reference width is the distance between the nominal value and that limit (the absolute limit without nominal).
 * - qualitative: the verdict is taken as is.
 * - attribute: fail when the defect count is above the allowed maximum (no maximum means zero defects allowed).
 */

export type ToleranceVerdict = 'pass' | 'warning_near_limit' | 'fail';

export type ToleranceInspectionType = 'quantitative' | 'qualitative' | 'attribute';

export interface ToleranceSpec {
  nominal?: number | null;
  lsl?: number | null;
  usl?: number | null;
  warning_margin_pct?: number | null;
  max_defects?: number | null;
}

/** Default margin of the near-limit band, in percent of the band width. */
export const DEFAULT_WARNING_MARGIN_PCT = 10;

const EPSILON = 1e-9;

export function evaluateQuantitative(
  measured: number,
  lsl: number | null,
  usl: number | null,
  warningMarginPct: number = DEFAULT_WARNING_MARGIN_PCT,
  nominal: number | null = null,
): ToleranceVerdict {
  if (lsl === null && usl === null) {
    return 'pass';
  }
  if ((lsl !== null && measured < lsl - EPSILON) || (usl !== null && measured > usl + EPSILON)) {
    return 'fail';
  }

  const margin = Math.max(0, warningMarginPct) / 100;
  if (lsl !== null && usl !== null) {
    const buffer = (usl - lsl) * margin;
    return measured - lsl < buffer - EPSILON || usl - measured < buffer - EPSILON
      ? 'warning_near_limit'
      : 'pass';
  }

  const limit = (lsl ?? usl) as number;
  const reference = nominal !== null ? Math.abs(nominal - limit) : Math.abs(limit);
  const buffer = reference * margin;
  return Math.abs(measured - limit) < buffer - EPSILON ? 'warning_near_limit' : 'pass';
}

export function evaluateQualitative(verdict: 'pass' | 'fail'): ToleranceVerdict {
  return verdict === 'pass' ? 'pass' : 'fail';
}

export function evaluateAttribute(
  defectCount: number,
  maxDefects: number | null,
): ToleranceVerdict {
  return defectCount > (maxDefects ?? 0) ? 'fail' : 'pass';
}

/** The verdict of one characteristic; null while the value needed by its type is missing (not measured yet). */
export function evaluateCharacteristic(
  type: ToleranceInspectionType,
  spec: ToleranceSpec,
  measuredValue: number | null,
  defectCount: number | null,
  qualitativeResult: 'pass' | 'fail' | null,
): ToleranceVerdict | null {
  switch (type) {
    case 'quantitative':
      return measuredValue === null
        ? null
        : evaluateQuantitative(
            measuredValue,
            spec.lsl ?? null,
            spec.usl ?? null,
            spec.warning_margin_pct ?? DEFAULT_WARNING_MARGIN_PCT,
            spec.nominal ?? null,
          );
    case 'qualitative':
      return qualitativeResult === null ? null : evaluateQualitative(qualitativeResult);
    case 'attribute':
      return defectCount === null ? null : evaluateAttribute(defectCount, spec.max_defects ?? null);
  }
}

/** Geometry of the live tolerance bar, every position in percent of the bar width. */
export interface ToleranceBar {
  /** Start and end of the acceptance band [lsl, usl]. */
  bandStart: number;
  bandEnd: number;
  /** Start of the near-limit zone at the low side and end of the near-limit zone at the high side. */
  warnLowEnd: number;
  warnHighStart: number;
  /** Position of the measured value, null while it is not typed. */
  marker: number | null;
  /** Position of the nominal value, null when it is not set. */
  nominal: number | null;
}

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/**
 * The bar spans the acceptance band with a quarter of its width on each side, widened to show a measured value outside of it.
 * Null when the characteristic has no limit to draw.
 */
export function toleranceBar(spec: ToleranceSpec, measured: number | null): ToleranceBar | null {
  const lsl = spec.lsl ?? null;
  const usl = spec.usl ?? null;
  if (lsl === null && usl === null) {
    return null;
  }

  const nominal = spec.nominal ?? null;
  const low =
    lsl ??
    (nominal !== null
      ? Math.min(nominal, usl as number)
      : (usl as number) - Math.abs((usl as number) || 1));
  const high =
    usl ??
    (nominal !== null
      ? Math.max(nominal, lsl as number)
      : (lsl as number) + Math.abs((lsl as number) || 1));
  const width = Math.max(high - low, EPSILON);
  const margin = Math.max(0, spec.warning_margin_pct ?? DEFAULT_WARNING_MARGIN_PCT) / 100;

  let start = low - width * 0.25;
  let end = high + width * 0.25;
  if (measured !== null) {
    start = Math.min(start, measured - width * 0.05);
    end = Math.max(end, measured + width * 0.05);
  }

  const span = end - start;
  const at = (value: number): number => clampPct(((value - start) / span) * 100);
  const buffer = lsl !== null && usl !== null ? width * margin : Math.abs(low - high) * margin;

  return {
    bandStart: at(low),
    bandEnd: at(high),
    warnLowEnd: lsl !== null ? at(low + buffer) : at(low),
    warnHighStart: usl !== null ? at(high - buffer) : at(high),
    marker: measured === null ? null : at(measured),
    nominal: nominal === null ? null : at(nominal),
  };
}

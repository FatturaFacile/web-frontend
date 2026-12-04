import { BlockReason } from './qualification.model';

export type RatingTier = 'A' | 'B' | 'C' | 'BLOCKED';

export type RatingKpiKey = 'delivery' | 'quality' | 'price' | 'compliance';

export const RATING_KPI_KEYS: readonly RatingKpiKey[] = ['delivery', 'quality', 'price', 'compliance'];

export type HintSeverity = 'info' | 'medium' | 'high' | 'critical';

export interface RatingKpi {
  key: RatingKpiKey;
  /** 0-100; null when the KPI has no data and is left out of the score. */
  value: number | null;
  weight: number;
  effectiveWeight: number | null;
  dataAvailable: boolean;
  /** Counts behind the value (the API only shows the ones meant for the supplier). */
  sample: Record<string, number>;
}

export interface RatingHint {
  code: string;
  kpi: RatingKpiKey | null;
  severity: HintSeverity;
  params: Record<string, string | number>;
  /** Already translated by the server in the language of the request. */
  message: string;
}

export interface RatingBlockingReason {
  requirementId: string;
  code: string;
  reason: BlockReason;
}

/** The own rating of the supplier: tier, score, KPIs and what to improve. */
export interface VendorRating {
  rated: boolean;
  tier: RatingTier | null;
  totalScore: number | null;
  previousTier: RatingTier | null;
  scoreDelta: number | null;
  periodFrom: string | null;
  periodTo: string | null;
  computedAt: string | null;
  thresholds: { a: number; b: number; c: number } | null;
  kpis: RatingKpi[];
  blockingReasons: RatingBlockingReason[];
  hints: RatingHint[];
}

/** Share of the score a KPI has: `value x effective weight / 100`, for the contribution bars. */
export function kpiContribution(kpi: RatingKpi): number | null {
  if (!kpi.dataAvailable || kpi.value === null || kpi.effectiveWeight === null) {
    return null;
  }
  return Math.round(((kpi.value * kpi.effectiveWeight) / 100) * 100) / 100;
}

export function tierColor(tier: RatingTier | null): string {
  switch (tier) {
    case 'A':
      return 'green';
    case 'B':
      return 'blue';
    case 'C':
      return 'orange';
    case 'BLOCKED':
      return 'red';
    default:
      return 'default';
  }
}

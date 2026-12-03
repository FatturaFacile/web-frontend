/** Automated ISO 9001 vendor rating: tiers, KPI breakdown, snapshots and the tenant profile. */

export const RATING_TIERS = ['A', 'B', 'C', 'BLOCKED'] as const;
export type RatingTier = (typeof RATING_TIERS)[number];

/** Values of the tier filter of the dashboard: the tiers plus the suppliers never rated. */
export const RATING_TIER_FILTERS = ['A', 'B', 'C', 'BLOCKED', 'UNRATED'] as const;
export type RatingTierFilter = (typeof RATING_TIER_FILTERS)[number];

export const KPI_KEYS = ['delivery', 'quality', 'price', 'compliance'] as const;
export type KpiKey = (typeof KPI_KEYS)[number];

export const SNAPSHOT_TRIGGERS = ['EVENT', 'SCHEDULED', 'MANUAL'] as const;
export type SnapshotTrigger = (typeof SNAPSHOT_TRIGGERS)[number];

export const DASHBOARD_SORTS = ['score', 'name', 'tier', 'delta', 'computed_at'] as const;
export type DashboardSort = (typeof DASHBOARD_SORTS)[number];

export interface TierDistribution {
  A: number;
  B: number;
  C: number;
  BLOCKED: number;
  UNRATED: number;
  total: number;
}

export interface RatingDashboardRow {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  supplierStatus: string | null;
  qualificationStatus: string | null;
  rated: boolean;
  snapshotId: string | null;
  tier: RatingTier | null;
  totalScore: number | null;
  scoreDelta: number | null;
  previousTier: RatingTier | null;
  blockingIssues: number;
  computedAt: string | null;
}

export interface RatingDashboardQuery {
  search?: string;
  tier?: RatingTierFilter | null;
  minScore?: number | null;
  maxScore?: number | null;
  sort?: DashboardSort;
  direction?: 'asc' | 'desc';
  page?: number;
  perPage?: number;
}

export interface KpiResult {
  key: KpiKey;
  value: number | null;
  weight: number;
  effectiveWeight: number | null;
  dataAvailable: boolean;
  /** Counts behind the value, keyed by the sample name the API sends (`otif_lines`, `ncr_count`...). */
  sample: Record<string, number | null>;
}

export interface RatingThresholds {
  a: number;
  b: number;
  c: number;
}

/** Editable part of the profile: what the form sends and what a snapshot remembers. */
export interface RatingProfileValues {
  weights: Record<KpiKey, number>;
  thresholds: RatingThresholds;
  windowMonths: number;
}

export interface RatingProfile extends RatingProfileValues {
  id: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface BlockingReason {
  requirementId: string;
  code: string;
  reason: string;
}

export interface RatingSnapshot {
  id: string;
  supplierId: string;
  periodFrom: string | null;
  periodTo: string | null;
  trigger: SnapshotTrigger;
  totalScore: number | null;
  tier: RatingTier | null;
  previousScore: number | null;
  previousTier: RatingTier | null;
  scoreDelta: number | null;
  isLatest: boolean;
  kpis: KpiResult[];
  profile: RatingProfileValues | null;
  blockingReasons: BlockingReason[];
  computedAt: string | null;
}

export interface TrendPoint {
  snapshotId: string;
  periodTo: string | null;
  computedAt: string | null;
  trigger: SnapshotTrigger;
  totalScore: number | null;
  tier: RatingTier | null;
}

export interface Scorecard {
  supplier: { id: string; code: string; name: string; status: string | null; qualificationStatus: string | null };
  current: RatingSnapshot | null;
  trend: TrendPoint[];
  profile: RatingProfileValues | null;
}

export interface RatingHistoryQuery {
  trigger?: SnapshotTrigger | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  perPage?: number;
}

/** Translation keys of the client side checks of the profile form (`VENDOR_RATING.VALIDATION.*`). */
export type ProfileIssue = 'WEIGHTS_SUM' | 'WEIGHT_RANGE' | 'THRESHOLDS_ORDER' | 'WINDOW_RANGE';

/** Default profile of the company, the one the API creates on the first read. */
export const DEFAULT_RATING_PROFILE: RatingProfileValues = {
  weights: { delivery: 40, quality: 30, price: 15, compliance: 15 },
  thresholds: { a: 85, b: 70, c: 50 },
  windowMonths: 12,
};

/** Sum of the weights in hundredths, so 33.33 + 33.33 + 33.34 is exactly 100. */
export function weightTotal(weights: Record<KpiKey, number>): number {
  return KPI_KEYS.reduce((sum, key) => sum + Math.round((weights[key] ?? 0) * 100), 0) / 100;
}

/** The same rules the API applies (`weights_must_sum_to_100`, `weight_out_of_range`, `thresholds_must_descend`, `window_out_of_range`). */
export function profileIssues(values: RatingProfileValues): ProfileIssue[] {
  const issues: ProfileIssue[] = [];
  const weights = KPI_KEYS.map((key) => values.weights[key]);
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0 || weight > 100)) {
    issues.push('WEIGHT_RANGE');
  }
  if (weightTotal(values.weights) !== 100) {
    issues.push('WEIGHTS_SUM');
  }
  const { a, b, c } = values.thresholds;
  if (![a, b, c].every(Number.isFinite) || !(a > b && b > c && c > 0 && a <= 100)) {
    issues.push('THRESHOLDS_ORDER');
  }
  if (!Number.isInteger(values.windowMonths) || values.windowMonths < 1 || values.windowMonths > 60) {
    issues.push('WINDOW_RANGE');
  }
  return issues;
}

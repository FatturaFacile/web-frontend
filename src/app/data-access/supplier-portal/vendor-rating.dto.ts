/** Wire shapes of `/supplier-portal/vendor-rating`: decimals are strings with two decimals, dates `YYYY-MM-DD`. */

export interface RatingDashboardRowDto {
  supplier_id: string;
  supplier_code: string | null;
  supplier_name: string;
  supplier_status: string | null;
  qualification_status: string | null;
  rated: boolean;
  snapshot_id: string | null;
  tier: string | null;
  total_score: string | null;
  score_delta: string | null;
  previous_tier: string | null;
  blocking_issues: number | null;
  computed_at: string | null;
}

export interface TierDistributionDto {
  A?: number;
  B?: number;
  C?: number;
  BLOCKED?: number;
  UNRATED?: number;
  total?: number;
}

export interface KpiResultDto {
  key: string;
  value: string | null;
  weight: string;
  effective_weight: string | null;
  data_available: boolean;
  sample: Record<string, string | number | null> | null;
}

export interface RatingProfileValuesDto {
  weights: Record<string, string | number>;
  thresholds: Record<string, string | number>;
  window_months: number;
}

export interface RatingProfileDto extends RatingProfileValuesDto {
  id: string;
  updated_by: string | null;
  updated_at: string | null;
}

export interface BlockingReasonDto {
  requirement_id: string;
  code: string;
  reason: string;
}

export interface RatingSnapshotDto {
  id: string;
  supplier_id: string;
  period_from: string | null;
  period_to: string | null;
  trigger: string;
  total_score: string | null;
  tier: string | null;
  previous_score: string | null;
  previous_tier: string | null;
  score_delta: string | null;
  is_latest: boolean;
  kpis: KpiResultDto[];
  profile: RatingProfileValuesDto | null;
  blocking_reasons: BlockingReasonDto[] | null;
  computed_at: string | null;
}

export interface TrendPointDto {
  snapshot_id: string;
  period_to: string | null;
  computed_at: string | null;
  trigger: string;
  total_score: string | null;
  tier: string | null;
}

export interface ScorecardDto {
  supplier: { id: string; code: string | null; name: string; status: string | null; qualification_status: string | null };
  current: RatingSnapshotDto | null;
  trend: TrendPointDto[] | null;
  profile: RatingProfileValuesDto | null;
}

export interface RatingProfileBody {
  weights: Record<string, number>;
  thresholds: Record<string, number>;
  window_months: number;
}

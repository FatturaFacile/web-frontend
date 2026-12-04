import {
  BlockingReason,
  KPI_KEYS,
  KpiKey,
  KpiResult,
  RATING_TIERS,
  RatingDashboardRow,
  RatingProfile,
  RatingProfileValues,
  RatingSnapshot,
  RatingTier,
  Scorecard,
  SNAPSHOT_TRIGGERS,
  TierDistribution,
  TrendPoint,
} from '@domain/supplier-portal/vendor-rating.models';
import { oneOf } from './qualification.mapper';
import {
  BlockingReasonDto,
  KpiResultDto,
  RatingDashboardRowDto,
  RatingProfileBody,
  RatingProfileDto,
  RatingProfileValuesDto,
  RatingSnapshotDto,
  ScorecardDto,
  TierDistributionDto,
  TrendPointDto,
} from './vendor-rating.dto';
import { num, numOrNull } from './wire.utils';

function tierOf(value: string | null | undefined): RatingTier | null {
  return RATING_TIERS.find((tier) => tier === value) ?? null;
}

export function mapDashboardRow(dto: RatingDashboardRowDto): RatingDashboardRow {
  return {
    supplierId: dto.supplier_id,
    supplierCode: dto.supplier_code ?? '',
    supplierName: dto.supplier_name,
    supplierStatus: dto.supplier_status ?? null,
    qualificationStatus: dto.qualification_status ?? null,
    rated: dto.rated ?? false,
    snapshotId: dto.snapshot_id ?? null,
    tier: tierOf(dto.tier),
    totalScore: numOrNull(dto.total_score),
    scoreDelta: numOrNull(dto.score_delta),
    previousTier: tierOf(dto.previous_tier),
    blockingIssues: dto.blocking_issues ?? 0,
    computedAt: dto.computed_at ?? null,
  };
}

export function mapDistribution(dto: TierDistributionDto | undefined): TierDistribution {
  return {
    A: dto?.A ?? 0,
    B: dto?.B ?? 0,
    C: dto?.C ?? 0,
    BLOCKED: dto?.BLOCKED ?? 0,
    UNRATED: dto?.UNRATED ?? 0,
    total: dto?.total ?? 0,
  };
}

export function mapKpi(dto: KpiResultDto): KpiResult | null {
  const key = KPI_KEYS.find((candidate) => candidate === dto.key);
  if (!key) {
    return null;
  }
  const sample: Record<string, number | null> = {};
  for (const [name, value] of Object.entries(dto.sample ?? {})) {
    sample[name] = numOrNull(value);
  }
  return {
    key,
    value: numOrNull(dto.value),
    weight: num(dto.weight),
    effectiveWeight: numOrNull(dto.effective_weight),
    dataAvailable: dto.data_available ?? false,
    sample,
  };
}

export function mapProfileValues(dto: RatingProfileValuesDto): RatingProfileValues {
  const weight = (key: KpiKey): number => num(dto.weights?.[key]);
  return {
    weights: { delivery: weight('delivery'), quality: weight('quality'), price: weight('price'), compliance: weight('compliance') },
    thresholds: { a: num(dto.thresholds?.['a']), b: num(dto.thresholds?.['b']), c: num(dto.thresholds?.['c']) },
    windowMonths: dto.window_months ?? 12,
  };
}

export function mapProfile(dto: RatingProfileDto): RatingProfile {
  return { ...mapProfileValues(dto), id: dto.id, updatedBy: dto.updated_by ?? null, updatedAt: dto.updated_at ?? null };
}

function mapBlockingReason(dto: BlockingReasonDto): BlockingReason {
  return { requirementId: dto.requirement_id, code: dto.code, reason: dto.reason };
}

export function mapSnapshot(dto: RatingSnapshotDto): RatingSnapshot {
  return {
    id: dto.id,
    supplierId: dto.supplier_id,
    periodFrom: dto.period_from ?? null,
    periodTo: dto.period_to ?? null,
    trigger: oneOf(SNAPSHOT_TRIGGERS, dto.trigger, 'MANUAL'),
    totalScore: numOrNull(dto.total_score),
    tier: tierOf(dto.tier),
    previousScore: numOrNull(dto.previous_score),
    previousTier: tierOf(dto.previous_tier),
    scoreDelta: numOrNull(dto.score_delta),
    isLatest: dto.is_latest ?? false,
    kpis: (dto.kpis ?? []).map(mapKpi).filter((kpi): kpi is KpiResult => kpi !== null),
    profile: dto.profile ? mapProfileValues(dto.profile) : null,
    blockingReasons: (dto.blocking_reasons ?? []).map(mapBlockingReason),
    computedAt: dto.computed_at ?? null,
  };
}

export function mapTrendPoint(dto: TrendPointDto): TrendPoint {
  return {
    snapshotId: dto.snapshot_id,
    periodTo: dto.period_to ?? null,
    computedAt: dto.computed_at ?? null,
    trigger: oneOf(SNAPSHOT_TRIGGERS, dto.trigger, 'MANUAL'),
    totalScore: numOrNull(dto.total_score),
    tier: tierOf(dto.tier),
  };
}

export function mapScorecard(dto: ScorecardDto): Scorecard {
  return {
    supplier: {
      id: dto.supplier.id,
      code: dto.supplier.code ?? '',
      name: dto.supplier.name,
      status: dto.supplier.status ?? null,
      qualificationStatus: dto.supplier.qualification_status ?? null,
    },
    current: dto.current ? mapSnapshot(dto.current) : null,
    trend: (dto.trend ?? []).map(mapTrendPoint),
    profile: dto.profile ? mapProfileValues(dto.profile) : null,
  };
}

export function toProfileBody(values: RatingProfileValues): RatingProfileBody {
  return {
    weights: { ...values.weights },
    thresholds: { a: values.thresholds.a, b: values.thresholds.b, c: values.thresholds.c },
    window_months: values.windowMonths,
  };
}

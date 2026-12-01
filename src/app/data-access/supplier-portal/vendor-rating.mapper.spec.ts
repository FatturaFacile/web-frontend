import { describe, expect, it } from 'vitest';
import { RatingSnapshotDto } from './vendor-rating.dto';
import { mapDashboardRow, mapDistribution, mapKpi, mapProfile, mapScorecard, mapSnapshot, toProfileBody } from './vendor-rating.mapper';

const snapshotDto: RatingSnapshotDto = {
  id: 'snap-1',
  supplier_id: 's-1',
  period_from: '2027-06-16',
  period_to: '2028-06-15',
  trigger: 'SCHEDULED',
  total_score: '97.50',
  tier: 'A',
  previous_score: '94.40',
  previous_tier: 'B',
  score_delta: '3.10',
  is_latest: true,
  kpis: [
    { key: 'delivery', value: '100.00', weight: '40.00', effective_weight: '47.06', data_available: true, sample: { lines: 4, otif_lines: 4, rejected_lines_percent: '2.50' } },
    { key: 'price', value: null, weight: '15.00', effective_weight: null, data_available: false, sample: { invoice_lines: 0, quoted_price_score: null } },
    { key: 'unknown', value: '1.00', weight: '1.00', effective_weight: '1.00', data_available: true, sample: null },
  ],
  profile: { weights: { delivery: '40.00', quality: '30.00', price: '15.00', compliance: '15.00' }, thresholds: { a: '85.00', b: '70.00', c: '50.00' }, window_months: 12 },
  blocking_reasons: [{ requirement_id: 'r-1', code: 'DURC', reason: 'expired' }],
  computed_at: '2028-06-15T10:00:00+00:00',
};

describe('vendor rating mapper', () => {
  it('turns the decimal strings of a snapshot into numbers and keeps the KPI order', () => {
    const snapshot = mapSnapshot(snapshotDto);

    expect(snapshot).toMatchObject({ totalScore: 97.5, tier: 'A', previousTier: 'B', scoreDelta: 3.1, isLatest: true, trigger: 'SCHEDULED' });
    expect(snapshot.kpis.map((kpi) => kpi.key)).toEqual(['delivery', 'price']);
    expect(snapshot.profile).toEqual({
      weights: { delivery: 40, quality: 30, price: 15, compliance: 15 },
      thresholds: { a: 85, b: 70, c: 50 },
      windowMonths: 12,
    });
    expect(snapshot.blockingReasons).toEqual([{ requirementId: 'r-1', code: 'DURC', reason: 'expired' }]);
  });

  it('keeps a KPI without data out of the weights: no value, no effective weight', () => {
    const kpi = mapKpi(snapshotDto.kpis[1]);

    expect(kpi).toMatchObject({ key: 'price', value: null, weight: 15, effectiveWeight: null, dataAvailable: false });
    expect(kpi?.sample).toEqual({ invoice_lines: 0, quoted_price_score: null });
  });

  it('ignores a KPI this version does not know', () => {
    expect(mapKpi(snapshotDto.kpis[2])).toBeNull();
  });

  it('maps the sample counts, decimals included', () => {
    expect(mapKpi(snapshotDto.kpis[0])?.sample).toEqual({ lines: 4, otif_lines: 4, rejected_lines_percent: 2.5 });
  });

  it('maps an unrated dashboard row and a rated one', () => {
    const unrated = mapDashboardRow({
      supplier_id: 's-2',
      supplier_code: null,
      supplier_name: 'Beta',
      supplier_status: 'active',
      qualification_status: null,
      rated: false,
      snapshot_id: null,
      tier: null,
      total_score: null,
      score_delta: null,
      previous_tier: null,
      blocking_issues: null,
      computed_at: null,
    });
    expect(unrated).toMatchObject({ rated: false, tier: null, totalScore: null, supplierCode: '', blockingIssues: 0 });

    const rated = mapDashboardRow({ ...snapshotDtoRow(), tier: 'BLOCKED', total_score: '41.00' });
    expect(rated).toMatchObject({ tier: 'BLOCKED', totalScore: 41 });
  });

  it('maps the distribution with zeros for the missing tiers', () => {
    expect(mapDistribution({ A: 1, BLOCKED: 2, total: 3 })).toEqual({ A: 1, B: 0, C: 0, BLOCKED: 2, UNRATED: 0, total: 3 });
    expect(mapDistribution(undefined).total).toBe(0);
  });

  it('maps the scorecard with its trend and a null current snapshot', () => {
    const card = mapScorecard({
      supplier: { id: 's-1', code: 'F0001', name: 'Alfa', status: 'active', qualification_status: 'qualified' },
      current: null,
      trend: [{ snapshot_id: 'snap-1', period_to: '2028-06-15', computed_at: null, trigger: 'EVENT', total_score: '80.00', tier: 'B' }],
      profile: null,
    });

    expect(card.current).toBeNull();
    expect(card.trend).toEqual([{ snapshotId: 'snap-1', periodTo: '2028-06-15', computedAt: null, trigger: 'EVENT', totalScore: 80, tier: 'B' }]);
  });

  it('maps the profile and builds the body of its update with numbers', () => {
    const profile = mapProfile({ id: 'p-1', weights: { delivery: '40.00', quality: '30.00', price: '15.00', compliance: '15.00' }, thresholds: { a: '85.00', b: '70.00', c: '50.00' }, window_months: 24, updated_by: null, updated_at: null });
    expect(profile.windowMonths).toBe(24);

    expect(toProfileBody(profile)).toEqual({
      weights: { delivery: 40, quality: 30, price: 15, compliance: 15 },
      thresholds: { a: 85, b: 70, c: 50 },
      window_months: 24,
    });
  });
});

function snapshotDtoRow() {
  return {
    supplier_id: 's-1',
    supplier_code: 'F0001',
    supplier_name: 'Alfa',
    supplier_status: 'active',
    qualification_status: 'qualified',
    rated: true,
    snapshot_id: 'snap-1',
    tier: 'A',
    total_score: '97.50',
    score_delta: '-1.20',
    previous_tier: 'A',
    blocking_issues: 0,
    computed_at: '2028-06-15T10:00:00+00:00',
  };
}

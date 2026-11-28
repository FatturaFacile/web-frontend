import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  ageBand,
  cellColor,
  countByType,
  curveLossAt,
  emptyIntakeRow,
  enumKey,
  errorKey,
  failureOf,
  flagKey,
  flattenTrace,
  intakePayloads,
  isBatchCare,
  isPeriod,
  litersToKg,
  localQualityFlags,
  periodRange,
  plaqueCount,
  plaqueSerial,
  previousPeriod,
  saleVariance,
  sharePct,
  statusColor,
  tiersOverlap,
  validDraws,
  weightLossPct,
  yieldPct,
} from './dairy-cheese.util';
import { traceNode } from './dairy-cheese.testing';

describe('keys', () => {
  it('builds the enum, flag and error keys in upper case', () => {
    expect(enumKey('care_type', 'rind_washing')).toBe('DAIRY.ENUM.CARE_TYPE.RIND_WASHING');
    expect(flagKey('scc_high')).toBe('DAIRY.FLAG.SCC_HIGH');
    expect(errorKey('tank_insufficient_volume')).toBe('DAIRY.ERROR.TANK_INSUFFICIENT_VOLUME');
    expect(errorKey(undefined)).toBe('DAIRY.ERROR.GENERIC');
  });
});

describe('failureOf', () => {
  it('reads the code and the first field error of a problem', async () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'period_invalid', errors: { period: ['The period is not valid.'] } },
    });
    const outcome = await failureOf(error);

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('DAIRY.ERROR.PERIOD_INVALID');
    expect(outcome.detail).toBe('The period is not valid.');
    expect(outcome.errors['period']).toHaveLength(1);
  });

  it('reads the problem of a failed download from its blob', async () => {
    const error = new HttpErrorResponse({
      status: 404,
      error: new Blob([JSON.stringify({ code: 'not_found', detail: 'Missing file' })]),
    });
    const outcome = await failureOf(error);

    expect(outcome.errorKey).toBe('DAIRY.ERROR.NOT_FOUND');
    expect(outcome.detail).toBe('Missing file');
  });

  it('falls back to the generic error for anything else', async () => {
    expect((await failureOf(new Error('boom'))).errorKey).toBe('DAIRY.ERROR.GENERIC');
  });
});

describe('weights and yields', () => {
  it('turns liters into kilos with the default or a given density', () => {
    expect(litersToKg(1000, null)).toBe(1032);
    expect(litersToKg(1000, 1.03)).toBe(1030);
    expect(litersToKg(null, 1.03)).toBe(0);
    expect(litersToKg(-5, null)).toBe(0);
  });

  it('computes the weight loss, the share and the yield in percent', () => {
    expect(weightLossPct(35, 33.6)).toBe(4);
    expect(weightLossPct(0, 10)).toBe(0);
    expect(sharePct(25, 100)).toBe(25);
    expect(sharePct(1, 0)).toBe(0);
    expect(yieldPct(103.2, 1032)).toBe(10);
    expect(yieldPct(null, 1032)).toBe(0);
  });

  it('computes the variance of a sale against the book weight', () => {
    expect(saleVariance(33.4, '33.600')).toBe(-0.2);
    expect(saleVariance(null, '33.600')).toBe(0);
  });
});

describe('periods', () => {
  it('validates and walks periods', () => {
    expect(isPeriod('2026-11')).toBe(true);
    expect(isPeriod('2026-13')).toBe(false);
    expect(isPeriod('')).toBe(false);
    expect(previousPeriod('2026-01')).toBe('2025-12');
    expect(previousPeriod('2026-11')).toBe('2026-10');
    expect(periodRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});

describe('plaques and vat draws', () => {
  it('counts the wheels of a plaque range and builds their serials', () => {
    expect(plaqueCount(100, 109)).toBe(10);
    expect(plaqueCount(5, 5)).toBe(1);
    expect(plaqueCount(10, 9)).toBe(0);
    expect(plaqueCount(null, 9)).toBe(0);
    expect(plaqueSerial('GR', 42)).toBe('GR000042');
  });

  it('keeps the draws that carry milk and fit their tank', () => {
    const rows = [
      { tankId: 't-1', liters: 500 },
      { tankId: 't-2', liters: 9000 },
      { tankId: '', liters: 100 },
      { tankId: 't-1', liters: null },
      { tankId: 't-3', liters: 100 },
    ];

    expect(validDraws(rows, { 't-1': 600, 't-2': 1000 })).toEqual([
      { tank_id: 't-1', liters: 500 },
      { tank_id: 't-3', liters: 100 },
    ]);
  });
});

describe('quick-entry grid', () => {
  it('turns the complete rows into payloads with the shared context', () => {
    const complete = { ...emptyIntakeRow('evening', 't-1'), breederId: 'b-1', liters: 800 };
    const incomplete = { ...emptyIntakeRow(), breederId: 'b-2' };

    const payloads = intakePayloads([complete, incomplete], {
      date: '2026-11-20',
      routeCode: ' R1 ',
      tankerPlate: '',
    });

    expect(payloads).toHaveLength(1);
    expect(payloads[0]).toMatchObject({
      breeder_id: 'b-1',
      tank_id: 't-1',
      session: 'evening',
      liters: 800,
      collection_date: '2026-11-20',
      route_code: 'R1',
      tanker_plate: null,
    });
  });
});

describe('pricing tiers', () => {
  it('detects overlapping tiers of the same component only', () => {
    const tier = (component: 'fat' | 'protein', from: number, to: number | null) => ({
      component,
      from_value: from,
      to_value: to,
      adjustment_per_kg: 0.01,
    });

    expect(tiersOverlap([tier('fat', 0, 3.5), tier('fat', 3.5, null)])).toBe(false);
    expect(tiersOverlap([tier('fat', 0, 4), tier('fat', 3.5, null)])).toBe(true);
    expect(tiersOverlap([tier('fat', 0, 4), tier('protein', 0, 4)])).toBe(false);
  });
});

describe('weight loss curves', () => {
  const points = [
    { age_months: 0, loss_pct: '0' },
    { age_months: 12, loss_pct: '6' },
    { age_months: 24, loss_pct: '9' },
  ];

  it('interpolates between the points and clamps at the ends', () => {
    expect(curveLossAt(points, 6)).toBe(3);
    expect(curveLossAt(points, 18)).toBe(7.5);
    expect(curveLossAt(points, 36)).toBe(9);
    expect(curveLossAt(points, -1)).toBe(0);
    expect(curveLossAt([], 10)).toBe(0);
  });
});

describe('cellar display', () => {
  it('bands the age and picks the colour of a slot', () => {
    expect(ageBand(3)).toBe('young');
    expect(ageBand(6)).toBe('mid');
    expect(ageBand(12)).toBe('mature');
    expect(ageBand(30)).toBe('old');
    expect(ageBand(40)).toBe('extra');
    expect(cellColor(null)).toBe('#f0f0f0');
    expect(cellColor({ age_months: 8, status: 'recalled', overdue: false })).toBe('#ff4d4f');
    expect(cellColor({ age_months: 8, status: 'aging', overdue: false })).toBe('#ffd666');
  });

  it('colours statuses and limits the batch care to the care that applies to many wheels', () => {
    expect(statusColor('positive')).toBe('red');
    expect(statusColor('approved')).toBe('green');
    expect(statusColor('whatever')).toBe('default');
    expect(isBatchCare('turning')).toBe(true);
    expect(isBatchCare('expert_grading')).toBe(false);
  });
});

describe('lineage trees', () => {
  const tree = traceNode('wheel', 'w1', [
    traceNode('batch', 'b1', [traceNode('tank', 't1', [traceNode('farmer', 'f1')])]),
  ]);

  it('flattens a tree with the depth of every node', () => {
    expect(flattenTrace(tree).map((entry) => [entry.node.id, entry.depth])).toEqual([
      ['w1', 0],
      ['b1', 1],
      ['t1', 2],
      ['f1', 3],
    ]);
  });

  it('counts the nodes by type', () => {
    expect(countByType(tree)).toEqual({ wheel: 1, batch: 1, tank: 1, farmer: 1 });
  });
});

describe('quality flags', () => {
  it('raises the flags of the entered values', () => {
    expect(localQualityFlags({ inhibitors: 'negative', scc_cells_ml: 100000 })).toEqual([]);
    expect(
      localQualityFlags({
        inhibitors: 'positive',
        scc_cells_ml: 500000,
        tbc_cfu_ml: 200000,
        freezing_point_c: -0.4,
      }),
    ).toEqual(['inhibitor_positive', 'scc_high', 'tbc_high', 'freezing_point_anomaly']);
  });
});

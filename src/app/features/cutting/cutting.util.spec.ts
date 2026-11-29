import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  allocatedPieces,
  attempt,
  blankDemand,
  blankJob,
  canExecute,
  centroid,
  confirmedPieces,
  contourFromDxf,
  CUT_OK,
  cutsUpTo,
  demandPayload,
  executionColor,
  failureOf,
  feedbackOf,
  fitViewBox,
  formatMm,
  groupByLocation,
  groupColor,
  groupKeyOf,
  isDemandValid,
  isJobEditable,
  isJobValid,
  isLinear,
  jobPayload,
  jobStatusColor,
  kpisOf,
  leftoverRect,
  nextPendingStep,
  panViewBox,
  parseContour,
  patternHeight,
  percent,
  placementOutline,
  pointsAttr,
  rectFromCorners,
  releasedUpTo,
  remnantMeasure,
  remnantStatusColor,
  stepsOf,
  toNumber,
  totalPieces,
  viewBoxAttr,
  zoomLevel,
  zoomViewBox,
} from './cutting.util';
import { barPattern, job, placement, remnantLot, sheetPattern } from './cutting.testing';

describe('cutting values', () => {
  it('formats millimetres and percentages', () => {
    expect(formatMm(1000)).toBe('1000');
    expect(formatMm(1000.5)).toBe('1000.5');
    expect(formatMm(12.34)).toBe('12.3');
    expect(percent(71.44)).toBe('71.4%');
    expect(percent(0)).toBe('0.0%');
  });

  it('reads numbers leniently', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
  });

  it('maps statuses to tag colours', () => {
    expect(jobStatusColor('Solved')).toBe('blue');
    expect(jobStatusColor('Executed')).toBe('green');
    expect(jobStatusColor('PartiallyExecuted')).toBe('orange');
    expect(remnantStatusColor('Available')).toBe('green');
    expect(remnantStatusColor('Scrapped')).toBe('red');
    expect(executionColor('InProgress')).toBe('processing');
    expect(executionColor('Pending')).toBe('default');
  });
});

describe('cutting outcomes', () => {
  it('reads the code and the localised message of a refusal', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: { code: 'job_not_open', detail: 'The job is Executed.', message: 'ignored' },
    });

    expect(failureOf(error)).toEqual({
      ok: false,
      code: 'job_not_open',
      message: 'The job is Executed.',
    });
  });

  it('falls back to the message and then to the first field error', () => {
    expect(
      failureOf(new HttpErrorResponse({ status: 422, error: { message: 'No' } })).message,
    ).toBe('No');
    expect(
      failureOf(
        new HttpErrorResponse({ status: 422, error: { errors: { length_mm: ['Too short'] } } }),
      ).message,
    ).toBe('Too short');
    expect(failureOf(new Error('boom'))).toEqual({ ok: false, code: null, message: null });
  });

  it('turns a throwing write into an outcome', async () => {
    expect(await attempt(() => Promise.resolve())).toEqual(CUT_OK);
    expect(
      (
        await attempt(() =>
          Promise.reject(new HttpErrorResponse({ status: 404, error: { code: 'job_not_found' } })),
        )
      ).code,
    ).toBe('job_not_found');
    expect(feedbackOf(CUT_OK, 'OK.KEY')).toEqual({ type: 'success', key: 'OK.KEY', text: null });
    expect(feedbackOf({ ok: false, code: 'x', message: 'Bad' }, 'OK.KEY')).toMatchObject({
      type: 'error',
      text: 'Bad',
    });
  });
});

describe('cutting job rules', () => {
  it('knows which jobs can be changed and executed', () => {
    expect(isJobEditable({ status: 'Draft' })).toBe(true);
    expect(isJobEditable({ status: 'Solved' })).toBe(true);
    expect(isJobEditable({ status: 'Executed' })).toBe(false);
    expect(canExecute({ status: 'Solved', simulation: false })).toBe(true);
    expect(canExecute({ status: 'PartiallyExecuted', simulation: false })).toBe(true);
    expect(canExecute({ status: 'Solved', simulation: true })).toBe(false);
    expect(canExecute({ status: 'Draft', simulation: false })).toBe(false);
    expect(isLinear('1D_Linear')).toBe(true);
    expect(isLinear('2D_Guillotine')).toBe(false);
  });

  it('adds the pieces of the demand', () => {
    const items = job().demand_items ?? [];

    expect(totalPieces(items)).toBe(4);
    expect(allocatedPieces(items)).toBe(4);
  });

  it('derives the KPIs with the saving against the unoptimized cost', () => {
    const kpis = kpisOf(job());

    expect(kpis.virginUsed).toBe(1);
    expect(kpis.remnantsReused).toBe(1);
    expect(kpis.saving).toBeCloseTo(181.8, 5);
    expect(kpis.savingPercent).toBeCloseTo(75.75, 2);
    expect(kpisOf({ metrics: { ...job().metrics, baseline_material_cost: 0 } }).savingPercent).toBe(
      0,
    );
  });

  it('validates and builds a job payload', () => {
    const draft = { ...blankJob(), name: ' Frames ', material: 'Aluminium', alloy: ' ' };

    expect(isJobValid(blankJob())).toBe(false);
    expect(isJobValid(draft)).toBe(true);
    expect(jobPayload(draft)).toMatchObject({
      name: 'Frames',
      material: 'Aluminium',
      alloy: null,
      optimization_type: '1D_Linear',
    });
  });
});

describe('cutting demand drafts', () => {
  it('needs a quantity and a length or a contour', () => {
    expect(isDemandValid(blankDemand())).toBe(false);
    expect(isDemandValid({ ...blankDemand(), length_mm: 1000 })).toBe(true);
    expect(isDemandValid({ ...blankDemand(), contour_text: '0,0; 10,0; 10,5' })).toBe(true);
    expect(isDemandValid({ ...blankDemand(), length_mm: 1000, left_angle_deg: 5 })).toBe(false);
  });

  it('builds the payload with nulls for blanks and the parsed contour', () => {
    const payload = demandPayload({
      ...blankDemand(),
      label: ' Rail ',
      quantity: 3.4,
      length_mm: 1000,
      contour_text: '[[0,0],[10,0],[10,5]]',
    });

    expect(payload).toMatchObject({
      label: 'Rail',
      quantity: 3,
      length_mm: 1000,
      assembly_position: null,
      width_mm: null,
    });
    expect(payload.contour_json).toEqual([
      [0, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(
      demandPayload({ ...blankDemand(), length_mm: 10, contour_text: '1,1' }).contour_json,
    ).toBeNull();
  });

  it('parses a contour as JSON, as pairs or as a DXF polyline', () => {
    expect(parseContour('')).toEqual([]);
    expect(parseContour('[[0,0],[1,0],[1,1]]')).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    expect(parseContour('[oops')).toEqual([]);
    expect(parseContour('0,0; 100,0\n100 50')).toEqual([
      [0, 0],
      [100, 0],
      [100, 50],
    ]);

    const dxf = [
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LWPOLYLINE',
      '8',
      'PARTS',
      '90',
      '3',
      '70',
      '1',
      '10',
      '0',
      '20',
      '0',
      '10',
      '100',
      '20',
      '0',
      '10',
      '100',
      '20',
      '50',
      '0',
      'ENDSEC',
    ].join('\n');
    expect(contourFromDxf(dxf)).toEqual([
      [0, 0],
      [100, 0],
      [100, 50],
    ]);
    expect(parseContour(dxf)).toEqual([
      [0, 0],
      [100, 0],
      [100, 50],
    ]);
    expect(contourFromDxf('0\nSECTION')).toEqual([]);
  });
});

describe('cutting pattern geometry', () => {
  it('fits a bar with a margin and keeps it at least 40 mm high', () => {
    const box = fitViewBox(barPattern());

    expect(box).toEqual({ x: -60, y: -60, w: 6120, h: 160 });
    expect(patternHeight(barPattern())).toBe(40);
    expect(patternHeight(sheetPattern())).toBe(2070);
    expect(viewBoxAttr(box)).toBe('-60 -60 6120 160');
  });

  it('zooms around a point and limits the zoom level', () => {
    const base = fitViewBox(barPattern());
    const zoomed = zoomViewBox(base, base, 2, 3000, 20);

    expect(zoomed.w).toBe(base.w / 2);
    expect(zoomLevel(zoomed, base)).toBe(2);
    // The point under the pointer stays where it was.
    expect((3000 - zoomed.x) / zoomed.w).toBeCloseTo((3000 - base.x) / base.w, 8);
    expect(zoomLevel(zoomViewBox(base, base, 1000, 0, 0), base)).toBe(40);
    expect(zoomLevel(zoomViewBox(base, base, 0.0001, 0, 0), base)).toBe(0.5);
    expect(panViewBox(base, 10, -5)).toMatchObject({ x: -50, y: -65, w: base.w });
  });

  it('draws a placement as its outline or as its rectangle', () => {
    expect(
      placementOutline(placement('a', { x_mm: 5, y_mm: 0, width_mm: 10, height_mm: 4 })),
    ).toEqual([
      [5, 0],
      [15, 0],
      [15, 4],
      [5, 4],
    ]);
    expect(
      placementOutline(
        placement('b', {
          outline: [
            [0, 0],
            [4, 0],
            [0, 4],
          ],
        }),
      ),
    ).toEqual([
      [0, 0],
      [4, 0],
      [0, 4],
    ]);
    expect(
      pointsAttr([
        [0, 0],
        [1.234, 5],
      ]),
    ).toBe('0,0 1.23,5');
    expect(
      centroid([
        [0, 0],
        [10, 0],
        [10, 4],
        [0, 4],
      ]),
    ).toEqual([5, 2]);
  });

  it('sizes a leftover and falls back to the bar height', () => {
    expect(leftoverRect({ x: 1, y: 2, length: 30, width: 0 }, 40)).toEqual({
      x: 1,
      y: 2,
      w: 30,
      h: 40,
    });
    expect(leftoverRect({ x: 1, y: 2, length: 30, width: 10 }, 40)).toEqual({
      x: 1,
      y: 2,
      w: 30,
      h: 10,
    });
  });

  it('gives a group the same colour every time', () => {
    expect(groupColor('PO-1')).toBe(groupColor('PO-1'));
    expect(groupColor('PO-1')).not.toBe(groupColor('PO-2'));
    expect(groupColor(null)).toMatch(/^hsl\(/);
    expect(groupKeyOf(placement('a', { source_reference: 'PO-1' }))).toBe('PO-1');
    expect(
      groupKeyOf(placement('a', { source_reference: null, customer_reference: null, label: 'L' })),
    ).toBe('L');
  });
});

describe('cutting playback and execution', () => {
  it('lists the steps and the cuts and pieces up to a step', () => {
    const pattern = sheetPattern();

    expect(stepsOf(pattern)).toEqual([1, 2, 3]);
    expect(cutsUpTo(pattern, 2).map((cut) => cut.sequence)).toEqual([1, 2]);
    expect(releasedUpTo(pattern.placements ?? [], 2)).toHaveLength(1);
    expect(releasedUpTo(pattern.placements ?? [], 3)).toHaveLength(2);
  });

  it('finds the next step the operator has not confirmed', () => {
    const pattern = barPattern();
    expect(nextPendingStep(pattern)).toBe(1);

    const first = barPattern('p', {
      placements: [
        placement('a', { step_sequence: 1, cut_confirmed: true }),
        placement('b', { step_sequence: 2 }),
      ],
    });
    expect(nextPendingStep(first)).toBe(2);
    expect(confirmedPieces(first)).toBe(1);

    const done = barPattern('p', { placements: [placement('a', { cut_confirmed: true })] });
    expect(nextPendingStep(done)).toBeNull();
  });
});

describe('cutting defect zones and rack', () => {
  it('clamps a dragged rectangle to the slab and drops the tiny ones', () => {
    const bounds = { length: 2000, width: 1000 };

    expect(rectFromCorners([300, 200], [100, 50], bounds)).toEqual({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    });
    expect(rectFromCorners([1900, 900], [2500, 1500], bounds)).toEqual({
      x: 1900,
      y: 900,
      width: 100,
      height: 100,
    });
    expect(rectFromCorners([-50, -50], [20, 20], bounds)).toEqual({
      x: 0,
      y: 0,
      width: 20,
      height: 20,
    });
    expect(rectFromCorners([10, 10], [12, 12], bounds)).toBeNull();
  });

  it('groups the remnants by location and measures them', () => {
    const groups = groupByLocation([
      remnantLot('a', { location: 'RACK-B2' }),
      remnantLot('b', { location: 'RACK-A1' }),
      remnantLot('c', { location: null }),
      remnantLot('d', { location: 'RACK-A1' }),
    ]);

    expect([...groups.keys()]).toEqual(['', 'RACK-A1', 'RACK-B2']);
    expect(groups.get('RACK-A1')).toHaveLength(2);
    expect(remnantMeasure(remnantLot('a'))).toBe('2500 × 3');
    expect(
      remnantMeasure(remnantLot('a', { kind: 'SHEET', width_mm: 1000, thickness_mm: 0 })),
    ).toBe('2500 × 1000');
  });
});

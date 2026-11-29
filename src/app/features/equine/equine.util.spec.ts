import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  attempt,
  blankToNull,
  boxesOfZone,
  boxStatusCounts,
  complianceColor,
  daysBetween,
  daysUntil,
  EQ_OK,
  EQ_UNKNOWN_ERROR_KEY,
  emptySilhouette,
  failureOf,
  farrierCycle,
  feedbackOf,
  firstOpenStage,
  flexionToTests,
  flexionWorsened,
  foodChainColor,
  follicleBars,
  gobletColor,
  hasTwinAlert,
  hoursUntil,
  isValidMicrochip,
  isValidPeriod,
  isValidUeln,
  limbAt,
  localToIso,
  mealText,
  mergeStage,
  monthEnd,
  monthStart,
  normalizeSilhouette,
  placeMarker,
  radiographyDone,
  radiographyDraft,
  radiographyProjections,
  removeMarker,
  savedStageKeys,
  sharesAreComplete,
  sharesTotal,
  strawLocations,
  strawsFree,
  testsToFlexion,
  toLocalDateTime,
  totalStraws,
} from './equine.util';
import { box, cryoMap, cycle } from './equine.testing';

const percentages = (...values: number[]) =>
  values.map((value) => ({ ownership_percentage: value }));

describe('equine util', () => {
  describe('identification', () => {
    it('accepts a 15 character UELN made of 3 digits and 12 uppercase alphanumerics', () => {
      expect(isValidUeln('380123ABC456DEF')).toBe(true);
      expect(isValidUeln('')).toBe(true);
      expect(isValidUeln(null)).toBe(true);
      expect(isValidUeln('38012ABC456DEF')).toBe(false);
      expect(isValidUeln('380123abc456def')).toBe(false);
      expect(isValidUeln('ABC123ABC456DEF')).toBe(false);
    });

    it('accepts a 15 digit microchip only', () => {
      expect(isValidMicrochip('380260000123456')).toBe(true);
      expect(isValidMicrochip('38026000012345')).toBe(false);
      expect(isValidMicrochip('38026000012345A')).toBe(false);
      expect(isValidMicrochip(undefined)).toBe(true);
    });
  });

  describe('errors', () => {
    it('keeps the code and the localised message of a problem', () => {
      const outcome = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: { code: 'food_chain_locked', message: 'Locked' },
        }),
      );

      expect(outcome).toEqual({ ok: false, code: 'food_chain_locked', message: 'Locked' });
    });

    it('falls back to the first field error and to nothing for a network failure', () => {
      expect(
        failureOf(
          new HttpErrorResponse({ status: 422, error: { errors: { name: ['Required'] } } }),
        ),
      ).toEqual({ ok: false, code: null, message: 'Required' });
      expect(failureOf(new Error('offline'))).toEqual({ ok: false, code: null, message: null });
    });

    it('turns a refused write into an outcome instead of throwing', async () => {
      expect(await attempt(() => Promise.resolve())).toBe(EQ_OK);
      const refused = await attempt(() =>
        Promise.reject(new HttpErrorResponse({ status: 422, error: { code: 'lot_expired' } })),
      );

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe('lot_expired');
    });

    it('builds the feedback of a screen from the outcome', () => {
      expect(feedbackOf(EQ_OK, 'EQUINE.UI.msg.saved')).toEqual({
        type: 'success',
        key: 'EQUINE.UI.msg.saved',
        text: null,
      });
      expect(feedbackOf({ ok: false, code: 'x', message: 'Nope' }, 'k')).toEqual({
        type: 'error',
        key: EQ_UNKNOWN_ERROR_KEY,
        text: 'Nope',
      });
    });
  });

  describe('values and dates', () => {
    it('blanks become null', () => {
      expect(blankToNull('  ')).toBeNull();
      expect(blankToNull(' a ')).toBe('a');
      expect(blankToNull(undefined)).toBeNull();
    });

    it('computes month bounds, day offsets and distances', () => {
      const now = new Date(2028, 1, 10);

      expect(monthStart(now)).toBe('2028-02-01');
      expect(monthEnd(now)).toBe('2028-02-29');
      expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
      expect(daysBetween('2028-02-01', '2028-02-11')).toBe(10);
      expect(daysUntil(null)).toBeNull();
      expect(daysUntil('2028-02-11', '2028-02-01')).toBe(10);
    });

    it('validates a period', () => {
      expect(isValidPeriod('2028-01-01', '2028-01-31')).toBe(true);
      expect(isValidPeriod('2028-02-01', '2028-01-31')).toBe(false);
      expect(isValidPeriod('', '2028-01-31')).toBe(false);
    });

    it('converts a datetime-local value to an ISO instant', () => {
      expect(localToIso('')).toBeNull();
      expect(localToIso('not a date')).toBeNull();
      expect(localToIso('2028-03-01T09:30')).toMatch(/^2028-03-01T\d{2}:\d{2}:00\.000Z$/);
      expect(toLocalDateTime(new Date(2028, 2, 1, 9, 5))).toBe('2028-03-01T09:05');
    });

    it('counts the hours left in the live foal guarantee window and never goes below zero', () => {
      const now = new Date('2028-03-01T00:00:00Z');

      expect(hoursUntil('2028-03-03T00:00:00Z', now)).toBe(48);
      expect(hoursUntil('2028-02-28T00:00:00Z', now)).toBe(0);
      expect(hoursUntil(null, now)).toBeNull();
    });
  });

  describe('colours', () => {
    it('colours the compliance status and the food chain status', () => {
      expect(complianceColor('OK')).toBe('green');
      expect(complianceColor('DUE_SOON')).toBe('orange');
      expect(complianceColor('OVERDUE')).toBe('red');
      expect(complianceColor('MISSING')).toBe('default');
      expect(foodChainColor('NON_DPA')).toBe('red');
      expect(foodChainColor('DPA')).toBe('green');
      expect(gobletColor('RED')).toBe('red');
      expect(gobletColor('unknown')).toBe('default');
    });
  });

  describe('co-ownership shares', () => {
    it('adds the percentages without floating point drift', () => {
      expect(sharesTotal(percentages(33.3333, 33.3333, 33.3334))).toBe(100);
      expect(sharesTotal(percentages(0.1, 0.2))).toBe(0.3);
    });

    it('only accepts exactly 100.0000', () => {
      expect(sharesAreComplete(percentages(50, 30, 20))).toBe(true);
      expect(sharesAreComplete(percentages(33.3333, 33.3333, 33.3334))).toBe(true);
      expect(sharesAreComplete(percentages(33.3333, 33.3333, 33.3333))).toBe(false);
      expect(sharesAreComplete(percentages(60, 41))).toBe(false);
      expect(sharesAreComplete([])).toBe(false);
    });
  });

  describe('FEI silhouette', () => {
    it('picks the nearest limb of a click', () => {
      expect(limbAt(22, 80)).toBe('LH');
      expect(limbAt(30, 80)).toBe('RH');
      expect(limbAt(67, 80)).toBe('LF');
      expect(limbAt(75, 80)).toBe('RF');
    });

    it('places a marker of each tool at the clicked coordinates', () => {
      let silhouette = emptySilhouette();
      silhouette = placeMarker(silhouette, 'whorl', 50.04, 20, 'forehead');
      silhouette = placeMarker(silhouette, 'scar', 40, 35);
      silhouette = placeMarker(silhouette, 'sock', 67, 80);

      expect(silhouette.whorls).toEqual([{ x: 50, y: 20, note: 'forehead' }]);
      expect(silhouette.scars).toEqual([{ x: 40, y: 35, note: '' }]);
      expect(silhouette.socks).toEqual([{ x: 67, y: 80, note: '', limb: 'LF' }]);
    });

    it('keeps the coordinates inside the 0..100 space', () => {
      const silhouette = placeMarker(emptySilhouette(), 'whorl', -5, 140);

      expect(silhouette.whorls[0]).toMatchObject({ x: 0, y: 100 });
    });

    it('removes one marker and leaves the others', () => {
      let silhouette = placeMarker(emptySilhouette(), 'whorl', 10, 10);
      silhouette = placeMarker(silhouette, 'whorl', 20, 20);

      expect(removeMarker(silhouette, 'whorl', 0).whorls).toEqual([{ x: 20, y: 20, note: '' }]);
      expect(removeMarker(silhouette, 'scar', 0).whorls).toHaveLength(2);
    });

    it('completes what the API omits', () => {
      const silhouette = normalizeSilhouette({ lameness: { LF: 2, RF: null, LH: null, RH: null } });

      expect(silhouette.whorls).toEqual([]);
      expect(silhouette.lameness.LF).toBe(2);
      expect(silhouette.lameness.RH).toBeNull();
      expect(normalizeSilhouette(null)).toEqual(emptySilhouette());
    });
  });

  describe('pre-purchase exam', () => {
    it('turns the flexion matrix into tests and back, skipping the empty cells', () => {
      const matrix = {
        'DISTAL_LIMB:LF': { baseline: 1, post: 3 },
        'DISTAL_LIMB:RF': { baseline: null, post: null },
      };
      const tests = flexionToTests(matrix);

      expect(tests).toEqual([
        { test: 'DISTAL_LIMB', limb: 'LF', baseline_aaep: 1, post_flexion_aaep: 3 },
      ]);
      expect(testsToFlexion(tests)).toEqual({ 'DISTAL_LIMB:LF': { baseline: 1, post: 3 } });
    });

    it('flags a flexion that made the lameness worse', () => {
      expect(flexionWorsened({ baseline: 1, post: 3 })).toBe(true);
      expect(flexionWorsened({ baseline: 2, post: 2 })).toBe(false);
      expect(flexionWorsened({ baseline: null, post: 3 })).toBe(false);
      expect(flexionWorsened(undefined)).toBe(false);
    });

    it('builds one entry per catalog projection and counts the ones done', () => {
      const draft = radiographyDraft([{ code: 'A', done: true, finding: 'clean' }]);

      expect(radiographyProjections(['A', 'B'], draft)).toEqual([
        { code: 'A', done: true, finding: 'clean' },
        { code: 'B', done: false, finding: '' },
      ]);
      expect(radiographyDone(draft, ['A', 'B'])).toBe(1);
    });

    it('resumes at the first stage that was not saved', () => {
      const order = ['stage_1_rest', 'stage_2_movement', 'stage_3_flexion'] as const;

      expect(firstOpenStage([], order)).toBe(0);
      expect(firstOpenStage(['stage_1_rest'], order)).toBe(1);
      expect(firstOpenStage(['stage_1_rest', 'stage_2_movement', 'stage_3_flexion'], order)).toBe(
        3,
      );
      expect(
        savedStageKeys({ stage_1_rest: { notes: 'x' }, stage_4_exercise: { mode: 'LUNGE' } }),
      ).toEqual(['stage_1_rest', 'stage_4_exercise']);
    });

    it('completes a stored stage with the blank fields', () => {
      expect(mergeStage({ a: '', b: '' }, { a: 'x' })).toEqual({ a: 'x', b: '' });
      expect(mergeStage({ a: '' }, null)).toEqual({ a: '' });
    });
  });

  describe('farrier', () => {
    it('lists the next dates of a 5 or 6 week cycle', () => {
      expect(farrierCycle('2028-01-01', 5, 3)).toEqual(['2028-02-05', '2028-03-11', '2028-04-15']);
      expect(farrierCycle('2028-01-01', 6, 1)).toEqual(['2028-02-12']);
    });
  });

  describe('reproduction and cryo', () => {
    it('raises the twin alert only while the twins were not reduced', () => {
      expect(hasTwinAlert(cycle('c-1'))).toBe(true);
      expect(
        hasTwinAlert(
          cycle('c-2', {
            pregnancy_checks: [
              {
                day: 14,
                due_on: '',
                performed_on: '',
                positive: true,
                twins: true,
                twin_reduction: true,
              },
            ],
          }),
        ),
      ).toBe(false);
    });

    it('sizes the follicle bars against the largest follicle, oldest exam first', () => {
      const bars = follicleBars(cycle('c-1').exams);

      expect(bars).toHaveLength(1);
      expect(bars[0].leftPercent).toBe(100);
      expect(bars[0].rightPercent).toBe(50);
    });

    it('flattens the cryo map and counts the free straws', () => {
      const rows = strawLocations(cryoMap());

      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        tank_code: 'T1',
        canister_number: 1,
        goblet_color_code: 'RED',
      });
      expect(strawsFree(rows[0].straw)).toBe(8);
      expect(totalStraws(cryoMap())).toBe(10);
      expect(strawLocations(null)).toEqual([]);
    });
  });

  describe('stable', () => {
    it('writes a meal as a line of text', () => {
      expect(
        mealText([
          { feed: 'oats', quantity: 2 },
          { feed: 'hay', quantity: null },
        ]),
      ).toBe('oats 2, hay');
      expect(mealText(undefined)).toBe('');
    });

    it('filters the grid by zone and counts the boxes per status', () => {
      const boxes = [
        box('1'),
        box('2', { zone: 'ISOLATION', status: 'QUARANTINE' }),
        box('3', { status: 'AVAILABLE' }),
      ];

      expect(boxesOfZone(boxes, 'ISOLATION')).toHaveLength(1);
      expect(boxesOfZone(boxes, null)).toHaveLength(3);
      expect(boxStatusCounts(boxes)).toEqual({
        OCCUPIED: 1,
        AVAILABLE: 1,
        QUARANTINE: 1,
        MAINTENANCE: 0,
      });
    });
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  attendanceRate,
  buildMoves,
  capacityViolations,
  conflictingLesson,
  eligibleRows,
  endTime,
  errorKey,
  failureOf,
  feedbackOf,
  filterBoardInstructors,
  formatMinutes,
  freePlacesAfter,
  gridSpan,
  isOverloaded,
  itemLineNet,
  loadPercent,
  mondayOf,
  occupancyAfter,
  overlaps,
  packageNet,
  preselectedInstructorId,
  SS_OK,
  suggestedRow,
  toMinutes,
} from './ski-school.util';
import {
  board,
  boardInstructor,
  boardLesson,
  course,
  enrollment,
  rotationRow,
} from './ski-school.testing';

describe('ski school util', () => {
  describe('errors', () => {
    it('maps the code of a problem to its dictionary key and keeps the context as placeholders', () => {
      const outcome = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: { code: 'course_full', context: { capacity: 8 } },
        }),
      );

      expect(outcome).toEqual({
        ok: false,
        errorKey: 'skiSchool.error.course_full',
        code: 'course_full',
        params: { capacity: '8' },
      });
      expect(errorKey(null)).toBe('skiSchool.error.unknown');
      expect(failureOf(new Error('x')).errorKey).toBe('skiSchool.error.unknown');
    });

    it('builds the feedback of a write', () => {
      expect(feedbackOf(SS_OK, 'skiSchool.message.x')).toEqual({
        type: 'success',
        key: 'skiSchool.message.x',
        params: {},
      });
      expect(feedbackOf(failureOf(new Error('x')), '').type).toBe('error');
    });
  });

  describe('dates and slots', () => {
    it('finds the monday of a week and adds days', () => {
      expect(mondayOf('2028-02-09')).toBe('2028-02-07');
      expect(mondayOf('2028-02-06')).toBe('2028-01-31');
      expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
    });

    it('converts times and ends a lesson after its slots', () => {
      expect(toMinutes('09:30')).toBe(570);
      expect(formatMinutes(570)).toBe('09:30');
      expect(endTime('09:00', 55, 2)).toBe('10:50');
    });

    it('places a block on the grid for 30 and 55 minute slots', () => {
      expect(gridSpan('09:00', '10:00', '08:00', 30)).toEqual({ column: 3, span: 2 });
      expect(gridSpan('09:00', '09:55', '08:00', 55)).toEqual({ column: 2, span: 1 });
      expect(gridSpan('08:00', '08:10', '08:00', 30)).toEqual({ column: 1, span: 1 });
    });

    it('detects overlaps with an exclusive end and names the conflicting lesson', () => {
      expect(overlaps('09:00', '10:00', '10:00', '11:00')).toBe(false);
      expect(overlaps('09:00', '10:00', '09:59', '11:00')).toBe(true);

      const busy = boardInstructor('i-1', {
        lessons: [boardLesson('l-1', { start_time: '09:00', end_time: '10:00' })],
      });
      expect(conflictingLesson(busy, '09:30', '10:30')?.id).toBe('l-1');
      expect(conflictingLesson(busy, '09:30', '10:30', 'l-1')).toBeNull();
      expect(conflictingLesson(busy, '10:00', '10:30')).toBeNull();
    });
  });

  describe('planning board filters', () => {
    const instructors = [
      boardInstructor('i-1', {
        languages: ['IT', 'DE'],
        disciplines: ['alpine_ski'],
        free_slots: ['09:00'],
      }),
      boardInstructor('i-2', {
        name: 'Marie Dupont',
        languages: ['FR', 'EN'],
        disciplines: ['snowboard'],
        free_slots: [],
      }),
      boardInstructor('i-3', {
        languages: ['EN'],
        disciplines: ['alpine_ski', 'snowboard'],
        free_slots: ['09:00'],
      }),
    ];
    const day = board(instructors);

    it('filters by discipline and language instantly', () => {
      expect(filterBoardInstructors(day, { discipline: 'alpine_ski' }).map((i) => i.id)).toEqual([
        'i-1',
        'i-3',
      ]);
      expect(filterBoardInstructors(day, { language: 'en' }).map((i) => i.id)).toEqual([
        'i-2',
        'i-3',
      ]);
      expect(
        filterBoardInstructors(day, { discipline: 'alpine_ski', language: 'EN' }).map((i) => i.id),
      ).toEqual(['i-3']);
    });

    it('filters by availability for a slot, requested instructor and name', () => {
      expect(
        filterBoardInstructors(day, { only_available: true, slot_start: '09:00' }).map((i) => i.id),
      ).toEqual(['i-1', 'i-3']);
      expect(
        filterBoardInstructors(day, { only_available: false, slot_start: '09:00' }),
      ).toHaveLength(3);
      expect(filterBoardInstructors(day, { instructor_id: 'i-2' }).map((i) => i.id)).toEqual([
        'i-2',
      ]);
      expect(filterBoardInstructors(day, { search: 'dupont' }).map((i) => i.id)).toEqual(['i-2']);
      expect(filterBoardInstructors(null, {})).toEqual([]);
    });

    it('flags an instructor who reached the weekly maximum', () => {
      expect(
        isOverloaded(boardInstructor('i-1', { hours_in_week: 20, max_weekly_hours: 20 })),
      ).toBe(true);
      expect(
        isOverloaded(boardInstructor('i-1', { hours_in_week: 20, max_weekly_hours: null })),
      ).toBe(false);
    });
  });

  describe('fair rotation selection', () => {
    const rows = [
      rotationRow('i-3', { rank: 2, hours_in_period: 6 }),
      rotationRow('i-1', { rank: 1, hours_in_period: 2 }),
      rotationRow('i-2', {
        rank: null,
        eligible: false,
        hours_in_period: 9,
        reasons: ['language_mismatch'],
      }),
    ];

    it('keeps the eligible instructors in rank order and proposes the first', () => {
      expect(eligibleRows(rows).map((row) => row.instructor_id)).toEqual(['i-1', 'i-3']);
      expect(suggestedRow(rows)?.instructor_id).toBe('i-1');
      expect(suggestedRow([rotationRow('x', { eligible: false, rank: null })])).toBeNull();
    });

    it('preselects the requested instructor when eligible, otherwise the least loaded one', () => {
      expect(preselectedInstructorId(rows, 'i-3')).toBe('i-3');
      expect(preselectedInstructorId(rows, 'i-2')).toBe('i-1');
      expect(preselectedInstructorId(rows, null)).toBe('i-1');
      expect(preselectedInstructorId([], null)).toBeNull();
    });

    it('sizes the load bar against the heaviest instructor', () => {
      expect(loadPercent(rows[1], rows)).toBe(22);
      expect(loadPercent(rows[2], rows)).toBe(100);
      expect(loadPercent(rows[0], [])).toBe(0);
    });
  });

  describe('level board reassignment', () => {
    const blue = course('c-1', {
      capacity: 2,
      enrollments: [enrollment('e-1', { class_id: 'c-1' }), enrollment('e-2', { class_id: 'c-1' })],
    });
    const red = course('c-2', {
      capacity: 2,
      enrollments: [enrollment('e-3', { class_id: 'c-2' })],
    });
    const groups = [blue, red];

    it('builds the moves of a selection and drops the students who stay', () => {
      expect(
        buildMoves({ 'e-1': 'c-2', 'e-2': 'c-1', 'e-3': null, unknown: 'c-1' }, groups),
      ).toEqual([{ enrollment_id: 'e-1', to_class_id: 'c-2' }]);
    });

    it('counts the occupancy after the whole batch and reports the groups above capacity', () => {
      const one = buildMoves({ 'e-1': 'c-2' }, groups);
      expect(occupancyAfter(groups, one)).toEqual({ 'c-1': 1, 'c-2': 2 });
      expect(capacityViolations(groups, one)).toEqual([]);
      expect(freePlacesAfter(red, one, groups)).toBe(0);

      const two = buildMoves({ 'e-1': 'c-2', 'e-2': 'c-2' }, groups);
      expect(capacityViolations(groups, two).map((group) => group.id)).toEqual(['c-2']);
    });

    it('allows a swap between two full groups', () => {
      const full = course('c-2', {
        capacity: 2,
        enrollments: [
          enrollment('e-3', { class_id: 'c-2' }),
          enrollment('e-4', { class_id: 'c-2' }),
        ],
      });
      const swap = buildMoves({ 'e-1': 'c-2', 'e-3': 'c-1' }, [blue, full]);

      expect(capacityViolations([blue, full], swap)).toEqual([]);
    });

    it('rates the attendance of a student', () => {
      expect(attendanceRate(enrollment('e-1'))).toBe(0);
      expect(
        attendanceRate(
          enrollment('e-1', {
            attendance: [
              { date: '2028-02-05', present: true, class_id: 'c-1' },
              { date: '2028-02-06', present: false, class_id: 'c-1' },
            ],
          }),
        ),
      ).toBe(50);
    });
  });

  describe('packages', () => {
    it('sums quantity x days x price of the add-ons', () => {
      const items = [
        { item_type: 'RENTAL_SKI_KIT' as const, quantity: 2, days: 3, unit_price_net: 10 },
        { item_type: 'SKIPASS' as const, unit_price_net: 55.5 },
      ];

      expect(itemLineNet(items[0])).toBe(60);
      expect(packageNet(items)).toBe(115.5);
      expect(packageNet([])).toBe(0);
    });
  });
});

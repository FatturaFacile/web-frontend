import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SkiSchoolApiService } from '@core';
import {
  SkiCoursesStore,
  SkiDashboardStore,
  SkiLookupStore,
  SkiPayoutsStore,
  SkiPlanningStore,
  SkiPublicBookingStore,
} from './ski-school.stores';
import {
  board,
  course,
  enrollment,
  instructor,
  lesson,
  pageMeta,
  reference,
  rotationRow,
  statement,
  stats,
  summaryRow,
  wrap,
} from './ski-school.testing';

const problem = (code: string, context: Record<string, string | number> = {}, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, context } }));

describe('ski school stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getStats: vi.fn(() => of(wrap(stats()))),
      getReference: vi.fn(() => of(wrap(reference()))),
      listInstructors: vi.fn(() => of(wrap([instructor('i-1')], pageMeta))),
      saveSettings: vi.fn(() => of(wrap({ ...reference().settings, booking_enabled: false }))),
      getBoard: vi.fn(() => of(wrap(board()))),
      getRotation: vi.fn(() => of(wrap([rotationRow('i-1'), rotationRow('i-2', { rank: 2 })]))),
      getLesson: vi.fn(() => of(wrap(lesson('l-1')))),
      bookLesson: vi.fn(() => of(wrap(lesson('l-2')))),
      assignLesson: vi.fn(() => of(wrap(lesson('l-1', { instructor_id: 'i-1' })))),
      listCourses: vi.fn(() => of(wrap([course('c-1')], pageMeta))),
      getLevelBoard: vi.fn(() =>
        of(wrap({ week_start: '2028-02-05', groups: [course('c-1')], levels: [] })),
      ),
      getCourse: vi.fn(() => of(wrap(course('c-1')))),
      transferStudents: vi.fn(() => of(wrap([enrollment('e-1')]))),
      enroll: vi.fn(() => of(wrap(enrollment('e-9')))),
      getPayoutSummary: vi.fn(() =>
        of(wrap({ month: '2028-02', instructors: [summaryRow('i-1')] })),
      ),
      listStatements: vi.fn(() => of(wrap([statement('s-1')]))),
      generateStatements: vi.fn(() =>
        of(wrap({ statements: [statement('s-1')], skipped: ['i-9'] })),
      ),
      issueStatement: vi.fn(() => of(wrap(statement('s-1', { status: 'ISSUED' })))),
      discardStatement: vi.fn(() => of(wrap(null))),
      getPublicCatalogue: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))),
      getPublicAvailability: vi.fn(() =>
        of(
          wrap({
            date: '2028-02-01',
            slots: [{ start: '09:00', end: '09:30', available_instructors: 2 }],
            instructors: [],
          }),
        ),
      ),
      bookPublicLesson: vi.fn(() =>
        of(
          wrap({
            reference: 'SKL-1',
            meeting_point: null,
            price_net: '45.00',
            vat_legal_reference: null,
            totals: { net_cents: 4500, vat_cents: 0, gross_cents: 4500 },
          }),
        ),
      ),
      enrollPublic: vi.fn(() => problem('course_full', { capacity: 8 })),
    };
    TestBed.configureTestingModule({
      providers: [
        SkiDashboardStore,
        SkiLookupStore,
        SkiPayoutsStore,
        SkiPlanningStore,
        SkiCoursesStore,
        SkiPublicBookingStore,
        { provide: SkiSchoolApiService, useValue: api },
      ],
    });
  });

  it('loads the dashboard figures and keeps the translated error on failure', async () => {
    const store = TestBed.inject(SkiDashboardStore);
    await store.load();
    expect(store.stats()?.lessons_today).toBe(5);

    api['getStats'].mockReturnValueOnce(problem('unknown', {}, 500));
    await store.load();
    expect(store.error()).toBe('skiSchool.error.unknown');
  });

  it('loads the reference and the instructors once, and refreshes the settings after a save', async () => {
    const store = TestBed.inject(SkiLookupStore);
    await store.load();
    await store.load();

    expect(api['getReference']).toHaveBeenCalledTimes(1);
    expect(store.instructors()).toHaveLength(1);

    const outcome = await store.saveSettings({ booking_enabled: false });
    expect(outcome.ok).toBe(true);
    expect(store.reference()?.settings.booking_enabled).toBe(false);
  });

  it('loads the planning board of a day with the chosen slot length', async () => {
    const store = TestBed.inject(SkiPlanningStore);
    await store.load('2028-02-01', 55);

    expect(api['getBoard']).toHaveBeenCalledWith({ date: '2028-02-01', slot_minutes: 55 });
    expect(store.slotMinutes()).toBe(55);
    expect(store.board()?.instructors).toHaveLength(1);
  });

  it('loads the fair rotation ranking and lets the rotation assign with no instructor', async () => {
    const store = TestBed.inject(SkiPlanningStore);
    await store.loadRotation({
      date: '2028-02-01',
      start_time: '09:00',
      slot_minutes: 30,
      discipline: 'alpine_ski',
      language: 'IT',
    });
    expect(store.rotation().map((row) => row.instructor_id)).toEqual(['i-1', 'i-2']);

    const outcome = await store.assign('l-1', null);
    expect(outcome.ok).toBe(true);
    expect(api['assignLesson']).toHaveBeenCalledWith('l-1', null);
  });

  it('answers a refused booking with the translated conflict', async () => {
    api['bookLesson'].mockReturnValueOnce(
      problem('instructor_conflict', { instructor: 'Anna', reason: 'blackout' }),
    );
    const store = TestBed.inject(SkiPlanningStore);
    const outcome = await store.book({
      discipline: 'alpine_ski',
      language_code: 'IT',
      lesson_date: '2028-02-01',
      start_time: '09:00',
      slot_minutes: 30,
      customer_name: 'Hans',
    });

    expect(outcome).toMatchObject({
      ok: false,
      errorKey: 'skiSchool.error.instructor_conflict',
      params: { instructor: 'Anna', reason: 'blackout' },
    });
  });

  it('loads the level board and sends the batch transfer with its reason', async () => {
    const store = TestBed.inject(SkiCoursesStore);
    await store.loadBoard('2028-02-05');
    expect(store.board()?.groups).toHaveLength(1);

    const outcome = await store.transfer(
      [{ enrollment_id: 'e-1', to_class_id: 'c-2' }],
      'monday evaluation',
    );
    expect(outcome.ok).toBe(true);
    expect(api['transferStudents']).toHaveBeenCalledWith(
      [{ enrollment_id: 'e-1', to_class_id: 'c-2' }],
      'monday evaluation',
    );
  });

  it('opens a course and refuses a full one', async () => {
    const store = TestBed.inject(SkiCoursesStore);
    await store.open('c-1');
    expect(store.detail()?.code).toBe('GC-c-1');

    api['enroll'].mockReturnValueOnce(problem('course_full', { capacity: 8 }));
    const outcome = await store.enroll('c-1', {
      student_name: 'Mia',
      emergency_contact_name: 'Mum',
      emergency_contact_phone: '+41',
    });
    expect(outcome.errorKey).toBe('skiSchool.error.course_full');
  });

  it('loads the payout month and reloads it after generating, issuing and discarding', async () => {
    const store = TestBed.inject(SkiPayoutsStore);
    await store.load('2028-02');
    expect(store.summary()).toHaveLength(1);

    await store.generate();
    expect(store.skipped()).toEqual(['i-9']);
    expect(api['getPayoutSummary']).toHaveBeenCalledTimes(2);

    await store.issue('s-1');
    await store.discard('s-1');
    expect(api['getPayoutSummary']).toHaveBeenCalledTimes(4);
    expect(store.detail()).toBeNull();
  });

  it('marks a portal that does not exist, loads slots and confirms a booking', async () => {
    const store = TestBed.inject(SkiPublicBookingStore);
    await store.init('nope');
    expect(store.notFound()).toBe(true);

    await store.loadAvailability('2028-02-01', 'alpine_ski', 'EN', 30, 1);
    expect(store.availability()?.slots[0].available_instructors).toBe(2);

    const outcome = await store.bookLesson({
      discipline: 'alpine_ski',
      language_code: 'EN',
      lesson_date: '2028-02-01',
      start_time: '09:00',
      slot_minutes: 30,
      customer_name: 'Tom',
      customer_email: 't@example.com',
    });
    expect(outcome.ok).toBe(true);
    expect(store.confirmation()?.reference).toBe('SKL-1');
  });

  it('turns a full course into a translated refusal on the public portal', async () => {
    const store = TestBed.inject(SkiPublicBookingStore);
    const outcome = await store.enroll('c-1', {
      student_name: 'Eva',
      guardian_email: 'g@example.com',
      emergency_contact_name: 'G',
      emergency_contact_phone: '+41',
    });

    expect(outcome).toMatchObject({
      ok: false,
      code: 'course_full',
      errorKey: 'skiSchool.error.course_full',
    });
    expect(store.confirmation()).toBeNull();
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  UNI_CH_CATEGORIES,
  UNI_IT_CATEGORIES,
  UniBooking,
  UniCategoryProgress,
  UniEligibility,
  UniFee,
  UniMe,
  UniSimulation,
} from '@core';
import {
  academicYearOf,
  academicYearOptions,
  attempt,
  blankToNull,
  blockingChecks,
  buildSimulationPayload,
  canBook,
  categoriesOf,
  daysToDecide,
  decisionOpen,
  decisionsComplete,
  diagnosticKey,
  diagnosticParams,
  eligibilityViews,
  exportBlobs,
  failureOf,
  feedbackOf,
  formatMoney,
  formatNumber,
  gradeBounds,
  gradeEntriesOf,
  gradeLabel,
  intlLocale,
  isAcademicYear,
  isBlockingFee,
  isPassingGrade,
  isPdfFile,
  isStaff,
  isValidGrade,
  lockedCourseIds,
  newSimulationDraft,
  openAmount,
  ownCareerId,
  paymentChannelOf,
  paymentStatusColor,
  personasOf,
  plagiarismColor,
  plagiarismLevel,
  problemOf,
  progressPercent,
  progressStatus,
  scalarParams,
  scaleOfCategory,
  scaleOfJurisdiction,
  sectionTitle,
  selectionTotal,
  simulationDelta,
  snapshotFinal,
  supplementValueLines,
  textOf,
  toggleSelection,
  toLocalInput,
  UNI_OK,
  UNI_UNKNOWN_ERROR_KEY,
} from './university.util';

describe('university util', () => {
  it('turns blank text into null', () => {
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(null)).toBeNull();
    expect(blankToNull(' a ')).toBe('a');
  });

  it('derives the academic year that starts in September', () => {
    expect(academicYearOf(new Date(2026, 8, 1))).toBe('2026/2027');
    expect(academicYearOf(new Date(2026, 7, 31))).toBe('2025/2026');
    expect(academicYearOptions(new Date(2026, 9, 1))).toEqual([
      '2027/2028',
      '2026/2027',
      '2025/2026',
      '2024/2025',
      '2023/2024',
    ]);
  });

  it('validates academic year labels', () => {
    expect(isAcademicYear('2026/2027')).toBe(true);
    expect(isAcademicYear('2026/2028')).toBe(false);
    expect(isAcademicYear('2026-2027')).toBe(false);
  });

  it('uses Swiss number formats for the Swiss languages', () => {
    expect(intlLocale('de')).toBe('de-CH');
    expect(intlLocale('it')).toBe('it-CH');
    expect(intlLocale('en')).toBe('en-CH');
    expect(formatMoney(null, 'CHF')).toBe('—');
    expect(formatNumber(undefined)).toBe('—');
    expect(formatMoney(12, 'EUR', 'it')).toContain('12');
  });

  it('knows the Italian and Swiss grade scales', () => {
    expect(gradeBounds('IT_30_110')).toEqual({ min: 0, max: 30, pass: 18, step: 1 });
    expect(gradeBounds('CH_1_6')).toEqual({ min: 1, max: 6, pass: 4, step: 0.25 });
    expect(isValidGrade('IT_30_110', 30, true)).toBe(true);
    expect(isValidGrade('IT_30_110', 29, true)).toBe(false);
    expect(isValidGrade('IT_30_110', 27.5)).toBe(false);
    expect(isValidGrade('CH_1_6', 5.25)).toBe(true);
    expect(isValidGrade('CH_1_6', 5.3)).toBe(false);
    expect(isValidGrade('CH_1_6', 6, true)).toBe(false);
    expect(isValidGrade('CH_1_6', null)).toBe(false);
    expect(isPassingGrade('IT_30_110', 17)).toBe(false);
    expect(isPassingGrade('CH_1_6', 4)).toBe(true);
    expect(gradeLabel('IT_30_110', 30, true)).toBe('30L');
    expect(gradeLabel('CH_1_6', 5)).toBe('5.0');
    expect(gradeLabel('CH_1_6', 5.75)).toBe('5.75');
    expect(scaleOfJurisdiction('IT')).toBe('IT_30_110');
    expect(scaleOfJurisdiction('CH')).toBe('CH_1_6');
  });

  it('flags the installments that block exam bookings', () => {
    const now = new Date('2026-03-10T10:00:00');
    expect(
      isBlockingFee(
        { payment_status: 'overdue', due_date: '2026-06-01', component: 'tuition' },
        now,
      ),
    ).toBe(true);
    expect(
      isBlockingFee(
        { payment_status: 'pending', due_date: '2026-03-01', component: 'tuition' },
        now,
      ),
    ).toBe(true);
    expect(
      isBlockingFee(
        { payment_status: 'pending', due_date: '2026-03-10', component: 'tuition' },
        now,
      ),
    ).toBe(false);
    expect(
      isBlockingFee({ payment_status: 'paid', due_date: '2026-01-01', component: 'tuition' }, now),
    ).toBe(false);
    expect(
      isBlockingFee(
        { payment_status: 'overdue', due_date: '2026-01-01', component: 'ciu_contribution' },
        now,
      ),
    ).toBe(false);
  });

  it('builds the feedback of an outcome from the translated API code', () => {
    expect(feedbackOf(UNI_OK, 'UNI.MSG.program_saved')).toEqual({
      type: 'success',
      key: 'UNI.MSG.program_saved',
      params: {},
      text: null,
    });
    expect(
      feedbackOf(
        { ok: false, code: 'plan_locked', params: { code: 'X' }, message: 'm', context: null },
        '',
      ),
    ).toEqual({
      type: 'error',
      key: 'UNI.ERR.plan_locked',
      params: { code: 'X' },
      text: 'm',
    });
    expect(
      feedbackOf({ ok: false, code: null, params: {}, message: 'boom', context: null }, '').key,
    ).toBe(UNI_UNKNOWN_ERROR_KEY);
  });

  it('classifies the plagiarism similarity against the threshold', () => {
    expect(plagiarismLevel(null)).toBe('none');
    expect(plagiarismLevel(25)).toBe('ok');
    expect(plagiarismLevel(25.1)).toBe('high');
    expect(plagiarismLevel(10, 5)).toBe('high');
    expect(plagiarismColor('high')).toBe('red');
    expect(plagiarismColor('ok')).toBe('green');
    expect(plagiarismColor('none')).toBe('default');
  });

  it('accepts only non-empty PDF files within the size limit', () => {
    expect(isPdfFile({ name: 'thesis.PDF', size: 10, type: '' })).toBe(true);
    expect(isPdfFile({ name: 'thesis.docx', size: 10, type: 'application/msword' })).toBe(false);
    expect(isPdfFile({ name: 'thesis.pdf', size: 0, type: 'application/pdf' })).toBe(false);
    expect(isPdfFile({ name: 'thesis.pdf', size: 51 * 1024 * 1024, type: 'application/pdf' })).toBe(
      false,
    );
  });

  it('prints the bilingual values of the Diploma Supplement', () => {
    expect(textOf({ it: 'ciao', en: 'hello' }, 'en')).toBe('hello');
    expect(textOf({ it: 'ciao' }, 'fr')).toBe('ciao');
    expect(textOf(undefined, 'it')).toBe('');
    expect(supplementValueLines(null, 'it', 'en')).toEqual([]);
    expect(supplementValueLines({ it: 'laurea', en: 'degree' }, 'it', 'en')).toEqual([
      'laurea',
      'degree',
    ]);
    expect(supplementValueLines(['a', 'b'], 'it', 'en')).toEqual(['a', 'b']);
    expect(supplementValueLines({ credits: 180, name: 'X', nested: { a: 1 } }, 'it', 'en')).toEqual(
      ['credits: 180 · name: X'],
    );
    expect(supplementValueLines(42, 'it', 'en')).toEqual(['42']);
    expect(supplementValueLines('', 'it', 'en')).toEqual([]);
    expect(supplementValueLines({ nested: { a: 1 } }, 'it', 'en')).toEqual([]);
    expect(sectionTitle({ section: '1', title: { en: 'Holder' } } as never, 'en')).toBe(
      '1. Holder',
    );
  });

  it('extracts API problems, scalar params, and outcomes', async () => {
    expect(problemOf(new Error('nope'))).toBeNull();
    expect(problemOf(new HttpErrorResponse({ status: 400, error: new Blob(['err']) }))).toBeNull();
    expect(problemOf(new HttpErrorResponse({ status: 400, error: { code: 'bad' } }))).toEqual({
      code: 'bad',
    });

    expect(scalarParams(null)).toEqual({});
    expect(
      scalarParams({ str: 'a', num: 3, flagT: true, flagF: false, obj: { x: 1 }, nil: null }),
    ).toEqual({ str: 'a', num: 3, flagT: 1, flagF: 0 });

    const failed = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'invalid',
          errors: { name: ['Name is required'] },
          context: { max: 10 },
        },
      }),
    );
    expect(failed).toEqual({
      ok: false,
      code: 'invalid',
      params: { max: 10 },
      message: 'Name is required',
      context: { max: 10 },
    });

    const titleOnly = failureOf(
      new HttpErrorResponse({ status: 500, error: { title: 'Server error' } }),
    );
    expect(titleOnly.message).toBe('Server error');

    expect(await attempt(() => Promise.resolve('ok'))).toEqual(UNI_OK);
    const rejected = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ status: 422, error: { detail: 'Refused' } })),
    );
    expect(rejected.ok).toBe(false);
    expect(rejected.message).toBe('Refused');
  });

  it('formats numbers, French locale, and jurisdiction categories', () => {
    expect(intlLocale('fr')).toBe('fr-CH');
    expect(formatMoney(Number.NaN, 'CHF')).toBe('—');
    expect(formatNumber(1234.5, 2, 'en')).toContain('234');
    expect(formatNumber(Number.NaN)).toBe('—');
    expect(categoriesOf('IT')).toBe(UNI_IT_CATEGORIES);
    expect(categoriesOf('CH')).toBe(UNI_CH_CATEGORIES);
  });

  it('evaluates fee channels, status colours, open amount, and export blobs', () => {
    expect(paymentChannelOf({ pagopa_iuv_reference: 'IUV1', qr_bill_reference: null })).toBe(
      'pagopa',
    );
    expect(paymentChannelOf({ pagopa_iuv_reference: null, qr_bill_reference: 'QR1' })).toBe(
      'qr_bill',
    );
    expect(paymentChannelOf({ pagopa_iuv_reference: null, qr_bill_reference: null })).toBeNull();

    expect(paymentStatusColor('paid')).toBe('green');
    expect(paymentStatusColor('overdue')).toBe('red');
    expect(paymentStatusColor('cancelled')).toBe('default');
    expect(paymentStatusColor('pending')).toBe('gold');

    const fees = [
      { amount: 100.1, payment_status: 'pending', component: 'tuition' },
      { amount: 50.25, payment_status: 'overdue', component: 'tuition' },
      { amount: 200, payment_status: 'paid', component: 'tuition' },
      { amount: 300, payment_status: 'cancelled', component: 'tuition' },
      { amount: 400, payment_status: 'pending', component: 'ciu_contribution' },
    ] as UniFee[];
    expect(openAmount(fees)).toBe(150.35);

    const blobs = exportBlobs({
      files: [{ content: 'abc', mime: 'text/csv', filename: 'out.csv' }],
    } as never);
    expect(blobs).toHaveLength(1);
    expect(blobs[0].filename).toBe('out.csv');
    expect(blobs[0].blob.type).toContain('text/csv');
  });

  it('handles exam eligibility, booking, and decision deadlines', () => {
    const eligibility: UniEligibility = {
      eligible: false,
      checks: [
        { check: 'tuition_regularity', passed: true, reason: null, params: {} },
        { check: 'prerequisites', passed: false, reason: 'missing', params: { course: 'CS101' } },
      ],
    };
    expect(eligibilityViews(eligibility)).toEqual([
      {
        check: 'tuition_regularity',
        passed: true,
        titleKey: 'UNI.UI.eligibility.check.tuition_regularity',
        reasonKey: null,
        params: {},
      },
      {
        check: 'prerequisites',
        passed: false,
        titleKey: 'UNI.UI.eligibility.check.prerequisites',
        reasonKey: 'UNI.ELIGIBILITY.prerequisites.missing',
        params: { course: 'CS101' },
      },
    ]);
    expect(blockingChecks(eligibility)).toHaveLength(1);

    expect(canBook({ eligibility: { eligible: true, checks: [] }, booking: null })).toBe(true);
    expect(
      canBook({
        eligibility: { eligible: true, checks: [] },
        booking: { booking_status: 'cancelled' } as UniBooking,
      }),
    ).toBe(true);
    expect(
      canBook({
        eligibility: { eligible: true, checks: [] },
        booking: { booking_status: 'booked' } as UniBooking,
      }),
    ).toBe(false);

    const now = new Date('2026-06-10T12:00:00Z');
    expect(
      decisionOpen(
        {
          is_passed: true,
          student_decision: 'pending',
          decision_deadline_at: null,
        } as UniBooking,
        now,
      ),
    ).toBe(true);
    expect(
      decisionOpen(
        {
          is_passed: true,
          student_decision: 'pending',
          decision_deadline_at: '2026-06-12T12:00:00Z',
        } as UniBooking,
        now,
      ),
    ).toBe(true);
    expect(
      decisionOpen(
        {
          is_passed: true,
          student_decision: 'pending',
          decision_deadline_at: '2026-06-09T12:00:00Z',
        } as UniBooking,
        now,
      ),
    ).toBe(false);
    expect(daysToDecide({ decision_deadline_at: null } as UniBooking, now)).toBe(0);
    expect(daysToDecide({ decision_deadline_at: '2026-06-12T12:00:00Z' } as UniBooking, now)).toBe(
      2,
    );
    expect(daysToDecide({ decision_deadline_at: '2026-06-01T12:00:00Z' } as UniBooking, now)).toBe(
      0,
    );
  });

  it('handles study plan locks, progress, diagnostics, and selection toggles', () => {
    expect([...lockedCourseIds({ c1: [], c2: [] })]).toEqual(['c1', 'c2']);
    expect(
      selectionTotal(
        [
          { id: 'c1', cfu_ects: 6 },
          { id: 'c2', cfu_ects: 9 },
        ],
        new Set(['c2']),
      ),
    ).toBe(9);

    expect(
      progressPercent({
        min: 12,
        max: 18,
        credits: 6,
        status: 'below_minimum',
      } as UniCategoryProgress),
    ).toBe(50);
    expect(
      progressPercent({
        min: 0,
        max: 10,
        credits: 15,
        status: 'above_maximum',
      } as UniCategoryProgress),
    ).toBe(100);
    expect(
      progressPercent({ min: 0, max: null, credits: 0, status: 'ok' } as UniCategoryProgress),
    ).toBe(100);

    expect(progressStatus({ status: 'above_maximum' } as UniCategoryProgress)).toBe('exception');
    expect(progressStatus({ status: 'ok' } as UniCategoryProgress)).toBe('success');
    expect(progressStatus({ status: 'below_minimum' } as UniCategoryProgress)).toBe('active');

    expect(diagnosticKey({ code: 'missing_core', params: {} } as never)).toBe(
      'UNI.DIAG.missing_core',
    );
    expect(diagnosticParams({ code: 'x', params: { min: 12, bad: null } } as never)).toEqual({
      min: 12,
    });

    expect(toggleSelection(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(toggleSelection(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('builds what-if simulation payloads and deltas', () => {
    expect(newSimulationDraft('IT_30_110')).toEqual({
      cfu_ects: 6,
      expected_grade: 27,
      cum_laude: false,
    });
    expect(newSimulationDraft('CH_1_6')).toEqual({
      cfu_ects: 6,
      expected_grade: 5,
      cum_laude: false,
    });

    expect(
      buildSimulationPayload('IT_30_110', [
        { cfu_ects: 6, expected_grade: 28, cum_laude: false },
        { cfu_ects: null, expected_grade: 28, cum_laude: false },
        { cfu_ects: 0, expected_grade: 28, cum_laude: false },
        { cfu_ects: 6, expected_grade: 31, cum_laude: false },
      ]),
    ).toEqual([{ cfu_ects: 6, expected_grade: 28, cum_laude: false }]);

    const sim = {
      current: { weighted_gpa: 27.5, arithmetic_gpa: 27.0, graduation_base: null },
      projected: { weighted_gpa: 28.125, arithmetic_gpa: 27.5, graduation_base: 102 },
    } as UniSimulation;
    expect(simulationDelta(sim)).toEqual({
      weighted: 0.625,
      arithmetic: 0.5,
      base: null,
    });
    expect(snapshotFinal({ final_estimate: { display: '105/110' } } as never)).toBe('105/110');
    expect(snapshotFinal({ final_estimate: null } as never)).toBe('—');
  });

  it('derives personas, career ids, staff checks, grade sheets, and minutes completion', () => {
    expect(personasOf(null)).toEqual([]);
    expect(
      personasOf({
        user_id: 'u1',
        is_registrar: true,
        is_teacher: true,
        careers: [{ id: 'car-1' }],
      } as UniMe),
    ).toEqual(['registrar', 'teacher', 'student']);
    expect(ownCareerId(null)).toBeNull();
    expect(ownCareerId({ careers: [{ id: 'car-1' }] } as UniMe)).toBe('car-1');
    expect(isStaff(null)).toBe(false);
    expect(
      isStaff({ user_id: 'u1', is_registrar: false, is_teacher: false, careers: [] } as UniMe),
    ).toBe(false);
    expect(
      isStaff({ user_id: 'u1', is_registrar: false, is_teacher: true, careers: [] } as UniMe),
    ).toBe(true);

    expect(scaleOfCategory('TAF_A' as never)).toBe('IT_30_110');
    expect(scaleOfCategory('CH_CORE' as never)).toBe('CH_1_6');

    expect(
      gradeEntriesOf('IT_30_110', {
        b1: { grade: 28, cum_laude: false, absent: false },
        b2: { grade: null, cum_laude: false, absent: true },
        b3: { grade: null, cum_laude: false, absent: false },
      }),
    ).toEqual([
      { booking_id: 'b1', grade: 28, cum_laude: false },
      { booking_id: 'b2', grade: null, cum_laude: false },
    ]);
    expect(
      gradeEntriesOf('IT_30_110', { b1: { grade: 35, cum_laude: false, absent: false } }),
    ).toBeNull();
    expect(
      gradeEntriesOf('IT_30_110', { b1: { grade: null, cum_laude: false, absent: false } }),
    ).toBeNull();

    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('2026-05-01T09:05:00')).toMatch(/^2026-05-01T09:05$/);

    const now = new Date('2026-06-10T12:00:00Z');
    expect(
      decisionsComplete(
        [
          {
            booking_status: 'cancelled',
            is_passed: true,
            student_decision: 'pending',
            decision_deadline_at: null,
          },
          {
            booking_status: 'graded',
            is_passed: true,
            student_decision: 'accepted',
            decision_deadline_at: null,
          },
          {
            booking_status: 'graded',
            is_passed: true,
            student_decision: 'pending',
            decision_deadline_at: '2026-06-09T12:00:00Z',
          },
        ],
        now,
      ),
    ).toBe(true);
    expect(
      decisionsComplete(
        [
          {
            booking_status: 'graded',
            is_passed: true,
            student_decision: 'pending',
            decision_deadline_at: '2026-06-12T12:00:00Z',
          },
        ],
        now,
      ),
    ).toBe(false);
  });
});

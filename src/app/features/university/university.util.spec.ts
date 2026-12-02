import { describe, expect, it } from 'vitest';
import {
  academicYearOf,
  academicYearOptions,
  blankToNull,
  feedbackOf,
  formatMoney,
  formatNumber,
  gradeBounds,
  gradeLabel,
  intlLocale,
  isAcademicYear,
  isBlockingFee,
  isPassingGrade,
  isPdfFile,
  isValidGrade,
  plagiarismColor,
  plagiarismLevel,
  scaleOfJurisdiction,
  supplementValueLines,
  textOf,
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
  });
});

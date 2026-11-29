import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  attempt,
  authorityFlag,
  authorityOfSurvey,
  canCompile,
  canDownload,
  deadlineColor,
  deadlineSeverity,
  effectiveValue,
  entriesOf,
  exportNeedsConfirmation,
  failureOf,
  fieldElementId,
  fieldLabelKeys,
  findField,
  formatCell,
  formatValue,
  groupPlausibility,
  intlLocale,
  isExportBlocked,
  isMappingEditable,
  isNumericColumn,
  isOverrideValid,
  localToIso,
  parseFilterJson,
  plausibilityAlertType,
  receiptFileError,
  sectionIndexOfField,
  stringifyFilter,
  surveysOf,
  workflowStepIndex,
  workflowStepStatus,
  yearOptions,
} from './statistical-surveys.util';
import { catalog, field, obligation, plausibilityResult, run } from './statistical-surveys.testing';

const problem = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

describe('effectiveValue', () => {
  it('prefers the manual override to the rounded official value', () => {
    expect(effectiveValue({ manual_override_value: 5, rounded_official_value: 9 })).toBe(5);
    expect(effectiveValue({ manual_override_value: 0, rounded_official_value: 9 })).toBe(0);
    expect(effectiveValue({ manual_override_value: null, rounded_official_value: 9 })).toBe(9);
    expect(
      effectiveValue({ manual_override_value: null, rounded_official_value: null }),
    ).toBeNull();
  });
});

describe('formatValue', () => {
  it('formats by unit and shows a dash for a missing value', () => {
    expect(formatValue(null, 'CHF')).toBe('—');
    expect(formatValue(undefined, 'COUNT')).toBe('—');
    expect(formatValue(1234, 'COUNT', 'en')).toContain('1');
    expect(formatValue(1234, 'COUNT', 'en')).toContain('234');
    expect(formatValue(12.345, 'PERCENT', 'en')).toMatch(/12[.,]3 %/);
    expect(formatValue(1500.5, 'CHF', 'de')).toContain('CHF');
    expect(formatValue(2000, 'EUR', 'it')).toContain('€');
    expect(formatValue(7.5, 'FTE', 'en')).toContain('FTE');
    expect(formatValue(40, 'HOURS', 'en')).toContain('40');
    expect(formatValue(3, 'YEARS', 'en')).toContain('3');
    expect(formatValue(3, 'TEXT')).toBe('3');
  });

  it('maps the language to a Swiss locale', () => {
    expect(intlLocale('de')).toBe('de-CH');
    expect(intlLocale('fr')).toBe('fr-CH');
    expect(intlLocale('it')).toBe('it-CH');
    expect(intlLocale('en')).toBe('en-CH');
  });
});

describe('formatCell', () => {
  it('formats the cells of the drill-down by their column type', () => {
    expect(formatCell(null, 'text')).toBe('—');
    expect(formatCell('', 'money')).toBe('—');
    expect(formatCell(1234.5, 'money', 'en')).toMatch(/1.?234[.,]50/);
    expect(formatCell('12.5', 'number', 'en')).toMatch(/12[.,]5/);
    expect(formatCell('abc', 'number')).toBe('abc');
    expect(formatCell('2026-03-31', 'date', 'en')).toContain('2026');
    expect(formatCell('not a date', 'date')).toBe('not a date');
    expect(formatCell({ a: 1 }, 'text')).toBe('{"a":1}');
    expect(formatCell('GL-1', 'text')).toBe('GL-1');
  });

  it('right aligns numbers and money only', () => {
    expect(isNumericColumn('money')).toBe(true);
    expect(isNumericColumn('number')).toBe(true);
    expect(isNumericColumn('text')).toBe(false);
    expect(isNumericColumn('date')).toBe(false);
  });

  it('lists the entries of a free JSON object', () => {
    expect(entriesOf({ account: '3000', years: [2025, 2026], none: null })).toEqual([
      { key: 'account', text: '3000' },
      { key: 'years', text: '2025, 2026' },
      { key: 'none', text: '—' },
    ]);
    expect(entriesOf(null)).toEqual([]);
    expect(entriesOf([1])).toEqual([]);
  });
});

describe('deadlines', () => {
  it('grades the urgency of an obligation', () => {
    const base = { is_overdue: false, status: 'PENDING' as const };
    expect(deadlineSeverity({ ...base, days_to_deadline: 90 })).toBe('ok');
    expect(deadlineSeverity({ ...base, days_to_deadline: 30 })).toBe('warning');
    expect(deadlineSeverity({ ...base, days_to_deadline: 7 })).toBe('critical');
    expect(deadlineSeverity({ ...base, days_to_deadline: -1 })).toBe('overdue');
    expect(deadlineSeverity({ ...base, is_overdue: true, days_to_deadline: 3 })).toBe('overdue');
  });

  it('treats a handed over obligation as done whatever the date', () => {
    expect(deadlineSeverity({ is_overdue: true, status: 'SUBMITTED', days_to_deadline: -40 })).toBe(
      'done',
    );
    expect(
      deadlineSeverity({ is_overdue: false, status: 'ACKNOWLEDGED', days_to_deadline: 2 }),
    ).toBe('done');
  });

  it('colours the severities', () => {
    expect(deadlineColor('overdue')).toBe('red');
    expect(deadlineColor('critical')).toBe('volcano');
    expect(deadlineColor('warning')).toBe('orange');
    expect(deadlineColor('done')).toBe('green');
    expect(deadlineColor('ok')).toBe('default');
  });
});

describe('workflow', () => {
  it('places the warning status on the draft step and flags it', () => {
    expect(workflowStepIndex('PENDING')).toBe(0);
    expect(workflowStepIndex('DRAFT_COMPILED')).toBe(1);
    expect(workflowStepIndex('PLAUSIBILITY_WARNING')).toBe(1);
    expect(workflowStepIndex('VALIDATED')).toBe(2);
    expect(workflowStepIndex('ACKNOWLEDGED')).toBe(4);
    expect(workflowStepStatus('PLAUSIBILITY_WARNING')).toBe('error');
    expect(workflowStepStatus('VALIDATED')).toBe('process');
  });
});

describe('actions', () => {
  it('compiles until the obligation is handed over and downloads once a file exists', () => {
    expect(canCompile(obligation('o-1', { status: 'PENDING' }))).toBe(true);
    expect(canCompile(obligation('o-1', { status: 'PLAUSIBILITY_WARNING' }))).toBe(true);
    expect(canCompile(obligation('o-1', { status: 'SUBMITTED' }))).toBe(false);
    expect(canCompile(obligation('o-1', { status: 'ACKNOWLEDGED' }))).toBe(false);
    expect(canDownload(obligation('o-1', { latest_run: null }))).toBe(false);
    expect(canDownload(obligation('o-1'))).toBe(true);
  });

  it('blocks the export on a failed plausibility and asks to confirm warnings', () => {
    expect(isExportBlocked({ plausibility_status: 'FAILED' })).toBe(true);
    expect(isExportBlocked({ plausibility_status: 'PASSED', export_blocked: true })).toBe(true);
    expect(isExportBlocked({ plausibility_status: 'WARNINGS', export_blocked: false })).toBe(false);
    expect(exportNeedsConfirmation({ plausibility_status: 'WARNINGS' })).toBe(true);
    expect(exportNeedsConfirmation({ plausibility_status: 'PASSED' })).toBe(false);
    expect(plausibilityAlertType('PASSED')).toBe('success');
    expect(plausibilityAlertType('WARNINGS')).toBe('warning');
    expect(plausibilityAlertType('FAILED')).toBe('error');
  });

  it('flags the country of the authority', () => {
    expect(authorityFlag('UST_BFS_CH')).toBe('🇨🇭');
    expect(authorityFlag('ISTAT_IT')).toBe('🇮🇹');
  });
});

describe('plausibility', () => {
  it('groups the checks by severity', () => {
    const groups = groupPlausibility([
      plausibilityResult('A', 'ERROR'),
      plausibilityResult('B', 'WARNING'),
      plausibilityResult('C', 'OK'),
      plausibilityResult('D', 'WARNING'),
    ]);

    expect(groups.errors.map((r) => r.code)).toEqual(['A']);
    expect(groups.warnings.map((r) => r.code)).toEqual(['B', 'D']);
    expect(groups.passed.map((r) => r.code)).toEqual(['C']);
    expect(groupPlausibility(undefined)).toEqual({ errors: [], warnings: [], passed: [] });
  });

  it('finds the section and the field a check points to', () => {
    const current = run('r-1');

    expect(sectionIndexOfField(current, 'WAGES')).toBe(1);
    expect(sectionIndexOfField(current, 'REVENUE')).toBe(0);
    expect(sectionIndexOfField(current, 'UNKNOWN')).toBe(-1);
    expect(findField(current, 'f-wages')?.field_code).toBe('WAGES');
    expect(findField(current, 'nope')).toBeNull();
    expect(findField(null, 'f-wages')).toBeNull();
    expect(fieldLabelKeys(current).get('WAGES')).toBe('STATSURVEY.FIELD.WAGES');
  });

  it('builds a safe element id for the jump links', () => {
    expect(fieldElementId('REVENUE')).toBe('ss-field-REVENUE');
    expect(fieldElementId('A.B c')).toBe('ss-field-A-B-c');
  });
});

describe('manual override', () => {
  it('needs a value and a reason', () => {
    expect(isOverrideValid({ value: 10, reason: 'Audited figure' })).toBe(true);
    expect(isOverrideValid({ value: 0, reason: 'Zero confirmed' })).toBe(true);
    expect(isOverrideValid({ value: 10, reason: '   ' })).toBe(false);
    expect(isOverrideValid({ value: null, reason: 'Reason' })).toBe(false);
    expect(isOverrideValid({ value: Number.NaN, reason: 'Reason' })).toBe(false);
  });
});

describe('receipt file', () => {
  it('accepts pdf, xml, png and jpg up to 5 MB', () => {
    expect(receiptFileError({ name: 'receipt.PDF', size: 1000 })).toBeNull();
    expect(receiptFileError({ name: 'receipt.xml', size: 1000 })).toBeNull();
    expect(receiptFileError({ name: 'scan.jpeg', size: 5 * 1024 * 1024 })).toBeNull();
    expect(receiptFileError({ name: 'scan.png', size: 5 * 1024 * 1024 + 1 })).toBe('size');
    expect(receiptFileError({ name: 'macro.exe', size: 10 })).toBe('type');
    expect(receiptFileError({ name: 'noextension', size: 10 })).toBe('type');
  });
});

describe('failureOf and attempt', () => {
  it('reads the detail of a problem, then the message, the first field error and the title', () => {
    expect(failureOf(problem(422, { detail: 'Blocked by plausibility', title: 'T' })).message).toBe(
      'Blocked by plausibility',
    );
    expect(failureOf(problem(422, { message: 'Old style' })).message).toBe('Old style');
    expect(
      failureOf(problem(422, { errors: { protocol_receipt_number: ['Required'] } })).message,
    ).toBe('Required');
    expect(failureOf(problem(500, { title: 'Server error' })).message).toBe('Server error');
    expect(failureOf(problem(500, { code: 'locked', detail: 'x' })).code).toBe('locked');
    expect(failureOf(new Error('boom'))).toEqual({ ok: false, code: null, message: null });
  });

  it('returns the outcome of a write instead of throwing', async () => {
    expect(await attempt(() => Promise.resolve())).toEqual({ ok: true, code: null, message: null });
    const failed = await attempt(() => Promise.reject(problem(422, { detail: 'No' })));
    expect(failed).toEqual({ ok: false, code: null, message: 'No' });
  });
});

describe('catalog helpers', () => {
  it('lists the surveys of an authority and finds the owner of a survey', () => {
    const current = catalog();

    expect(surveysOf(current, 'UST_BFS_CH').map((s) => s.survey_code)).toEqual(['BESTA', 'WS']);
    expect(surveysOf(current, null)).toHaveLength(3);
    expect(surveysOf(null, null)).toEqual([]);
    expect(authorityOfSurvey(current, 'ISTAT_SCI_PMI')).toBe('ISTAT_IT');
    expect(authorityOfSurvey(null, 'WS')).toBeNull();
  });

  it('offers the years around today', () => {
    expect(yearOptions(new Date(2026, 5, 1))).toEqual([2027, 2026, 2025, 2024]);
  });
});

describe('mapping rules', () => {
  it('keeps the system defaults read-only', () => {
    expect(isMappingEditable({ is_system_default: true })).toBe(false);
    expect(isMappingEditable({ is_system_default: false })).toBe(true);
  });

  it('parses the filter criteria as a JSON object', () => {
    expect(parseFilterJson('')).toEqual({ ok: true, value: {} });
    expect(parseFilterJson('  {"account_prefix": "3"} ')).toEqual({
      ok: true,
      value: { account_prefix: '3' },
    });
    expect(parseFilterJson('[1,2]')).toEqual({ ok: false });
    expect(parseFilterJson('"text"')).toEqual({ ok: false });
    expect(parseFilterJson('{broken')).toEqual({ ok: false });
  });

  it('writes the filter criteria back as readable JSON', () => {
    expect(stringifyFilter({})).toBe('');
    expect(stringifyFilter(null)).toBe('');
    expect(JSON.parse(stringifyFilter({ a: 1 }))).toEqual({ a: 1 });
  });
});

describe('dates', () => {
  it('converts a datetime-local value to an ISO instant', () => {
    expect(localToIso('')).toBeNull();
    expect(localToIso('garbage')).toBeNull();
    expect(localToIso('2027-03-01T10:30')).toMatch(/^2027-03-01T|2027-02-28T/);
  });

  it('keeps the field fixture consistent', () => {
    expect(field('f-1', 'REVENUE').has_drilldown).toBe(true);
  });
});

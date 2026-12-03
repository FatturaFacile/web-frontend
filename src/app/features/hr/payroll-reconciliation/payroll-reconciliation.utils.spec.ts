import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { ANOMALY_CODES } from './payroll-reconciliation.models';
import {
  anomalyKey,
  defaultExportFilename,
  defaultJurisdiction,
  detailEntries,
  exportFormatKey,
  filenameFromDisposition,
  HOURS_COLUMNS,
  hoursOf,
  jurisdictionKey,
  lockIssue,
  periodDate,
  periodOf,
  previousMonth,
  problemInfo,
  severityColor,
  severityKey,
} from './payroll-reconciliation.utils';
import { anomalyFixture, hoursFixture } from './payroll-reconciliation.fixtures';

describe('keys of values', () => {
  it('builds the anomaly key from the code', () => {
    expect(anomalyKey('missing_clock_out')).toBe('HCM_RECON.ANOMALY_MISSING_CLOCK_OUT');
    expect(anomalyKey('weekly_48h_average_exceeded')).toBe('HCM_RECON.ANOMALY_WEEKLY_48H_AVERAGE_EXCEEDED');
    expect(ANOMALY_CODES).toHaveLength(17);
  });

  it('maps severity and export format', () => {
    expect(severityKey('blocking')).toBe('HCM_RECON.SEVERITY_BLOCKING');
    expect(severityKey('warning')).toBe('HCM_RECON.SEVERITY_WARNING');
    expect(severityColor('blocking')).toBe('error');
    expect(severityColor('warning')).toBe('warning');
    expect(exportFormatKey('swissdec_elm')).toBe('HCM_RECON.EXPORT_SWISSDEC_ELM');
    expect(jurisdictionKey('all')).toBe('HCM_RECON.EXPORT_ALL');
    expect(jurisdictionKey('CH')).toBeNull();
  });
});

describe('export defaults', () => {
  it('defaults to IT for the LUL files and CH for Swissdec, as the API does', () => {
    expect(defaultJurisdiction('lul_csv')).toBe('IT');
    expect(defaultJurisdiction('lul_json')).toBe('IT');
    expect(defaultJurisdiction('lul_xml')).toBe('IT');
    expect(defaultJurisdiction('swissdec_elm')).toBe('CH');
  });

  it('names a file like the API when the response has no Content-Disposition', () => {
    expect(defaultExportFilename('lul_csv', 2026, 3)).toBe('lul_attendance_2026-03.csv');
    expect(defaultExportFilename('lul_json', 2026, 10)).toBe('lul_attendance_2026-10.json');
    expect(defaultExportFilename('lul_xml', 2026, 10)).toBe('lul_attendance_2026-10.xml');
    expect(defaultExportFilename('swissdec_elm', 2026, 10)).toBe('swissdec_elm_attendance_2026-10.xml');
  });

  it('reads the file name of a Content-Disposition header', () => {
    expect(filenameFromDisposition('attachment; filename="lul_attendance_2026-10.csv"')).toBe(
      'lul_attendance_2026-10.csv',
    );
    expect(filenameFromDisposition('attachment; filename=plain.xml')).toBe('plain.xml');
    expect(filenameFromDisposition("attachment; filename*=UTF-8''a%20b.csv")).toBe('a b.csv');
    expect(filenameFromDisposition(null)).toBeNull();
    expect(filenameFromDisposition('inline')).toBeNull();
  });
});

describe('periods', () => {
  it('goes to the previous calendar month, over the year boundary too', () => {
    expect(previousMonth(new Date(2026, 10, 6))).toEqual({ year: 2026, month: 10 });
    expect(previousMonth(new Date(2026, 0, 15))).toEqual({ year: 2025, month: 12 });
  });

  it('converts between a month picker date and year and month', () => {
    expect(periodOf(new Date(2026, 9, 15))).toEqual({ year: 2026, month: 10 });
    expect(periodDate(2026, 10)).toEqual(new Date(2026, 9, 1));
  });
});

describe('lockIssue', () => {
  it('needs nothing when there is no blocking anomaly', () => {
    expect(lockIssue(false, false, '')).toBeNull();
  });

  it('needs the acknowledgement first, then a reason of at least 10 characters', () => {
    expect(lockIssue(true, false, 'long enough reason')).toBe('acknowledge');
    expect(lockIssue(true, true, '')).toBe('reason');
    expect(lockIssue(true, true, 'too short')).toBe('reason');
    expect(lockIssue(true, true, '          x')).toBe('reason');
    expect(lockIssue(true, true, '1234567890')).toBeNull();
  });
});

describe('problemInfo', () => {
  it('reads the detail of problem details, the first validation error or the message', () => {
    expect(problemInfo(new HttpErrorResponse({ status: 409, error: { detail: 'Already locked' } }))).toEqual({
      status: 409,
      detail: 'Already locked',
    });
    expect(
      problemInfo(
        new HttpErrorResponse({ status: 422, error: { message: 'Invalid', errors: { override_reason: ['Too short'] } } }),
      ),
    ).toEqual({ status: 422, detail: 'Too short' });
    expect(problemInfo(new HttpErrorResponse({ status: 500, error: { message: 'Boom' } }))).toEqual({
      status: 500,
      detail: 'Boom',
    });
  });

  it('gives status 0 and no detail for anything that is not an HTTP error', () => {
    expect(problemInfo(new Error('x'))).toEqual({ status: 0, detail: null });
    expect(problemInfo(new HttpErrorResponse({ status: 500, error: null }))).toEqual({ status: 500, detail: null });
  });
});

describe('hours', () => {
  it('reads the decimal-hours figure of a column and falls to 0.00', () => {
    const hours = hoursFixture({ worked_hours: '7.50' });

    expect(hoursOf(hours, 'worked_hours')).toBe('7.50');
    expect(hoursOf({ ...hours, night_hours: undefined } as never, 'night_hours')).toBe('0.00');
    expect(HOURS_COLUMNS.map((c) => c.key)).toContain('balance_hours');
    expect(HOURS_COLUMNS).toHaveLength(14);
  });
});

describe('detailEntries', () => {
  it('keeps the known keys with a translation key, drops ids and codes, joins arrays and drops empty values', () => {
    const entries = detailEntries(
      anomalyFixture({
        details: { at: '08:00', reason: 'clock_in_without_clock_out', request_id: 'r1', dates: ['2026-10-01', '2026-10-02'], rule: '', minutes: 0 },
      }),
    );

    expect(entries).toEqual([
      { labelKey: 'HCM_WIZ.DETAIL_AT', value: '08:00' },
      { labelKey: 'HCM_WIZ.DETAIL_DATES', value: '2026-10-01, 2026-10-02' },
      { labelKey: 'HCM_WIZ.DETAIL_MINUTES', value: '0' },
    ]);
  });

  it('handles an anomaly without details', () => {
    expect(detailEntries({ details: undefined as never })).toEqual([]);
  });
});

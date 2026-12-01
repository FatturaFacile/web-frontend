import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { AttendanceGeofenceSite } from '@core';
import {
  anomalyKey,
  anomalyParams,
  asList,
  auditRangeError,
  checkGeofence,
  codeMessage,
  contextParams,
  correctionTimestamp,
  currentMonth,
  distanceMeters,
  enumKey,
  errorCodeOf,
  errorMessage,
  validationMessageOf,
  formatClock,
  formatMinutes,
  formatSignedMinutes,
  formatTimer,
  geofenceBadge,
  hoursToMinutes,
  inclusiveDays,
  minutesToHours,
  monthEnd,
  monthStart,
  openIntervalSeconds,
  overtimeMinutesOf,
  punchSegments,
  punchTimeline,
  shiftMonth,
  teleworkFill,
  teleworkTone,
  waiverRequirementsMet,
  workedSeconds,
} from './attendance.util';

const site: AttendanceGeofenceSite = {
  id: 's-1',
  name: 'HQ Lugano',
  code: 'LUG',
  address: null,
  country_code: 'CH',
  latitude: 46.0037,
  longitude: 8.9511,
  radius_meters: 150,
  allowed_wifi_ssids: [],
  has_kiosk_token: false,
  kiosk_token_issued_at: null,
  is_active: true,
};

function refusal(body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status: 422, error: body });
}

describe('minutes and timer formatting', () => {
  it('formats minutes as h:mm, also above a day and below zero', () => {
    expect(formatMinutes(0)).toBe('0:00');
    expect(formatMinutes(485)).toBe('8:05');
    expect(formatMinutes(2400)).toBe('40:00');
    expect(formatMinutes(-75)).toBe('-1:15');
  });

  it('signs the deltas and leaves zero without a sign', () => {
    expect(formatSignedMinutes(30)).toBe('+0:30');
    expect(formatSignedMinutes(-45)).toBe('-0:45');
    expect(formatSignedMinutes(0)).toBe('0:00');
  });

  it('formats the live timer with two digits per part', () => {
    expect(formatTimer(0)).toBe('00:00:00');
    expect(formatTimer(3_725)).toBe('01:02:05');
    expect(formatTimer(-4)).toBe('00:00:00');
  });

  it('converts between hours typed by a person and minutes', () => {
    expect(hoursToMinutes(7.5)).toBe(450);
    expect(hoursToMinutes(40)).toBe(2400);
    expect(minutesToHours(450)).toBe(7.5);
    expect(minutesToHours(2500)).toBe(41.67);
  });
});

describe('punch timeline', () => {
  const events = [
    { event_type: 'clock_in' as const, occurred_at: '2026-03-02T07:30:00Z' },
    { event_type: 'break_start' as const, occurred_at: '2026-03-02T11:30:00Z' },
    { event_type: 'break_end' as const, occurred_at: '2026-03-02T12:30:00Z' },
    { event_type: 'clock_out' as const, occurred_at: '2026-03-02T16:30:00Z' },
  ];

  it('shows the times in the time zone of the establishment', () => {
    expect(formatClock('2026-03-02T07:30:00Z', 'Europe/Zurich')).toBe('08:30');
    expect(formatClock('2026-07-02T07:30:00Z', 'Europe/Zurich')).toBe('09:30');
  });

  it('builds the intervals of work around the break', () => {
    expect(punchTimeline(events, 'Europe/Zurich')).toBe('08:30 → 12:30 | 13:30 → 17:30');
  });

  it('orders the punches before it builds the intervals', () => {
    expect(punchTimeline([...events].reverse(), 'Europe/Zurich')).toBe(
      '08:30 → 12:30 | 13:30 → 17:30',
    );
  });

  it('leaves an open interval without an end', () => {
    expect(punchSegments(events.slice(0, 3), 'Europe/Zurich')).toEqual([
      { start: '08:30', end: '12:30' },
      { start: '13:30', end: null },
    ]);
    expect(punchTimeline(events.slice(0, 1), 'Europe/Rome')).toBe('08:30 → …');
  });

  it('ignores a clock out without a clock in and the simplified entries', () => {
    expect(punchTimeline([events[3]], 'Europe/Zurich')).toBe('');
    expect(
      punchTimeline(
        [{ event_type: 'simplified_daily_entry', occurred_at: '2026-03-02T07:00:00Z' }],
        'Europe/Zurich',
      ),
    ).toBe('');
  });
});

describe('geofence pre-check', () => {
  it('measures the distance between two positions', () => {
    expect(distanceMeters(site, site)).toBe(0);
    // One thousandth of a degree of latitude is about 111 metres.
    const north = { latitude: site.latitude + 0.001, longitude: site.longitude };
    expect(distanceMeters(site, north)).toBeGreaterThan(105);
    expect(distanceMeters(site, north)).toBeLessThan(117);
  });

  it('is inside within the radius of the nearest site', () => {
    const check = checkGeofence({ latitude: site.latitude + 0.0005, longitude: site.longitude }, [
      site,
    ]);

    expect(check.state).toBe('inside');
    expect(check.site?.code).toBe('LUG');
    expect(check.distance_meters).toBeLessThanOrEqual(150);
  });

  it('is outside beyond the radius and names the nearest site', () => {
    const far: AttendanceGeofenceSite = {
      ...site,
      id: 's-2',
      code: 'ZRH',
      latitude: 47.37,
      longitude: 8.54,
    };
    const check = checkGeofence({ latitude: site.latitude + 0.01, longitude: site.longitude }, [
      far,
      site,
    ]);

    expect(check.state).toBe('outside');
    expect(check.site?.code).toBe('LUG');
  });

  it('skips inactive sites and reports when there is nothing to check against', () => {
    expect(checkGeofence(site, [{ ...site, is_active: false }])).toEqual({
      state: 'no_sites',
      site: null,
      distance_meters: null,
    });
    expect(checkGeofence(site, []).state).toBe('no_sites');
  });

  it('turns the answer of the API into a badge', () => {
    expect(geofenceBadge(null)).toBe('unknown');
    expect(geofenceBadge({ is_within_geofence: true, wifi_ssid_matched: null })).toBe('inside');
    expect(geofenceBadge({ is_within_geofence: false, wifi_ssid_matched: null })).toBe('outside');
    expect(geofenceBadge({ is_within_geofence: false, wifi_ssid_matched: true })).toBe('wifi');
    expect(geofenceBadge({ is_within_geofence: null, wifi_ssid_matched: null })).toBe('unknown');
  });
});

describe('live timer', () => {
  const started = Date.parse('2026-03-02T08:00:00Z');

  it('adds the open interval to the closed minutes while the employee works', () => {
    const status = {
      state: 'working' as const,
      current_interval_started_at: '2026-03-02T08:00:00Z',
      closed_worked_minutes: 120,
    };

    expect(workedSeconds(status, started + 90_000, 0)).toBe(120 * 60 + 90);
  });

  it('measures against the server clock when the device clock is off', () => {
    const status = {
      state: 'working' as const,
      current_interval_started_at: '2026-03-02T08:00:00Z',
      closed_worked_minutes: 0,
    };

    // The device runs 10 minutes ahead of the server.
    expect(workedSeconds(status, started + 600_000 + 60_000, -600_000)).toBe(60);
  });

  it('stops the worked time during the break but still measures the break', () => {
    const status = {
      state: 'on_break' as const,
      current_interval_started_at: '2026-03-02T12:00:00Z',
      closed_worked_minutes: 240,
    };
    const now = Date.parse('2026-03-02T12:20:00Z');

    expect(workedSeconds(status, now, 0)).toBe(240 * 60);
    expect(openIntervalSeconds(status, now, 0)).toBe(20 * 60);
  });

  it('is zero when clocked out', () => {
    expect(
      openIntervalSeconds({ state: 'clocked_out', current_interval_started_at: null }, started, 0),
    ).toBe(0);
  });
});

describe('telework quota', () => {
  const quota = { maximum_percentage: 25, warning_percentage: 20 };

  it('colours the bar normal, warning and exceeded', () => {
    expect(teleworkTone({ ...quota, percentage: 10 })).toBe('normal');
    expect(teleworkTone({ ...quota, percentage: 20 })).toBe('warning');
    expect(teleworkTone({ ...quota, percentage: 25 })).toBe('warning');
    expect(teleworkTone({ ...quota, percentage: 25.5 })).toBe('exceeded');
  });

  it('scales the bar from zero to the maximum of the quota', () => {
    expect(teleworkFill({ maximum_percentage: 25, percentage: 0 })).toBe(0);
    expect(teleworkFill({ maximum_percentage: 25, percentage: 12.5 })).toBe(50);
    expect(teleworkFill({ maximum_percentage: 25, percentage: 30 })).toBe(100);
    expect(teleworkFill({ maximum_percentage: 0, percentage: 5 })).toBe(100);
  });
});

describe('anomalies and refusals', () => {
  it('turns the parameters of an anomaly into placeholder values with minutes as h:mm', () => {
    expect(
      anomalyParams({
        params: {
          worked_minutes: 450,
          required_minutes: 30,
          recorded_minutes: 15,
          percentage: 24.5,
        },
      }),
    ).toEqual({
      worked_minutes: '7:30',
      required_minutes: '0:30',
      recorded_minutes: '0:15',
      percentage: 24.5,
    });
  });

  it('reads an empty PHP array as no parameters and never passes null on', () => {
    expect(anomalyParams({ params: [] })).toEqual({});
    expect(anomalyParams({ params: { site: null, flag: true } })).toEqual({
      site: '',
      flag: 'true',
    });
  });

  it('builds the dictionary keys', () => {
    expect(anomalyKey('MISSING_CLOCK_OUT')).toBe('ATTENDANCE.ANOMALY_MISSING_CLOCK_OUT');
    expect(enumKey('WORK_MODE', 'on_site_office')).toBe('ATTENDANCE.ENUM.WORK_MODE.on_site_office');
  });

  it('keeps only the scalar values of a context', () => {
    expect(contextParams({ count: 2, dates: ['2026-03-02'], work_date: '2026-03-02' })).toEqual({
      count: 2,
      work_date: '2026-03-02',
    });
    expect(contextParams([])).toEqual({});
    expect(contextParams(undefined)).toEqual({});
  });

  it('reads the code of a problem details body', () => {
    expect(
      errorCodeOf(refusal({ code: 'period_closed', context: { work_date: '2026-03-02' } })),
    ).toBe('period_closed');
    expect(errorCodeOf(refusal('plain text'))).toBeNull();
    expect(errorCodeOf(new Error('offline'))).toBeNull();
  });

  it('shows the entry of the dictionary with the context of the refusal', () => {
    const translate = (key: string, params?: Record<string, string | number>): string =>
      key === 'ATTENDANCE.ERR.period_closed' ? `closed ${params?.['work_date']}` : key;

    expect(
      errorMessage(
        refusal({ code: 'period_closed', context: { work_date: '2026-03-02' } }),
        translate,
      ),
    ).toBe('closed 2026-03-02');
  });

  it('shows the regime of a refusal by its label, not by the value of the enum', () => {
    const translate = (key: string, params?: Record<string, string | number>): string =>
      key === 'ATTENDANCE.ERR.punches_not_allowed'
        ? `no punches for ${params?.['regime']}`
        : key === 'ATTENDANCE.ENUM.SECO_REGIME.simplified_art_73b'
          ? 'Art. 73b'
          : key;

    expect(
      errorMessage(
        refusal({ code: 'punches_not_allowed', context: { regime: 'simplified_art_73b' } }),
        translate,
      ),
    ).toBe('no punches for Art. 73b');
  });

  it('shows the validation message of the API when no code explains the refusal', () => {
    const translate = (key: string): string => key;

    expect(
      errorMessage(
        refusal({ message: 'x', errors: { code: ['The code has already been taken.'] } }),
        translate,
      ),
    ).toBe('The code has already been taken.');
    expect(errorMessage(refusal({ errors: {} }), translate)).toBe('ATTENDANCE.ERR.generic');
  });

  it('falls back to the generic text for an unknown code and for a failure without a code', () => {
    const translate = (key: string): string => (key === 'ATTENDANCE.ERR.generic' ? 'generic' : key);

    expect(errorMessage(refusal({ code: 'something_new' }), translate)).toBe('generic');
    expect(errorMessage(new Error('offline'), translate)).toBe('generic');
    expect(codeMessage(null, undefined, translate)).toBe('generic');
  });
});

describe('validation answers', () => {
  it('reads the first message of the first field', () => {
    expect(validationMessageOf(refusal({ errors: { a: [], b: ['Second'] } }))).toBe('Second');
    expect(validationMessageOf(refusal({ errors: null }))).toBeNull();
    expect(validationMessageOf(new Error('offline'))).toBeNull();
  });
});

describe('months and dates', () => {
  it('builds the first and the last day of a month', () => {
    expect(monthStart(2026, 3)).toBe('2026-03-01');
    expect(monthEnd(2026, 2)).toBe('2026-02-28');
    expect(monthEnd(2028, 2)).toBe('2028-02-29');
    expect(monthEnd(2026, 12)).toBe('2026-12-31');
  });

  it('moves across the turn of the year', () => {
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 6, 1)).toEqual({ year: 2026, month: 7 });
  });

  it('reads the current month in the time zone of the establishment', () => {
    const lateNewYearsEve = new Date('2026-12-31T23:30:00Z');

    expect(currentMonth('Europe/Zurich', lateNewYearsEve)).toEqual({ year: 2027, month: 1 });
    expect(currentMonth('UTC', lateNewYearsEve)).toEqual({ year: 2026, month: 12 });
  });

  it('builds the local wall clock of a correction without an offset', () => {
    expect(correctionTimestamp('2026-03-02', '17:30')).toBe('2026-03-02T17:30');
    expect(correctionTimestamp('2026-03-02', '17:30:00')).toBe('2026-03-02T17:30');
  });

  it('counts the days of a range, both ends included', () => {
    expect(inclusiveDays('2026-01-01', '2026-01-01')).toBe(1);
    expect(inclusiveDays('2026-01-01', '2026-12-31')).toBe(365);
  });

  it('validates the range of the audit export like the API does', () => {
    expect(auditRangeError('2026-01-01', '2026-01-31')).toBeNull();
    expect(auditRangeError('2026-01-31', '2026-01-01')).toBe('ATTENDANCE.ERR.range_invalid');
    expect(auditRangeError('', '2026-01-01')).toBe('ATTENDANCE.ERR.range_invalid');
    expect(auditRangeError('2026-01-01', '2027-01-02')).toBe('ATTENDANCE.ERR.range_too_long');
    expect(auditRangeError('2026-01-01', '2027-01-01')).toBeNull();
  });
});

describe('profile rules and helpers', () => {
  it('needs more than CHF 120,000 and a signed waiver for art. 73a', () => {
    expect(waiverRequirementsMet(120_001, true)).toBe(true);
    expect(waiverRequirementsMet(120_000, true)).toBe(false);
    expect(waiverRequirementsMet(150_000, false)).toBe(false);
    expect(waiverRequirementsMet(null, true)).toBe(false);
  });

  it('shows the Swiss overtime as the sum of both kinds and the Italian one as a single figure', () => {
    const base = {
      swiss_ueberstunden_minutes: 30,
      swiss_ueberzeit_minutes: 45,
      italian_overtime_minutes: 60,
    };

    expect(overtimeMinutesOf({ ...base, jurisdiction: 'CH' })).toBe(75);
    expect(overtimeMinutesOf({ ...base, jurisdiction: 'IT' })).toBe(60);
    expect(overtimeMinutesOf(null)).toBe(0);
  });

  it('reads a list and an object keyed by id the same way', () => {
    expect(asList([1, 2])).toEqual([1, 2]);
    expect(asList({ a: 1, b: 2 })).toEqual([1, 2]);
    expect(asList(null)).toEqual([]);
  });
});

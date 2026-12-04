import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  activeFilters,
  addDays,
  blockGeometry,
  bookingUrl,
  clockToMinutes,
  closedSegments,
  dateOf,
  dateTimeLabel,
  dayHoursValid,
  daysFrom,
  DEFAULT_SLOT_RULES,
  defaultWeeklyHours,
  durationLabel,
  enumKey,
  estimateParts,
  graceSeverity,
  gracePercent,
  hourMarks,
  isEditableStatus,
  isoDate,
  liabilityColor,
  minutesOfDay,
  minutesToClock,
  normalizePlate,
  nowOffset,
  problemOf,
  progressStatus,
  severityColor,
  slotRulesValid,
  statusColor,
  statusOf,
  svgToDataUri,
  timelineRange,
  timeOf,
  weekdayKey,
  weeklyHoursValid,
  weekStartOf,
} from './dock-scheduling.util';

describe('grace period severity (D.Lgs. 286/2005, 90 minutes)', () => {
  it('is green below 60 minutes', () => {
    expect(graceSeverity(0)).toBe('ok');
    expect(graceSeverity(59)).toBe('ok');
  });

  it('turns to warning from 60 up to 84 minutes', () => {
    expect(graceSeverity(60)).toBe('warning');
    expect(graceSeverity(84)).toBe('warning');
  });

  it('is critical from 85 minutes on', () => {
    expect(graceSeverity(85)).toBe('critical');
    expect(graceSeverity(240)).toBe('critical');
  });

  it('honours thresholds sent by the API', () => {
    expect(graceSeverity(30, { warning: 20, critical: 40 })).toBe('warning');
    expect(graceSeverity(40, { warning: 20, critical: 40 })).toBe('critical');
  });

  it('turns the share of the grace period into a bar percentage kept between 0 and 100', () => {
    expect(gracePercent(45, 90)).toBe(50);
    expect(gracePercent(200, 90)).toBe(100);
    expect(gracePercent(-5, 90)).toBe(0);
    expect(gracePercent(10, 0)).toBe(100);
  });

  it('maps the severity to the progress status and the stroke colour', () => {
    expect(progressStatus('ok')).toBe('success');
    expect(progressStatus('warning')).toBe('normal');
    expect(progressStatus('critical')).toBe('exception');
    expect(
      new Set([severityColor('ok'), severityColor('warning'), severityColor('critical')]).size,
    ).toBe(3);
  });
});

describe('slot estimate formula', () => {
  it('is 15 minutes plus 2 per pallet, rounded up to the 15 minute grid, by default', () => {
    const parts = estimateParts(null, 10);
    expect(parts.base).toBe(15);
    expect(parts.pallets).toBe(20);
    expect(parts.raw).toBe(35);
    expect(parts.duration).toBe(45);
  });

  it('adds the parcels and keeps the duration inside the minimum and maximum of the dock', () => {
    const rules = {
      ...DEFAULT_SLOT_RULES,
      minutes_per_parcel: 1,
      min_slot_minutes: 30,
      max_slot_minutes: 60,
    };
    expect(estimateParts(rules, 0, 0).duration).toBe(30);
    expect(estimateParts(rules, 100, 100).duration).toBe(60);
    expect(estimateParts(rules, 5, 10).raw).toBe(35);
  });

  it('ignores negative counts', () => {
    expect(estimateParts(null, -4, -2).raw).toBe(15);
  });
});

describe('dates and clock', () => {
  it('formats local dates without shifting the day', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02');
  });

  it('finds the monday of a week and the days after it', () => {
    expect(weekStartOf('2026-06-10')).toBe('2026-06-08');
    expect(weekStartOf('2026-06-14')).toBe('2026-06-08');
    expect(daysFrom('2026-06-08', 3)).toEqual(['2026-06-08', '2026-06-09', '2026-06-10']);
  });

  it('numbers the weekdays from 1 (monday) to 7 (sunday)', () => {
    expect(weekdayKey('2026-06-08')).toBe('1');
    expect(weekdayKey('2026-06-14')).toBe('7');
  });

  it('reads the wall clock of an ISO string as written', () => {
    expect(minutesOfDay('2026-06-10T09:30:00+02:00')).toBe(570);
    expect(timeOf('2026-06-10T09:30:00+02:00')).toBe('09:30');
    expect(timeOf(null)).toBe('');
    expect(dateOf('2026-06-10T09:30:00+02:00')).toBe('2026-06-10');
    expect(dateTimeLabel('2026-06-10T09:30:15+02:00')).toBe('2026-06-10 09:30:15');
    expect(dateTimeLabel(undefined)).toBe('');
  });

  it('converts clock strings and minutes both ways', () => {
    expect(clockToMinutes('07:45')).toBe(465);
    expect(minutesToClock(465)).toBe('07:45');
    expect(minutesToClock(5000)).toBe('24:00');
  });

  it('writes a duration in hours and minutes', () => {
    expect(durationLabel(45)).toBe('45m');
    expect(durationLabel(60)).toBe('1h');
    expect(durationLabel(85)).toBe('1h 25m');
  });
});

describe('timeline geometry', () => {
  const windows = [
    { start: '2026-06-10T07:30:00+02:00', end: '2026-06-10T12:00:00+02:00' },
    { start: '2026-06-10T13:00:00+02:00', end: '2026-06-10T17:30:00+02:00' },
  ];

  it('spans the opening windows widened to full hours', () => {
    expect(timelineRange(windows)).toEqual({ startMinute: 7 * 60, endMinute: 18 * 60 });
    expect(timelineRange([])).toEqual({ startMinute: 7 * 60, endMinute: 19 * 60 });
  });

  it('lists the hours of the header', () => {
    expect(hourMarks({ startMinute: 420, endMinute: 600 })).toEqual(['07:00', '08:00', '09:00']);
  });

  it('places a block as a percentage of the row', () => {
    const range = { startMinute: 480, endMinute: 1080 };
    const geometry = blockGeometry('2026-06-10T09:00:00+02:00', '2026-06-10T10:00:00+02:00', range);
    expect(geometry.left).toBeCloseTo(10);
    expect(geometry.width).toBeCloseTo(10);
  });

  it('clips a block that starts before the range and keeps a minimum width', () => {
    const range = { startMinute: 480, endMinute: 1080 };
    expect(
      blockGeometry('2026-06-10T06:00:00+02:00', '2026-06-10T09:00:00+02:00', range).left,
    ).toBe(0);
    expect(
      blockGeometry('2026-06-10T09:00:00+02:00', '2026-06-10T09:01:00+02:00', range).width,
    ).toBeGreaterThanOrEqual(1.5);
  });

  it('shades the break and the hours outside the windows', () => {
    const range = timelineRange(windows);
    const segments = closedSegments(windows, range);
    expect(segments).toHaveLength(3);
    expect(segments[0].left).toBe(0);
    const total = segments.reduce((sum, segment) => sum + segment.width, 0);
    expect(total).toBeCloseTo(((30 + 60 + 30) / (11 * 60)) * 100, 1);
  });

  it('places the now marker only inside the range', () => {
    const range = { startMinute: 480, endMinute: 1080 };
    expect(nowOffset('2026-06-10T13:00', range)).toBeCloseTo(50);
    expect(nowOffset('2026-06-10T07:00', range)).toBeNull();
  });
});

describe('dock configuration validation', () => {
  it('accepts the default week and a closed day', () => {
    const week = defaultWeeklyHours();
    expect(weeklyHoursValid(week)).toBe(true);
    expect(week['6']).toBeNull();
    expect(dayHoursValid(null)).toBe(true);
  });

  it('rejects a day that closes before it opens', () => {
    expect(dayHoursValid({ open: '18:00', close: '07:00', breaks: [] })).toBe(false);
  });

  it('rejects breaks outside the hours or overlapping each other', () => {
    expect(
      dayHoursValid({ open: '07:00', close: '18:00', breaks: [{ start: '06:00', end: '07:30' }] }),
    ).toBe(false);
    expect(
      dayHoursValid({
        open: '07:00',
        close: '18:00',
        breaks: [
          { start: '12:00', end: '13:00' },
          { start: '12:30', end: '13:30' },
        ],
      }),
    ).toBe(false);
    expect(
      dayHoursValid({ open: '07:00', close: '18:00', breaks: [{ start: '12:00', end: '12:00' }] }),
    ).toBe(false);
  });

  it('requires a maximum slot length not below the minimum and a positive grid', () => {
    expect(slotRulesValid(DEFAULT_SLOT_RULES)).toBe(true);
    expect(slotRulesValid({ ...DEFAULT_SLOT_RULES, max_slot_minutes: 10 })).toBe(false);
    expect(slotRulesValid({ ...DEFAULT_SLOT_RULES, grid_minutes: 0 })).toBe(false);
  });
});

describe('colours and flags', () => {
  it('gives every status and liability a colour', () => {
    expect(statusColor('completed')).toBe('green');
    expect(statusColor('no_show')).toBe('red');
    expect(liabilityColor('facility_delay_demurrage_risk')).toBe('red');
    expect(liabilityColor('carrier_late_arrival_excluded')).toBe('blue');
  });

  it('lets only the pending and confirmed appointments be moved', () => {
    expect(isEditableStatus('pending_carrier')).toBe(true);
    expect(isEditableStatus('confirmed')).toBe(true);
    expect(isEditableStatus('loading_unloading')).toBe(false);
  });
});

describe('misc helpers', () => {
  it('reads the RFC 7807 body of a refusal', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: {
        code: 'slot_unavailable',
        message: 'Taken',
        errors: { scheduled_start_at: ['Busy'] },
      },
    });
    expect(problemOf(error)).toEqual({
      code: 'slot_unavailable',
      detail: 'Taken',
      fields: ['scheduled_start_at'],
    });
    expect(statusOf(error)).toBe(409);
    expect(problemOf(new Error('x'))).toEqual({ code: null, detail: null, fields: [] });
    expect(statusOf(new Error('x'))).toBe(0);
  });

  it('falls back to the first field error as the text', () => {
    const error = new HttpErrorResponse({ status: 422, error: { errors: { code: ['Required'] } } });
    expect(problemOf(error).detail).toBe('Required');
  });

  it('builds the absolute booking link and drops empty filters', () => {
    expect(bookingUrl('https://erp.test/', '/public/dock-booking/abc')).toBe(
      'https://erp.test/public/dock-booking/abc',
    );
    expect(bookingUrl('https://erp.test', 'public/dock-booking/abc')).toBe(
      'https://erp.test/public/dock-booking/abc',
    );
    expect(activeFilters({ a: '', b: undefined, c: null, d: 'x', e: 0 })).toEqual({ d: 'x', e: 0 });
  });

  it('normalises plates and builds enumeration keys', () => {
    expect(normalizePlate(' ab-123 cd ')).toBe('AB123CD');
    expect(enumKey('STATUS', 'confirmed')).toBe('DOCK_SCHEDULING.UI.STATUS.confirmed');
  });

  it('encodes an SVG as a base64 data URI', () => {
    const uri = svgToDataUri('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(atob(uri.split(',')[1])).toContain('<svg');
  });
});

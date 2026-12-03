import { describe, expect, it } from 'vitest';
import { ActiveTimer } from './timesheets.models';
import {
  classifyAttendance,
  elapsedSeconds,
  formatClock,
  formatHours,
  mileageAmount,
  mondayOfWeek,
  parseDuration,
  shiftWeek,
  vatOfGross,
  weekDates,
  weekIsoOf,
} from './timesheets.utils';

describe('parseDuration', () => {
  it.each([
    ['1.5', 1.5],
    ['1,5', 1.5],
    ['1:30', 1.5],
    ['0:45', 0.75],
    ['90m', 1.5],
    ['90 min', 1.5],
    ['2h', 2],
    ['1h30', 1.5],
    ['1h 30m', 1.5],
    ['8', 8],
    ['.5', 0.5],
    ['', 0],
    ['  ', 0],
  ])('reads %s as %s hours', (text, hours) => {
    expect(parseDuration(text)).toBe(hours);
  });

  it.each(['abc', '25', '-1', '1:75', '24:30', '1.2.3', '10x'])('refuses %s', (text) => {
    expect(parseDuration(text)).toBeNull();
  });
});

describe('formatHours', () => {
  it('hides zero and trims the decimals', () => {
    expect(formatHours(0)).toBe('');
    expect(formatHours('0.00')).toBe('');
    expect(formatHours('1.50')).toBe('1.5');
    expect(formatHours(8)).toBe('8');
    expect(formatHours(0.333)).toBe('0.33');
  });
});

describe('ISO weeks', () => {
  it('finds the ISO week of a date', () => {
    expect(weekIsoOf('2026-12-01')).toBe('2026-W49');
    expect(weekIsoOf('2026-01-01')).toBe('2026-W01');
    expect(weekIsoOf('2027-01-01')).toBe('2026-W53');
    expect(weekIsoOf('2024-12-30')).toBe('2025-W01');
  });

  it('gives Monday to Sunday of a week', () => {
    expect(mondayOfWeek('2026-W49')).toBe('2026-11-30');
    expect(weekDates('2026-W49')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('moves across the year boundary', () => {
    expect(shiftWeek('2026-W49', -1)).toBe('2026-W48');
    expect(shiftWeek('2026-W53', 1)).toBe('2027-W01');
    expect(shiftWeek('2027-W01', -1)).toBe('2026-W53');
  });
});

describe('attendance classification', () => {
  it('matches within the tolerance', () => {
    expect(classifyAttendance(8, 8)).toBe('Matched');
    expect(classifyAttendance(8, 7.8)).toBe('Matched');
    expect(classifyAttendance(0, 0)).toBe('Matched');
  });

  it('flags the difference with the sign of the delta', () => {
    expect(classifyAttendance(8, 6)).toBe('UnderLogged');
    expect(classifyAttendance(8, 10)).toBe('OverLogged');
    expect(classifyAttendance(0, 4)).toBe('MissingAttendance');
  });
});

describe('timer clock', () => {
  const timer = (change: Partial<ActiveTimer>): ActiveTimer => ({
    id: 't1',
    project_id: 'p1',
    project_name: 'Project',
    project_number: 'P-1',
    wbs_node_id: null,
    wbs_name: null,
    ticket_id: null,
    activity_type_code: 'DEV',
    is_billable: true,
    description: null,
    started_at: '2026-12-01T08:00:00Z',
    accumulated_seconds: 0,
    is_paused: false,
    elapsed_seconds: 60,
    server_time: '2026-12-01T08:01:00Z',
    ...change,
  });

  it('adds the time since the answer while running', () => {
    expect(elapsedSeconds(timer({}), 1_000_000, 1_030_500)).toBe(90);
  });

  it('stands still while paused', () => {
    expect(elapsedSeconds(timer({ is_paused: true }), 1_000_000, 1_900_000)).toBe(60);
  });

  it('formats HH:MM:SS', () => {
    expect(formatClock(0)).toBe('00:00:00');
    expect(formatClock(3661)).toBe('01:01:01');
    expect(formatClock(36000)).toBe('10:00:00');
    expect(formatClock(-5)).toBe('00:00:00');
  });
});

describe('expense amounts', () => {
  it('multiplies kilometres by the rate', () => {
    expect(mileageAmount(120, 0.7)).toBe(84);
    expect(mileageAmount(null, 0.7)).toBe(0);
  });

  it('extracts the VAT of a gross amount', () => {
    expect(vatOfGross(108.1, 8.1)).toBe(8.1);
    expect(vatOfGross(100, 0)).toBe(0);
  });
});

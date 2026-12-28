import { describe, expect, it } from 'vitest';
import {
  formatDuration,
  fromIsoDate,
  parsePause,
  periodRange,
  shiftPeriod,
} from './working-hours-period';

describe('working hours periods', () => {
  const sunday = new Date(2026, 2, 8);

  it.each([
    ['week', '2026-03-02', '2026-03-08'],
    ['two_weeks', '2026-03-02', '2026-03-15'],
    ['month', '2026-03-01', '2026-03-31'],
  ] as const)('covers the %s of a day', (period, from, to) => {
    expect(periodRange(period, sunday)).toEqual({ from, to });
  });

  it.each([
    ['week', 1, 15],
    ['two_weeks', -1, 22],
  ] as const)('moves by one %s', (period, step, day) => {
    expect(shiftPeriod(period, sunday, step).getDate()).toBe(day);
  });

  it('moves to the first day of the next month', () => {
    expect(shiftPeriod('month', sunday, 1)).toEqual(new Date(2026, 3, 1));
  });

  it.each([
    ['', 0],
    [' 45 ', 45],
    ['0:45', 45],
    ['1:00', 60],
    ['24:00', 1440],
    ['24:01', null],
    ['1:60', null],
    ['1.5', null],
    ['abc', null],
  ])('reads the break %s', (text, minutes) => {
    expect(parsePause(text)).toBe(minutes);
  });

  it.each([
    [485, '8:05'],
    [-30, '-0:30'],
    [0, '0:00'],
  ])('writes %i minutes', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });

  it('reads only yyyy-mm-dd dates', () => {
    expect(fromIsoDate('2026-03-02')).toEqual(new Date(2026, 2, 2));
    expect(fromIsoDate('2.3.2026')).toBeNull();
  });
});

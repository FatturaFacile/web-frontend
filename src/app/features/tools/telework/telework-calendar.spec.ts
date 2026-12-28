import { describe, expect, it } from 'vitest';
import { calendarMonths, isoWeekday, weekdayNames } from './telework-calendar';

describe('telework calendar', () => {
  it('numbers the weekdays from Monday', () => {
    expect(isoWeekday(new Date(2026, 2, 2))).toBe(1);
    expect(isoWeekday(new Date(2026, 2, 8))).toBe(7);
  });

  it('names the weekdays Monday first', () => {
    expect(weekdayNames('en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });

  it('groups days by month and places the first one under its weekday', () => {
    const day = (date: string) =>
      ({ date, kind: 'office', default_kind: 'office', holiday: false }) as const;

    const months = calendarMonths([day('2026-03-31'), day('2026-04-01'), day('bad')], 'en');

    expect(
      months.map((month) => [month.label, month.blanks.length, month.days.map((d) => d.day)]),
    ).toEqual([
      ['March', 1, [31]],
      ['April', 2, [1]],
    ]);
  });
});

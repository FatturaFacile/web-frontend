import type { TeleworkCalendarDay } from '@core/models/tool-calculators.model';
import { fromIsoDate } from '../working-hours/working-hours-period';

/** A month of the calendar, with the empty cells that put its first day under its weekday (Monday first). */
export interface TeleworkMonth {
  month: number;
  label: string;
  blanks: number[];
  days: (TeleworkCalendarDay & { day: number })[];
}

/** 1 (Monday) to 7 (Sunday). */
export function isoWeekday(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

/** The names of the weekdays of a locale, Monday first. */
export function weekdayNames(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  // 1 January 2024 was a Monday.
  return Array.from({ length: 7 }, (_, index) => format.format(new Date(2024, 0, 1 + index)));
}

/** The days of the year grouped by month. */
export function calendarMonths(days: TeleworkCalendarDay[], locale: string): TeleworkMonth[] {
  const format = new Intl.DateTimeFormat(locale, { month: 'long' });
  const months: TeleworkMonth[] = [];
  for (const day of days) {
    const date = fromIsoDate(day.date);
    if (date === null) {
      continue;
    }
    let month = months[months.length - 1];
    if (month?.month !== date.getMonth() + 1) {
      month = {
        month: date.getMonth() + 1,
        label: format.format(date),
        blanks: Array.from({ length: isoWeekday(date) - 1 }, (_, index) => index),
        days: [],
      };
      months.push(month);
    }
    month.days.push({ ...day, day: date.getDate() });
  }
  return months;
}

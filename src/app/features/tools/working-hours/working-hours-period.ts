import type { WorkingHoursPeriod } from '@core/models/tool-calculators.model';
import { toIsoDate } from '../../../shared/utils/iso-date';

/** The local date of a `yyyy-mm-dd` text, or null when it is not one. */
export function fromIsoDate(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

/** The first and last day of the period holding the anchor, as the API builds it: weeks start on Monday. */
export function periodRange(
  period: WorkingHoursPeriod,
  anchor: Date,
): { from: string; to: string } {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  if (period === 'month') {
    return {
      from: toIsoDate(new Date(year, month, 1)),
      to: toIsoDate(new Date(year, month + 1, 0)),
    };
  }
  const monday = anchor.getDate() - ((anchor.getDay() + 6) % 7);
  const length = period === 'two_weeks' ? 13 : 6;
  return {
    from: toIsoDate(new Date(year, month, monday)),
    to: toIsoDate(new Date(year, month, monday + length)),
  };
}

/** A day of the period before or after the anchor's one. */
export function shiftPeriod(period: WorkingHoursPeriod, anchor: Date, step: 1 | -1): Date {
  if (period === 'month') {
    return new Date(anchor.getFullYear(), anchor.getMonth() + step, 1);
  }
  const days = period === 'two_weeks' ? 14 : 7;
  return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + days * step);
}

/** Minutes of a break typed as "45" or "0:45"; 0 when empty, null when it is neither. */
export function parsePause(text: string): number | null {
  const value = text.trim();
  if (value === '') {
    return 0;
  }
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  const minutes = clock
    ? Number(clock[1]) * 60 + Number(clock[2])
    : /^\d{1,4}$/.test(value)
      ? Number(value)
      : null;
  return minutes !== null && minutes <= 1440 ? minutes : null;
}

/** Minutes as "h:mm", with a leading minus when negative. */
export function formatDuration(minutes: number): string {
  const absolute = Math.abs(minutes);
  const rest = String(absolute % 60).padStart(2, '0');
  return `${minutes < 0 ? '-' : ''}${Math.floor(absolute / 60)}:${rest}`;
}

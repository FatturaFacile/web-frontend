import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { ER_CHECK_POINTS } from '@core';
import {
  attempt,
  errorKey,
  failedPoints,
  failureOf,
  feedbackOf,
  fillChecklist,
  formatCountdown,
  isChecklistComplete,
  isOverdue,
  isValidPattern,
  luhnValid,
  manualTargets,
  middleDot,
  missingPoints,
  readImei,
  toIsoMonth,
  toNumber,
} from './electronics-repair.util';

describe('IMEI reading', () => {
  it('accepts the Luhn valid IMEI and rejects a mistyped digit', () => {
    expect(luhnValid('490154203237518')).toBe(true);
    expect(luhnValid('490154203237519')).toBe(false);
    expect(luhnValid('')).toBe(false);
    expect(luhnValid('49015420323751X')).toBe(false);
  });

  it('reads the TAC of a valid IMEI and strips the separators of the scanner', () => {
    const reading = readImei(' 49-0154 2032 37518 ');

    expect(reading).toEqual({ value: '490154203237518', isImei: true, valid: true, tac: '49015420' });
  });

  it('flags a 15 digit number that fails the check and accepts a serial number as typed', () => {
    expect(readImei('490154203237519')).toMatchObject({ isImei: true, valid: false, tac: null });
    expect(readImei('f2lxk3abc')).toEqual({ value: 'F2LXK3ABC', isImei: false, valid: true, tac: null });
    expect(readImei('   ').valid).toBe(false);
  });
});

describe('unlock pattern rules', () => {
  it('needs at least four distinct dots', () => {
    expect(isValidPattern([0, 3, 6])).toBe(false);
    expect(isValidPattern([0, 3, 6, 7])).toBe(true);
    expect(isValidPattern([0, 3, 6, 3])).toBe(false);
    expect(isValidPattern([0, 1, 2, 9])).toBe(false);
  });

  it('refuses a jump over a dot that was not visited and allows it once the dot is in the pattern', () => {
    expect(middleDot(0, 2)).toBe(1);
    expect(middleDot(0, 4)).toBeNull();
    expect(isValidPattern([0, 2, 5, 8])).toBe(false);
    expect(isValidPattern([1, 0, 2, 5])).toBe(true);
    expect(isValidPattern([0, 1, 2, 5])).toBe(true);
  });

  it('covers the nine dots', () => {
    expect(isValidPattern([0, 1, 2, 5, 4, 3, 6, 7, 8])).toBe(true);
  });
});

describe('checklist helpers', () => {
  it('counts the points without an answer and completes with the shortcut', () => {
    expect(ER_CHECK_POINTS).toHaveLength(20);
    expect(missingPoints({ wifi: 'ok' })).toHaveLength(19);
    expect(isChecklistComplete({})).toBe(false);
    expect(isChecklistComplete(fillChecklist('ok'))).toBe(true);
    expect(isChecklistComplete(fillChecklist('na'))).toBe(true);
  });

  it('lists the failed points', () => {
    expect(failedPoints({ ...fillChecklist('ok'), touchscreen: 'fail', wifi: 'fail' })).toEqual(['wifi', 'touchscreen']);
  });
});

describe('board helpers', () => {
  it('formats the countdown and marks an overdue one with a minus', () => {
    expect(formatCountdown(125)).toBe('02:05');
    expect(formatCountdown(3725)).toBe('1:02:05');
    expect(formatCountdown(-30)).toBe('-00:30');
  });

  it('knows whether a promised time has passed', () => {
    const now = new Date('2028-02-01T10:00:00Z');

    expect(isOverdue('2028-02-01T09:00:00Z', now)).toBe(true);
    expect(isOverdue('2028-02-01T11:00:00Z', now)).toBe(false);
    expect(isOverdue(null, now)).toBe(false);
  });

  it('reads the manual targets from the API map', () => {
    expect(manualTargets({ intake: ['in_progress'] }, 'intake')).toEqual(['in_progress']);
    expect(manualTargets({}, 'delivered')).toEqual([]);
  });

  it('formats months and numbers', () => {
    expect(toIsoMonth(new Date(2028, 1, 9))).toBe('2028-02');
    expect(toNumber('12.50')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
  });
});

describe('refusals', () => {
  const refusal = (code: string, context: Record<string, string | number> = {}) =>
    new HttpErrorResponse({ status: 422, error: { code, context } });

  it('turns the code of the problem into a dictionary key with its placeholders', () => {
    expect(failureOf(refusal('esd_tray_in_use', { tray: 7 }))).toEqual({
      ok: false,
      errorKey: 'erepair.error.esd_tray_in_use',
      code: 'esd_tray_in_use',
      params: { tray: '7' },
    });
    expect(errorKey(null)).toBe('erepair.error.unknown');
    expect(failureOf(new Error('boom')).errorKey).toBe('erepair.error.unknown');
  });

  it('runs a write and reports its outcome as a feedback', async () => {
    const ok = await attempt(async () => undefined);
    const failed = await attempt(async () => {
      throw refusal('invalid_imei');
    });

    expect(feedbackOf(ok, 'erepair.message.ticketCreated')).toEqual({ type: 'success', key: 'erepair.message.ticketCreated', params: {} });
    expect(feedbackOf(failed, 'x')).toMatchObject({ type: 'error', key: 'erepair.error.invalid_imei' });
  });
});

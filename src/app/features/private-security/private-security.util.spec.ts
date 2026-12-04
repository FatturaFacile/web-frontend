import { HttpErrorResponse } from '@angular/common/http';
import { PsShift } from '@core';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  attempt,
  complianceColor,
  durationLabel,
  failureOf,
  feedbackOf,
  fromLocalInput,
  isoDate,
  isShiftOpen,
  nextShiftStatuses,
  overlapsDay,
  PS_OK,
  PS_UNKNOWN_ERROR_KEY,
  scanColor,
  severityColor,
  shiftColor,
  shiftsByGuard,
  slaPreview,
  toLocalInput,
  toNumber,
  verificationColor,
  violationKey,
  weekDays,
  weekStart,
} from './private-security.util';

const shift = (overrides: Partial<PsShift>): PsShift =>
  ({
    id: 's1',
    security_guard_id: 'g1',
    shift_status: 'planned',
    scheduled_start_at: '2027-01-19T20:00:00',
    scheduled_end_at: '2027-01-20T04:00:00',
    guard: { id: 'g1', full_name: 'Marco Rossi', badge_number: 'G-1', qualification: 'armed_gpg' },
    ...overrides,
  }) as PsShift;

describe('private security util', () => {
  describe('outcomes of the writes', () => {
    it('turns the problem of the API into an outcome with the violations', () => {
      const violations = [
        {
          code: 'document_expired',
          document_type: 'firearm_carry_license',
          expiry_date: '2027-01-01',
          days_overdue: 3,
        },
      ];
      const outcome = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: { code: 'guard_not_compliant', detail: 'Blocked', violations },
        }),
      );

      expect(outcome).toEqual({
        ok: false,
        code: 'guard_not_compliant',
        message: 'Blocked',
        violations,
      });
    });

    it('falls back to the first field error and to an empty outcome', () => {
      expect(
        failureOf(new HttpErrorResponse({ status: 422, error: { errors: { name: ['Required'] } } }))
          .message,
      ).toBe('Required');
      expect(failureOf(new Error('boom'))).toEqual({
        ok: false,
        code: null,
        message: null,
        violations: [],
      });
    });

    it('answers ok when the work succeeds and the refusal when it throws', async () => {
      expect(await attempt(() => Promise.resolve())).toEqual(PS_OK);
      const refused = await attempt(() =>
        Promise.reject(
          new HttpErrorResponse({
            status: 409,
            error: { code: 'shift_overlap', detail: 'Overlap' },
          }),
        ),
      );

      expect(refused.ok).toBe(false);
      expect(refused.code).toBe('shift_overlap');
    });

    it('builds the feedback of the screens', () => {
      expect(feedbackOf(PS_OK, 'PRIVATE_SECURITY.UI.saved')).toEqual({
        type: 'success',
        key: 'PRIVATE_SECURITY.UI.saved',
        text: null,
        violations: [],
      });
      expect(feedbackOf({ ok: false, code: 'x', message: 'No', violations: [] }, 'k')).toEqual({
        type: 'error',
        key: PS_UNKNOWN_ERROR_KEY,
        text: 'No',
        violations: [],
      });
    });

    it('names the dictionary key of a violation', () => {
      expect(
        violationKey({
          code: 'document_missing',
          document_type: null,
          expiry_date: null,
          days_overdue: 0,
        }),
      ).toBe('PRIVATE_SECURITY.VIOLATION.document_missing');
    });
  });

  describe('colors', () => {
    it('colors the compliance level, the documents, the scans, the alerts and the shifts', () => {
      expect(complianceColor('blocked')).toBe('red');
      expect(complianceColor('compliant')).toBe('green');
      expect(verificationColor('expired')).toBe('red');
      expect(verificationColor('expiring_soon')).toBe('orange');
      expect(scanColor('missed')).toBe('red');
      expect(scanColor('on_time')).toBe('green');
      expect(severityColor('critical')).toBe('red');
      expect(shiftColor('in_progress')).toBe('green');
    });
  });

  describe('SLA preview', () => {
    it('measures the reaction, the travel and the total response against the target', () => {
      expect(
        slaPreview('2027-01-17T02:00:00Z', '2027-01-17T02:04:00Z', '2027-01-17T02:12:00Z', 15),
      ).toEqual({
        dispatchReactionSeconds: 240,
        travelSeconds: 480,
        totalResponseMinutes: 12,
        slaMet: true,
      });
    });

    it('breaches the SLA after the target and meets it exactly on the target', () => {
      expect(slaPreview('2027-01-17T02:00:00Z', null, '2027-01-17T02:15:00Z', 15).slaMet).toBe(
        true,
      );
      expect(slaPreview('2027-01-17T02:00:00Z', null, '2027-01-17T02:15:01Z', 15).slaMet).toBe(
        false,
      );
    });

    it('stays unknown until the guard has arrived and without a target', () => {
      expect(
        slaPreview('2027-01-17T02:00:00Z', '2027-01-17T02:03:00Z', null, 15).slaMet,
      ).toBeNull();
      expect(
        slaPreview('2027-01-17T02:00:00Z', null, '2027-01-17T02:03:00Z', null).slaMet,
      ).toBeNull();
      expect(slaPreview(null, null, null, 15).totalResponseMinutes).toBeNull();
    });
  });

  describe('dates', () => {
    it('formats a local day and walks the week from Monday', () => {
      const wednesday = new Date(2027, 0, 20, 15, 30);

      expect(isoDate(wednesday)).toBe('2027-01-20');
      expect(isoDate(weekStart(wednesday))).toBe('2027-01-18');
      expect(isoDate(weekStart(new Date(2027, 0, 24)))).toBe('2027-01-18');
      expect(weekDays(weekStart(wednesday)).map(isoDate)).toEqual([
        '2027-01-18',
        '2027-01-19',
        '2027-01-20',
        '2027-01-21',
        '2027-01-22',
        '2027-01-23',
        '2027-01-24',
      ]);
      expect(isoDate(addDays(new Date(2027, 0, 31), 1))).toBe('2027-02-01');
    });

    it('converts between the ISO instant and the datetime-local value', () => {
      const local = toLocalInput('2027-01-19T20:00:00');

      expect(local).toBe('2027-01-19T20:00');
      expect(fromLocalInput(local)).toBe(new Date('2027-01-19T20:00').toISOString());
      expect(toLocalInput(null)).toBe('');
      expect(toLocalInput('not a date')).toBe('');
      expect(fromLocalInput('')).toBeNull();
      expect(fromLocalInput('not a date')).toBeNull();
    });

    it('tells which days a night shift covers', () => {
      const night = shift({});

      expect(overlapsDay(night, new Date(2027, 0, 19))).toBe(true);
      expect(overlapsDay(night, new Date(2027, 0, 20))).toBe(true);
      expect(overlapsDay(night, new Date(2027, 0, 21))).toBe(false);
      expect(overlapsDay(night, new Date(2027, 0, 18))).toBe(false);
    });
  });

  describe('shifts', () => {
    it('groups the shifts by guard sorted by name', () => {
      const groups = shiftsByGuard([
        shift({
          id: 'a',
          security_guard_id: 'g2',
          guard: { id: 'g2', full_name: 'Zeno', badge_number: 'Z', qualification: 'armed_gpg' },
        }),
        shift({ id: 'b' }),
        shift({ id: 'c' }),
      ]);

      expect(groups.map((group) => group.name)).toEqual(['Marco Rossi', 'Zeno']);
      expect(groups[0].shifts.map((item) => item.id)).toEqual(['b', 'c']);
    });

    it('allows only the transitions of the API', () => {
      expect(nextShiftStatuses('planned')).toEqual([
        'confirmed',
        'in_progress',
        'missed',
        'cancelled',
      ]);
      expect(nextShiftStatuses('in_progress')).toEqual(['completed']);
      expect(nextShiftStatuses('completed')).toEqual([]);
      expect(isShiftOpen(shift({ shift_status: 'confirmed' }))).toBe(true);
      expect(isShiftOpen(shift({ shift_status: 'cancelled' }))).toBe(false);
    });
  });

  describe('values', () => {
    it('reads numbers from strings and rejects the rest', () => {
      expect(toNumber('45.10')).toBe(45.1);
      expect(toNumber(7)).toBe(7);
      expect(toNumber(null)).toBe(0);
      expect(toNumber('abc')).toBe(0);
    });

    it('labels a duration as minutes and seconds', () => {
      expect(durationLabel(270)).toBe('4:30');
      expect(durationLabel(65)).toBe('1:05');
      expect(durationLabel(null)).toBe('—');
    });
  });
});

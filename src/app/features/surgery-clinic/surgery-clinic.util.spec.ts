import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  answersOf,
  attempt,
  blockBox,
  breakdownRows,
  claimsNeedingContact,
  collectionPercent,
  countsDifference,
  errorKey,
  errorText,
  failureOf,
  formatMoney,
  gtinOf,
  hourMarks,
  hourOffset,
  looksLikeUdi,
  missingMandatory,
  nextAction,
  normalizeUdi,
  phaseGate,
  sharePercent,
  toLocalInput,
  wizardStepOf,
} from './surgery-clinic.util';
import { checklist, checklists, procedure } from './surgery-clinic.testing';

describe('surgery clinic util', () => {
  describe('timeline geometry', () => {
    const at = (hour: number, minute = 0): string =>
      new Date(2028, 2, 1, hour, minute).toISOString();

    it('places a block as percent of the drawn hours', () => {
      // 06:00-22:00 is 960 minutes: 08:00 is 120 minutes from the start, one hour is 60.
      const box = blockBox({ start: at(8), end: at(9) });

      expect(box).toEqual({ left: 12.5, width: 6.25 });
    });

    it('clips a block that crosses the edges of the day and drops one that is outside', () => {
      expect(blockBox({ start: at(5), end: at(7) })).toEqual({ left: 0, width: 6.25 });
      expect(blockBox({ start: at(21), end: at(23) })?.width).toBeCloseTo(6.25, 2);
      expect(blockBox({ start: at(23), end: at(23, 30) })).toBeNull();
    });

    it('builds the marks of the axis', () => {
      expect(hourMarks()).toHaveLength(17);
      expect(hourMarks()[0]).toBe(6);
      expect(hourOffset(6)).toBe(0);
      expect(hourOffset(22)).toBe(100);
      expect(hourOffset(14)).toBe(50);
    });

    it('formats a moment for a datetime-local input', () => {
      expect(toLocalInput(null)).toBe('');
      expect(toLocalInput(new Date(2028, 2, 1, 8, 5).toISOString())).toBe('2028-03-01T08:05');
    });
  });

  describe('UDI scans', () => {
    it('removes the symbology identifier and the line end', () => {
      expect(normalizeUdi(']d2(01)04012345678901(10)LOT1\r\n')).toBe('(01)04012345678901(10)LOT1');
      expect(normalizeUdi('  0104012345678901  ')).toBe('0104012345678901');
    });

    it('keeps the group separator the API reads', () => {
      expect(normalizeUdi('0104012345678901101LOT\u001D21SER')).toContain('\u001D');
    });

    it('recognises the human readable and the raw GS1 forms', () => {
      expect(looksLikeUdi('(01)04012345678901(17)281231(10)LOT')).toBe(true);
      expect(looksLikeUdi('0104012345678901')).toBe(true);
      expect(looksLikeUdi('4012345678901')).toBe(false);
      expect(looksLikeUdi('')).toBe(false);
    });

    it('extracts the GTIN of a scan', () => {
      expect(gtinOf('(01)04012345678901(10)LOT')).toBe('04012345678901');
      expect(gtinOf(']C10104012345678901')).toBe('04012345678901');
      expect(gtinOf('hello')).toBeNull();
    });
  });

  describe('WHO checklist gates', () => {
    it('opens the first phase that is not signed', () => {
      expect(wizardStepOf(checklists())).toBe(0);
      expect(wizardStepOf(checklists(['sign_in']))).toBe(1);
      expect(wizardStepOf(checklists(['sign_in', 'time_out']))).toBe(2);
      expect(wizardStepOf(checklists(['sign_in', 'time_out', 'sign_out']))).toBe(3);
    });

    it('lists the mandatory items that are not ticked', () => {
      const items = checklist('sign_in').items;

      expect(missingMandatory(items, {})).toEqual(['identity_confirmed', 'site_marked']);
      expect(missingMandatory(items, { identity_confirmed: true })).toEqual(['site_marked']);
      expect(missingMandatory(items, { identity_confirmed: true, site_marked: true })).toEqual([]);
    });

    it('sends the answers in the shape of the API', () => {
      const items = checklist('sign_in').items;

      expect(
        answersOf(items, { identity_confirmed: true }, { identity_confirmed: ' ok ' })[0],
      ).toEqual({
        key: 'identity_confirmed',
        checked: true,
        note: 'ok',
      });
    });

    it('blocks a phase out of order, with open mandatory items and, at the Sign-Out, with counts that do not reconcile', () => {
      const checkedIn = procedure({ status: 'checked_in' });

      expect(phaseGate(checkedIn, 'sign_in', checklist('sign_in'), ['x'])).toBe('mandatory');
      expect(phaseGate(checkedIn, 'sign_in', checklist('sign_in'), [])).toBeNull();
      expect(phaseGate(checkedIn, 'time_out', checklist('time_out'), [])).toBe('status');
      expect(phaseGate(checkedIn, 'sign_in', checklist('sign_in', 'completed'), [])).toBe(
        'completed',
      );

      const inSurgery = procedure({ status: 'in_surgery' });
      expect(phaseGate(inSurgery, 'sign_out', checklist('sign_out'), [])).toBe('counts');
      expect(
        phaseGate(
          procedure({ status: 'in_surgery', counts: { ...inSurgery.counts, reconciled: true } }),
          'sign_out',
          checklist('sign_out'),
          [],
        ),
      ).toBeNull();
    });

    it('reports the difference of the final counts', () => {
      expect(countsDifference(procedure().counts)).toBeNull();
      expect(
        countsDifference({
          gauze_initial: 10,
          gauze_final: 9,
          instruments_initial: 30,
          instruments_final: 30,
          reconciled: false,
          mismatch: true,
        }),
      ).toEqual({ gauze: -1, instruments: 0 });
    });

    it('names the next step of the team', () => {
      expect(nextAction('scheduled')).toBe('check_in');
      expect(nextAction('timed_out')).toBe('incision');
      expect(nextAction('signed_out')).toBe('close');
      expect(nextAction('completed')).toBeNull();
    });
  });

  describe('billing breakdown', () => {
    const claim = {
      clinic_payer_convention_id: null,
      sequence: 1,
      payer_type: 'lamal' as const,
      payer_name: 'LAMal',
      gross_amount: 1000,
      covered_amount: 600,
      deductible_amount: 300,
      copay_amount: 50,
      excess_amount: 0,
      patient_amount: 400,
    };

    it('lists the covered amount and the non zero deductions', () => {
      expect(breakdownRows(claim)).toEqual([
        { kind: 'covered', amount: 600 },
        { kind: 'deductible', amount: 300 },
        { kind: 'copay', amount: 50 },
      ]);
    });

    it('computes the share of the total and formats money', () => {
      expect(sharePercent(600, 1000)).toBe(60);
      expect(sharePercent(1, 3)).toBe(33.3);
      expect(sharePercent(1, 0)).toBe(0);
      expect(formatMoney(1234.5, 'CHF', 'en')).toContain('1,234.50');
    });

    it('asks a contact only for the draft insurer claims with an amount', () => {
      expect(
        claimsNeedingContact([
          { sequence: 1, payer_type: 'lamal', covered_amount: 600, status: 'draft' },
          { sequence: 2, payer_type: 'lca', covered_amount: 0, status: 'draft' },
          { sequence: 3, payer_type: 'self_pay', covered_amount: 0, status: 'draft' },
          { sequence: 4, payer_type: 'fasi', covered_amount: 80, status: 'invoiced' },
        ]),
      ).toEqual([1]);
    });
  });

  describe('fees', () => {
    it('shows the share of the accrued amount backed by the cash received', () => {
      expect(collectionPercent({ accrued_amount: 400, collected_amount: 100 })).toBe(25);
      expect(collectionPercent({ accrued_amount: 0, collected_amount: 0 })).toBe(0);
    });
  });

  describe('refusals of the API', () => {
    const refusal = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'sign_in_required',
        detail: 'Sign-In needed',
        context: { phase: 'sign_in', skip: null },
      },
    });

    it('keeps the code, the message and the placeholders', () => {
      expect(failureOf(refusal)).toEqual({
        ok: false,
        code: 'sign_in_required',
        message: 'Sign-In needed',
        context: { phase: 'sign_in' },
      });
    });

    it('turns a failed write into an outcome', async () => {
      expect((await attempt(() => Promise.reject(refusal))).code).toBe('sign_in_required');
      expect((await attempt(() => Promise.resolve(1))).ok).toBe(true);
    });

    it('shows the dictionary text of the code, then the API message, then the generic text', () => {
      const outcome = failureOf(refusal);
      const known = (key: string): string =>
        key === 'SURGERY.ERR.sign_in_required' ? 'Complete the Sign-In' : key;

      expect(errorKey('sign_in_required')).toBe('SURGERY.ERR.sign_in_required');
      expect(errorText(outcome, known)).toBe('Complete the Sign-In');
      expect(errorText(outcome, (key) => key)).toBe('Sign-In needed');
      expect(errorText({ ok: false, code: null, message: null, context: {} }, (key) => key)).toBe(
        'SURGERY.UI.feedback.unknown',
      );
    });
  });
});

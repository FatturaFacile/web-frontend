import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  attempt,
  blankQuoteDraft,
  blankToNull,
  canQuote,
  deadlineColor,
  dossierColor,
  escrowColor,
  failureOf,
  feedbackOf,
  isPositiveAmount,
  isReleasable,
  isStipulated,
  monthBounds,
  muiColor,
  needsCanton,
  needsScenario,
  nextStatuses,
  NT_OK,
  NT_UNKNOWN_ERROR_KEY,
  quotePayloadOf,
  repertoryLabel,
  riskColor,
  splitMatches,
  splitRemainder,
  toCents,
  toIsoDate,
  toNumber,
} from './notary.util';

describe('notary util', () => {
  describe('outcomes', () => {
    it('reads the code and the localised message of a problem response', () => {
      const error = new HttpErrorResponse({
        status: 422,
        error: { code: 'escrow_release_blocked', detail: 'Transcription not verified.' },
      });

      expect(failureOf(error)).toEqual({
        ok: false,
        code: 'escrow_release_blocked',
        message: 'Transcription not verified.',
      });
    });

    it('falls back to the message and then to the first field error', () => {
      expect(
        failureOf(new HttpErrorResponse({ status: 400, error: { message: 'Bad request' } })).message,
      ).toBe('Bad request');
      expect(
        failureOf(
          new HttpErrorResponse({ status: 422, error: { errors: { price: ['Price required'] } } }),
        ).message,
      ).toBe('Price required');
      expect(failureOf(new Error('boom'))).toEqual({ ok: false, code: null, message: null });
    });

    it('turns a throwing write into an outcome', async () => {
      expect(await attempt(() => Promise.resolve())).toEqual(NT_OK);

      const outcome = await attempt(() =>
        Promise.reject(new HttpErrorResponse({ status: 422, error: { code: 'x', detail: 'No' } })),
      );
      expect(outcome).toEqual({ ok: false, code: 'x', message: 'No' });
    });

    it('builds the feedback of a screen', () => {
      expect(feedbackOf(NT_OK, 'NOTARY.UI.saved')).toEqual({
        type: 'success',
        key: 'NOTARY.UI.saved',
        text: null,
      });
      expect(feedbackOf({ ok: false, code: 'x', message: 'No' }, 'k')).toEqual({
        type: 'error',
        key: NT_UNKNOWN_ERROR_KEY,
        text: 'No',
      });
    });
  });

  describe('values', () => {
    it('parses numbers, blanks and dates', () => {
      expect(toNumber('12.5')).toBe(12.5);
      expect(toNumber(null)).toBe(0);
      expect(toNumber('abc')).toBe(0);
      expect(blankToNull('  ')).toBeNull();
      expect(blankToNull(' a ')).toBe('a');
      expect(toIsoDate(new Date(2028, 2, 5))).toBe('2028-03-05');
      // 10.105 euro is 1010.5 cents: half a cent rounds up.
      expect(toCents(10.005 + 0.1)).toBe(1011);
    });

    it('computes the bounds of a month, leap years included', () => {
      expect(monthBounds(2028, 2)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
      expect(monthBounds(2027, 2).to).toBe('2027-02-28');
      expect(monthBounds(2028, 12).to).toBe('2028-12-31');
    });

    it('labels a repertory entry', () => {
      expect(repertoryLabel({ repertory_number: 17, year: 2028 })).toBe('17/2028');
    });
  });

  describe('payment split', () => {
    it('matches only when tax, escrow and fees add up to the amount cent for cent', () => {
      expect(splitMatches(1000, 100, 800, 100)).toBe(true);
      expect(splitMatches(0.3, 0.1, 0.1, 0.1)).toBe(true);
      expect(splitMatches(1000, 100, 800, 99.99)).toBe(false);
      expect(splitMatches(0, 0, 0, 0)).toBe(false);
      expect(splitMatches(null, null, null, null)).toBe(false);
    });

    it('computes the remainder and never goes negative', () => {
      expect(splitRemainder(1000, 100, 800)).toBe(100);
      expect(splitRemainder(100, 100, 800)).toBe(0);
      expect(isPositiveAmount(0.004)).toBe(false);
      expect(isPositiveAmount(0.01)).toBe(true);
    });
  });

  describe('simulator', () => {
    it('needs the scenario for Italian real estate and the canton for Swiss deeds', () => {
      expect(needsScenario('IT', 'real_estate_conveyance')).toBe(true);
      expect(needsScenario('IT', 'protest')).toBe(false);
      expect(needsScenario('CH', 'real_estate_conveyance')).toBe(false);
      expect(needsCanton('CH')).toBe(true);
      expect(needsCanton('IT')).toBe(false);
    });

    it('asks the API only with the data the jurisdiction needs', () => {
      const draft = blankQuoteDraft();
      expect(canQuote(draft)).toBe(false);

      draft.price = 250000;
      expect(canQuote(draft)).toBe(true);

      draft.jurisdiction = 'CH';
      expect(canQuote(draft)).toBe(false);
      draft.canton = 'TI';
      expect(canQuote(draft)).toBe(true);

      const valueless = { ...blankQuoteDraft(), category: 'protest' as const, price: null };
      expect(canQuote(valueless)).toBe(true);
    });

    it('sends the Italian real estate fields with the appurtenance only when it has an income', () => {
      const draft = { ...blankQuoteDraft(), price: 250000, cadastral_income: 800 };
      const payload = quotePayloadOf(draft);

      expect(payload.scenario).toBe('prima_casa');
      expect(payload.cadastral_income).toBe(800);
      expect(payload.appurtenances).toEqual([]);
      expect(payload.canton).toBeUndefined();

      const withGarage = quotePayloadOf({ ...draft, appurtenance_income: 90 });
      expect(withGarage.appurtenances).toEqual([{ category: 'C/6', income: 90 }]);
    });

    it('drops the first home credit when the scenario is not the first home', () => {
      const draft = {
        ...blankQuoteDraft(),
        price: 250000,
        scenario: 'seconda_casa' as const,
        previous_home_tax_paid: 900,
      };

      expect(quotePayloadOf(draft).previous_home_tax_paid).toBe(0);
    });

    it('sends the canton and the gain data for a Swiss conveyance, never a withholding agent', () => {
      const payload = quotePayloadOf({
        ...blankQuoteDraft(),
        jurisdiction: 'CH',
        canton: 'GE',
        price: 900000,
        acquisition_price: 600000,
        investments: 20000,
        holding_years: 7.9,
        client_is_withholding_agent: true,
      });

      expect(payload.canton).toBe('GE');
      expect(payload.holding_years).toBe(7);
      expect(payload.client_is_withholding_agent).toBe(false);
      expect(payload.cadastral_income).toBeUndefined();
    });
  });

  describe('workflow', () => {
    it('offers only the manual targets the catalog allows', () => {
      const catalogs = {
        dossier_transitions: { draft: ['due_diligence', 'stipulated'], archived: [] },
      } as never;

      expect(nextStatuses(catalogs, 'draft')).toEqual(['due_diligence']);
      expect(nextStatuses(catalogs, 'archived')).toEqual([]);
      expect(nextStatuses(null, 'draft')).toEqual([]);
    });

    it('knows the stipulated states', () => {
      expect(isStipulated('draft')).toBe(false);
      expect(isStipulated('stipulated')).toBe(true);
      expect(isStipulated('transcribed')).toBe(true);
    });

    it('releases an escrow only once the transcription was verified clean', () => {
      const base = { status: 'release_authorized', clean_transcription_verified_at: null };

      expect(isReleasable(base as never)).toBe(false);
      expect(
        isReleasable({ ...base, clean_transcription_verified_at: '2028-03-01T10:00:00Z' } as never),
      ).toBe(true);
      expect(
        isReleasable({
          status: 'held',
          clean_transcription_verified_at: '2028-03-01T10:00:00Z',
        } as never),
      ).toBe(false);
    });
  });

  describe('colours', () => {
    it('maps the states to tag colours', () => {
      expect(dossierColor('draft')).toBe('default');
      expect(dossierColor('transcribed')).toBe('green');
      expect(muiColor('transcribed_clean')).toBe('green');
      expect(muiColor('rejected' as never)).toBe('red');
      expect(riskColor('high')).toBe('red');
      expect(riskColor('medium')).toBe('gold');
      expect(riskColor('low')).toBe('green');
      expect(escrowColor('released')).toBe('green');
      expect(escrowColor('release_authorized')).toBe('blue');
      expect(escrowColor('held')).toBe('gold');
    });

    it('colours the days left to the MUI deadline', () => {
      expect(deadlineColor(-1)).toBe('red');
      expect(deadlineColor(0)).toBe('gold');
      expect(deadlineColor(7)).toBe('gold');
      expect(deadlineColor(8)).toBe('default');
    });
  });
});

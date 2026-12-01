import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { board, debtPosition } from './pagopa-ebill.testing';
import {
  amountToCents,
  attempt,
  canRedispatch,
  canTriggerFallback,
  centsToAmount,
  chainOf,
  daysUntil,
  errorKey,
  errorText,
  failureOf,
  formatNoticeNumber,
  formatOfFile,
  gpdColor,
  isCancellable,
  isFullyLinked,
  isIbanShape,
  isManuallyReconcilable,
  isPublishable,
  linkOfNotice,
  reconStateOf,
  splitRuleProblems,
  splitsTotal,
  txColor,
} from './pagopa-ebill.util';

const problem = (body: object, status = 422) => new HttpErrorResponse({ status, error: body });

describe('pagopa ebill util', () => {
  it('converts amounts between cents and the currency unit', () => {
    expect(centsToAmount(12_550)).toBe(125.5);
    expect(centsToAmount(null)).toBe(0);
    expect(amountToCents(125.5)).toBe(12_550);
    expect(amountToCents('0.1')).toBe(10);
    expect(amountToCents('abc')).toBe(0);
  });

  it('prints the notice number in groups of four', () => {
    expect(formatNoticeNumber('302012345678901234')).toBe('3020 1234 5678 9012 34');
    expect(formatNoticeNumber(null)).toBe('');
  });

  it('adds up the amounts of the transfers', () => {
    expect(
      splitsTotal([
        { iban: 'a', label: '', kind: 'primary', amount_cents: 100 },
        { iban: 'b', label: '', kind: 'tefa', amount_cents: 50 },
      ]),
    ).toBe(150);
  });

  it('recognises the shape of an IBAN', () => {
    expect(isIbanShape('IT60 X054 2811 1010 0000 0123 456')).toBe(true);
    expect(isIbanShape('12345')).toBe(false);
  });

  it('reports the problems of a list of split rules', () => {
    const valid = {
      iban: 'IT60X0542811101000000123456',
      label: 'Ente',
      kind: 'primary' as const,
      percentage: 60,
    };
    expect(splitRuleProblems([valid])).toEqual([]);
    expect(splitRuleProblems([{ ...valid, iban: 'xx' }])).toContain('PAGOPA.CONFIG.splitIbanInvalid');
    expect(splitRuleProblems([valid, { ...valid, percentage: 50 }])).toContain(
      'PAGOPA.CONFIG.splitPercentOver',
    );
    expect(
      splitRuleProblems(Array.from({ length: 6 }, () => ({ ...valid, percentage: 0 }))),
    ).toContain('PAGOPA.CONFIG.splitTooMany');
  });

  describe('outcomes', () => {
    it('takes the code, the localised message and the context of the problem', () => {
      const outcome = failureOf(
        problem({ code: 'debt_position_not_found', detail: 'Missing', context: { iuv: '1', none: null } }),
      );
      expect(outcome).toEqual({
        ok: false,
        code: 'debt_position_not_found',
        message: 'Missing',
        context: { iuv: '1' },
      });
    });

    it('falls back to the first field error', () => {
      expect(failureOf(problem({ errors: { amount: ['Too low'] } })).message).toBe('Too low');
      expect(failureOf(new Error('boom'))).toEqual({ ok: false, code: null, message: null, context: {} });
    });

    it('turns a rejected write into an outcome', async () => {
      expect((await attempt(() => Promise.resolve())).ok).toBe(true);
      expect((await attempt(() => Promise.reject(problem({ code: 'x' })))).code).toBe('x');
    });

    it('shows the dictionary text of the code, then the API message, then the generic text', () => {
      const dictionary: Record<string, string> = {
        'PAGOPA.ERR.known': 'Known',
        'PAGOPA.FEEDBACK.unknown': 'Generic',
      };
      const translate = (key: string) => dictionary[key] ?? key;
      expect(errorText({ ok: false, code: 'known', message: 'api', context: {} }, translate, 'PAGOPA')).toBe('Known');
      expect(errorText({ ok: false, code: 'other', message: 'api', context: {} }, translate, 'PAGOPA')).toBe('api');
      expect(errorText({ ok: false, code: null, message: null, context: {} }, translate, 'PAGOPA')).toBe('Generic');
      expect(errorKey('abc', 'EBILL_HUB')).toBe('EBILL_HUB.ERR.abc');
      expect(errorKey(null, 'EBILL_HUB')).toBe('EBILL_HUB.FEEDBACK.unknown');
    });
  });

  describe('board', () => {
    it('finds the link and the state of a notice', () => {
      const data = board();
      expect(linkOfNotice(data, 'dp-1')?.receipt_id).toBe('rt-1');
      expect(reconStateOf(data, 'dp-1')).toBe('partial');
      expect(reconStateOf(data, 'unknown')).toBe('open');
      expect(chainOf(data, 'dp-1')).toEqual({ receipt: 'rt-1', flow: 'fl-1', credit: null });
    });

    it('gives the automatic check only to a notice whose whole chain is linked', () => {
      const chain = { debt_position_id: 'a', receipt_id: 'r', flow_id: 'f', credit_id: 'c' } as const;
      expect(isFullyLinked({ ...chain, state: 'reconciled' })).toBe(true);
      expect(isFullyLinked({ ...chain, credit_id: null, state: 'reconciled' })).toBe(false);
      expect(isFullyLinked({ ...chain, state: 'partial' })).toBe(false);
      expect(isFullyLinked(null)).toBe(false);
    });

    it('decides which actions a notice allows', () => {
      expect(isPublishable(debtPosition({ gpd_sync_status: 'draft' }))).toBe(true);
      expect(isPublishable(debtPosition({ gpd_sync_status: 'published' }))).toBe(false);
      expect(isCancellable(debtPosition())).toBe(true);
      expect(isCancellable(debtPosition({ payment_status: 'paid_rt' }))).toBe(false);
      expect(isCancellable(debtPosition({ gpd_sync_status: 'cancelled' }))).toBe(false);
      expect(isManuallyReconcilable('discrepancy')).toBe(true);
      expect(isManuallyReconcilable('reconciled_ledger')).toBe(false);
    });
  });

  describe('ebill', () => {
    it('allows the re-dispatch after a rejection or a fallback only', () => {
      expect(canRedispatch('rejected')).toBe(true);
      expect(canRedispatch('fallback_triggered')).toBe(true);
      expect(canRedispatch('paid')).toBe(false);
    });

    it('allows the fallback until the debtor approves or pays', () => {
      expect(canTriggerFallback('delivered_to_ebanking')).toBe(true);
      expect(canTriggerFallback('rejected')).toBe(true);
      expect(canTriggerFallback('approved_for_payment')).toBe(false);
      expect(canTriggerFallback('paid')).toBe(false);
      expect(canTriggerFallback('fallback_triggered')).toBe(false);
    });

    it('counts the days to the expiry of a certificate', () => {
      const today = new Date(2028, 2, 1);
      expect(daysUntil('2028-03-31', today)).toBe(30);
      expect(daysUntil('2028-02-28', today)).toBe(-2);
      expect(daysUntil(null, today)).toBeNull();
    });
  });

  it('colours the statuses and keeps a neutral colour for the rest', () => {
    expect(gpdColor('published')).toBe('green');
    expect(gpdColor('draft')).toBe('default');
    expect(txColor('paid')).toBe('green');
    expect(txColor('rejected')).toBe('red');
    expect(txColor('queued')).toBe('default');
  });

  it('reads the format of an upload from its extension', () => {
    expect(formatOfFile('flow.JSON')).toBe('json');
    expect(formatOfFile('flow.xml')).toBe('xml');
  });
});

import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  apiErrorMessage,
  countdownKey,
  daysUntil,
  envelopeFileName,
  fillTemplate,
  formatBytes,
  initials,
  isDeliveryReceipt,
  isFailureReceipt,
  isSwissProvider,
  receiptTone,
  scopeToFilter,
  shieldIcon,
  shieldTone,
  shortHash,
  urgencyColor,
} from './certified-mail.util';

describe('certified mail helpers', () => {
  it('maps the signature status to a shield tone and icon', () => {
    expect(shieldTone('valid')).toBe('valid');
    expect(shieldTone('invalid')).toBe('invalid');
    for (const status of ['expired_cert', 'untrusted_ca', 'missing_signature'] as const) {
      expect(shieldTone(status)).toBe('warning');
    }
    expect(shieldIcon('valid')).toContain('shield');
    expect(shieldIcon('invalid')).not.toBe(shieldIcon('warning'));
  });

  it('tells the Swiss platforms from the Italian PEC', () => {
    expect(isSwissProvider('pec_it')).toBe(false);
    expect(isSwissProvider('incamail_ch')).toBe(true);
    expect(isSwissProvider('privasphere_ch')).toBe(true);
  });

  it('classifies the receipts', () => {
    expect(isFailureReceipt('mancata_consegna')).toBe(true);
    expect(isFailureReceipt('delivery_failure')).toBe(true);
    expect(isFailureReceipt('avvenuta_consegna')).toBe(false);
    expect(isDeliveryReceipt('delivery_receipt')).toBe(true);
    expect(receiptTone(null)).toBe('default');
    expect(receiptTone('avvenuta_consegna')).toBe('success');
    expect(receiptTone('rilevazione_virus')).toBe('error');
    expect(receiptTone('accettazione')).toBe('processing');
  });

  it('colours the traffic light', () => {
    expect(urgencyColor('critical_red')).toBe('red');
    expect(urgencyColor('warning_amber')).toBe('orange');
    expect(urgencyColor('normal_green')).toBe('green');
    expect(urgencyColor(null)).toBe('default');
  });

  it('counts the days to a deadline and builds the countdown key', () => {
    const now = new Date('2026-11-27T10:00:00Z');

    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil('2026-11-30T10:00:00Z', now)).toBe(3);
    expect(daysUntil('2026-11-25T10:00:00Z', now)).toBe(-2);
    expect(countdownKey(null).key).toBe('certifiedMail.countdown.none');
    expect(countdownKey(-2)).toEqual({
      key: 'certifiedMail.countdown.overdue',
      params: { days: 2 },
    });
    expect(countdownKey(0).key).toBe('certifiedMail.countdown.today');
    expect(countdownKey(5)).toEqual({ key: 'certifiedMail.countdown.days', params: { days: 5 } });
  });

  it('formats names, sizes and hashes', () => {
    expect(initials('Mario Rossi')).toBe('MR');
    expect(initials('  ')).toBe('?');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(shortHash(null)).toBe('');
    expect(shortHash('a'.repeat(64))).toHaveLength(12 + 1 + 8);
  });

  it('names the evidence files', () => {
    expect(envelopeFileName('12345678-aaaa', 'eml')).toBe('message-12345678.eml');
    expect(envelopeFileName('12345678-aaaa', 'daticert')).toBe('daticert-12345678.xml');
    expect(envelopeFileName('12345678-aaaa', 'signature')).toBe('smime-12345678.p7s');
  });

  it('translates the inbox scope to API filters', () => {
    expect(scopeToFilter('all')).toEqual({ account_id: null, provider_type: null });
    expect(scopeToFilter('provider:pec_it')).toEqual({ account_id: null, provider_type: 'pec_it' });
    expect(scopeToFilter('account:abc')).toEqual({ account_id: 'abc', provider_type: null });
  });

  it('fills the template placeholders and keeps the unknown ones', () => {
    expect(
      fillTemplate('Case {{case_number}} / {{ authority }} / {{x}}', {
        case_number: '12',
        authority: 'UEF',
      }),
    ).toBe('Case 12 / UEF / {{x}}');
  });

  it('reads the message of a failed request', () => {
    const validation = new HttpErrorResponse({
      status: 422,
      error: { errors: { name: ['Required'] } },
    });
    const problem = new HttpErrorResponse({ status: 403, error: { detail: 'Read only' } });

    expect(apiErrorMessage(validation)).toBe('Required');
    expect(apiErrorMessage(problem)).toBe('Read only');
    expect(apiErrorMessage(new Error('x'))).toBeNull();
  });
});

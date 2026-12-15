import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  allowedModes,
  batchStatusColor,
  blankToNull,
  CR_OK,
  errorKey,
  failureOf,
  fileNameOf,
  isFactoring,
  isFinancing,
  isValidBic,
  isValidIban,
  itemStatusColor,
  mandateStatusColor,
  needsAbiCab,
  needsMandate,
  normalizeIban,
  problemOf,
  progressColor,
  progressStatus,
  riskColor,
  saveBlob,
  sumAmounts,
  todayParam,
  toNumber,
  trafficColor,
} from './collection-remittances.util';

describe('collection remittances util', () => {
  it('builds the translation key of an error code', () => {
    expect(errorKey('credit_line_exceeded')).toBe('collections.error.credit_line_exceeded');
    expect(errorKey(null)).toBe('collections.error.generic');
  });

  it('validates the IBAN checksum and ignores spaces and case', () => {
    expect(normalizeIban('de89 3704 0044 0532 0130 00')).toBe('DE89370400440532013000');
    expect(isValidIban('DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(isValidIban('DE89370400440532013001')).toBe(false);
    expect(isValidIban('')).toBe(false);
  });

  it('validates the BIC', () => {
    expect(isValidBic('COBADEFF')).toBe(true);
    expect(isValidBic('COBADEFFXXX')).toBe(true);
    expect(isValidBic('XX')).toBe(false);
  });

  it('sums decimal amounts without float drift', () => {
    expect(sumAmounts(['0.10', '0.20', 0.3, null, undefined])).toBe('0.60');
    expect(sumAmounts([])).toBe('0.00');
  });

  it('adds days to a date string', () => {
    expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
    expect(todayParam(new Date(2027, 2, 9))).toBe('2027-03-09');
  });

  it('knows what each batch type needs', () => {
    expect(needsAbiCab('CBI_RIBA')).toBe(true);
    expect(needsAbiCab('SEPA_SDD_PAIN_008')).toBe(false);
    expect(needsMandate('SEPA_SDD_PAIN_008')).toBe(true);
    expect(needsMandate('CH_LSV_PLUS')).toBe(true);
    expect(needsMandate('CBI_RIBA')).toBe(false);
    expect(isFinancing('INVOICE_ADVANCE_SBF')).toBe(true);
    expect(isFactoring('FACTORING_PRO_SOLVENDO')).toBe(true);
    expect(isFactoring('CBI_RIBA')).toBe(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('limits the accounting modes by batch type', () => {
    expect([...allowedModes('CBI_RIBA')]).toEqual(['AFTER_COLLECTION', 'SUBJECT_TO_COLLECTION']);
    expect([...allowedModes('SEPA_SDD_PAIN_008')]).toEqual([
      'AFTER_COLLECTION',
      'SUBJECT_TO_COLLECTION',
    ]);
    expect([...allowedModes('CH_LSV_PLUS')]).toEqual(['AFTER_COLLECTION', 'SUBJECT_TO_COLLECTION']);
    expect([...allowedModes('CH_POSTFINANCE_BDD')]).toEqual([
      'AFTER_COLLECTION',
      'SUBJECT_TO_COLLECTION',
    ]);
    expect([...allowedModes('INVOICE_ADVANCE_SBF')]).toEqual(['SUBJECT_TO_COLLECTION']);
    expect([...allowedModes('FACTORING_PRO_SOLUTO')]).toEqual(['PRO_SOLUTO']);
    expect([...allowedModes('FACTORING_PRO_SOLVENDO')]).toEqual(['PRO_SOLVENDO']);
    expect([...allowedModes(null)]).toEqual([]);
  });

  it('parses API problems from objects and Blobs and builds outcomes', async () => {
    expect(CR_OK.ok).toBe(true);
    expect(await problemOf(new Error('boom'))).toBeNull();
    expect(await problemOf(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();

    const jsonBlob = new Blob([JSON.stringify({ code: 'invalid_iban', detail: 'Bad IBAN' })], {
      type: 'application/json',
    });
    expect(await problemOf(new HttpErrorResponse({ status: 422, error: jsonBlob }))).toEqual({
      code: 'invalid_iban',
      detail: 'Bad IBAN',
    });

    const badBlob = new Blob(['not-json']);
    expect(await problemOf(new HttpErrorResponse({ status: 500, error: badBlob }))).toBeNull();

    const outcome = await failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'validation',
          errors: { iban: ['IBAN is invalid'] },
          context: { field: 'iban' },
        },
      }),
    );
    expect(outcome).toEqual({
      ok: false,
      errorKey: 'collections.error.validation',
      detail: 'IBAN is invalid',
      errors: { iban: ['IBAN is invalid'] },
      context: { field: 'iban' },
    });

    const fallbackOutcome = await failureOf(
      new HttpErrorResponse({ status: 400, error: { detail: 'Rejected' } }),
    );
    expect(fallbackOutcome.detail).toBe('Rejected');
    expect(fallbackOutcome.errorKey).toBe('collections.error.generic');
  });

  it('converts numbers and blanks', () => {
    expect(toNumber(null)).toBeNull();
    expect(toNumber('')).toBeNull();
    expect(toNumber('abc')).toBeNull();
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber(7)).toBe(7);

    expect(blankToNull(null)).toBeNull();
    expect(blankToNull('   ')).toBeNull();
    expect(blankToNull(' ok ')).toBe('ok');
  });

  it('maps traffic lights, progress, batches, items, mandates, and risks to colours', () => {
    expect(trafficColor('RED')).toBe('red');
    expect(trafficColor('AMBER')).toBe('orange');
    expect(trafficColor('GREEN')).toBe('green');
    expect(trafficColor(null)).toBe('green');

    expect(progressStatus(95)).toBe('exception');
    expect(progressStatus(75)).toBe('active');
    expect(progressStatus(50)).toBe('success');

    expect(progressColor('RED')).toBe('#cf1322');
    expect(progressColor('AMBER')).toBe('#fa8c16');
    expect(progressColor('GREEN')).toBe('#52c41a');
    expect(progressColor(null)).toBe('#52c41a');

    expect(batchStatusColor('SETTLED')).toBe('green');
    expect(batchStatusColor('CLOSED_WITH_UNPAIDS')).toBe('red');
    expect(batchStatusColor('PARTIALLY_SETTLED')).toBe('gold');
    expect(batchStatusColor('SUBMITTED_TO_BANK')).toBe('blue');
    expect(batchStatusColor('FILE_GENERATED')).toBe('cyan');
    expect(batchStatusColor('VALIDATED')).toBe('cyan');
    expect(batchStatusColor('DRAFT')).toBe('default');

    expect(itemStatusColor('COLLECTED')).toBe('green');
    expect(itemStatusColor('UNPAID_RETURNED')).toBe('red');
    expect(itemStatusColor('RECALLED')).toBe('volcano');
    expect(itemStatusColor('PRESENTED')).toBe('blue');
    expect(itemStatusColor('PENDING')).toBe('default');

    expect(mandateStatusColor('ACTIVE')).toBe('green');
    expect(mandateStatusColor('PENDING_SIGNATURE')).toBe('gold');
    expect(mandateStatusColor('SUSPENDED')).toBe('orange');
    expect(mandateStatusColor('REVOKED')).toBe('red');
    expect(mandateStatusColor('EXPIRED')).toBe('default');
    expect(mandateStatusColor('DRAFT' as never)).toBe('blue');

    expect(riskColor('BLOCKED')).toBe('red');
    expect(riskColor('HIGH')).toBe('volcano');
    expect(riskColor('MEDIUM')).toBe('gold');
    expect(riskColor('LOW')).toBe('green');
    expect(riskColor(null)).toBe('green');
  });

  it('saves blobs and resolves download filenames', () => {
    const createUrl = vi.fn().mockReturnValue('blob:cr');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });

    const click = vi.fn();
    const remove = vi.fn();
    const link = { href: '', download: '', click, remove };
    vi.spyOn(document, 'createElement').mockReturnValue(link as unknown as HTMLElement);
    vi.spyOn(document.body, 'appendChild').mockImplementation((node) => node);

    saveBlob(new Blob(['xml']), 'pain.xml');
    expect(link.download).toBe('pain.xml');
    expect(click).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:cr');

    expect(fileNameOf(42, 'main', 'custom.xml')).toBe('custom.xml');
    expect(fileNameOf(42, 'main', null)).toBe('remittance-000042-main.xml');
    expect(fileNameOf(42, 'cession_bordereau', null)).toBe(
      'remittance-000042-cession_bordereau.txt',
    );
  });
});

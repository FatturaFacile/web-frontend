import { describe, expect, it } from 'vitest';
import {
  addDays,
  allowedModes,
  errorKey,
  isFactoring,
  isFinancing,
  isValidBic,
  isValidIban,
  needsAbiCab,
  needsMandate,
  normalizeIban,
  sumAmounts,
  todayParam,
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

  it('limits the accounting modes by batch type', () => {
    expect([...allowedModes('CBI_RIBA')]).toEqual(['AFTER_COLLECTION', 'SUBJECT_TO_COLLECTION']);
    expect([...allowedModes('FACTORING_PRO_SOLUTO')]).toEqual(['PRO_SOLUTO']);
    expect([...allowedModes(null)]).toEqual([]);
  });
});

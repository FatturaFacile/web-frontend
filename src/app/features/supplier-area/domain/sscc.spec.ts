import { describe, expect, it } from 'vitest';
import { gs1CheckDigit, isValidSscc, normalizeSscc, ssccForPayload } from './sscc';

describe('SSCC (GS1 mod 10)', () => {
  it.each(['106141411234567897', '006141411234567890', '306141410000000013'])('accepts the valid SSCC %s', (sscc) => {
    expect(isValidSscc(sscc)).toBe(true);
  });

  it('computes the check digit from the right with weights 3 and 1', () => {
    expect(gs1CheckDigit('10614141123456789')).toBe(7);
    expect(gs1CheckDigit('00614141123456789')).toBe(0);
    expect(gs1CheckDigit('30614141000000001')).toBe(3);
  });

  it.each([
    ['wrong check digit', '106141411234567898'],
    ['17 digits', '10614141123456789'],
    ['19 digits', '1061414112345678971'],
    ['letters', '10614141123456789A'],
    ['empty', ''],
  ])('rejects %s', (_label, value) => {
    expect(isValidSscc(value)).toBe(false);
  });

  it('accepts the printed form with the (00) identifier, spaces and dashes', () => {
    expect(isValidSscc('(00) 1 0614141 123456789 7')).toBe(true);
    expect(isValidSscc('1-0614141-123456789-7')).toBe(true);
  });

  it('accepts the 20 digit scanned form (00 + SSCC)', () => {
    expect(isValidSscc('00106141411234567897')).toBe(true);
    expect(normalizeSscc('00106141411234567897')).toBe('106141411234567897');
  });

  it('sends the 18 digits the server stores', () => {
    expect(ssccForPayload('(00) 106141411234567897')).toBe('106141411234567897');
  });

  it('refuses to compute a check digit of non digits', () => {
    expect(() => gs1CheckDigit('12a')).toThrow();
    expect(() => gs1CheckDigit('')).toThrow();
  });
});

import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import {
  cigValidator,
  cupValidator,
  ipaCodeValidator,
  isValidCig,
  isValidCup,
  isValidIpaCode,
  isValidNsoEndpoint,
  isValidRecipientCode,
  normalizeCode,
  nsoEndpointValidator,
  paErrorOf,
  recipientCodeValidator,
} from './pa-codes';

describe('PA code rules', () => {
  it('accepts a CIG of 10 alphanumeric characters only', () => {
    expect(isValidCig('Z1A2B3C4D5')).toBe(true);
    expect(isValidCig('z1a2b3c4d5')).toBe(true);
    expect(isValidCig('Z1A2B3C4D')).toBe(false);
    expect(isValidCig('Z1A2B3C4D56')).toBe(false);
    expect(isValidCig('Z1A2B3C4D-')).toBe(false);
    expect(isValidCig(null)).toBe(false);
  });

  it('accepts a CUP of 15 characters starting with a letter', () => {
    expect(isValidCup('B12C34567890123')).toBe(true);
    expect(isValidCup('112C34567890123')).toBe(false);
    expect(isValidCup('B12C3456789012')).toBe(false);
    expect(isValidCup('B12C345678901234')).toBe(false);
  });

  it('accepts an IPA office code of 6 alphanumeric characters', () => {
    expect(isValidIpaCode('UF1234')).toBe(true);
    expect(isValidIpaCode(' uf1234 ')).toBe(true);
    expect(isValidIpaCode('UF123')).toBe(false);
    expect(isValidIpaCode('UF12345')).toBe(false);
    expect(isValidIpaCode('UF 123')).toBe(false);
  });

  it('accepts a PEPPOL NSO endpoint as scheme:identifier', () => {
    expect(isValidNsoEndpoint('0201:ABC123')).toBe(true);
    expect(isValidNsoEndpoint('0201:a.b_c-9')).toBe(true);
    expect(isValidNsoEndpoint('201:ABC')).toBe(false);
    expect(isValidNsoEndpoint('0201:')).toBe(false);
    expect(isValidNsoEndpoint('0201:AB C')).toBe(false);
  });

  it('upper-cases and trims a code, and turns an empty one into null', () => {
    expect(normalizeCode(' ab12 ')).toBe('AB12');
    expect(normalizeCode('   ')).toBeNull();
    expect(normalizeCode(null)).toBeNull();
  });

  it('takes 6 characters for a public administration and 7 for a private party', () => {
    expect(isValidRecipientCode('UF1234', true)).toBe(true);
    expect(isValidRecipientCode('UF1234', false)).toBe(false);
    expect(isValidRecipientCode('ABCDEFG', false)).toBe(true);
    expect(isValidRecipientCode('ABCDEFG', true)).toBe(false);
  });
});

describe('PA form validators', () => {
  it('leave an empty field to the required rule', () => {
    for (const validator of [cigValidator, cupValidator, ipaCodeValidator, nsoEndpointValidator]) {
      expect(validator(new FormControl(''))).toBeNull();
      expect(validator(new FormControl(null))).toBeNull();
    }
  });

  it('name the broken rule', () => {
    expect(cigValidator(new FormControl('short'))).toEqual({ paCig: true });
    expect(cupValidator(new FormControl('short'))).toEqual({ paCup: true });
    expect(ipaCodeValidator(new FormControl('short'))).toEqual({ paIpaCode: true });
    expect(nsoEndpointValidator(new FormControl('short'))).toEqual({ paNsoEndpoint: true });
  });

  it('follow the public administration flag for the recipient code', () => {
    let publicAdministration = false;
    const validator = recipientCodeValidator(() => publicAdministration);

    expect(validator(new FormControl('UF1234'))).toEqual({ sdiCode: true });
    publicAdministration = true;
    expect(validator(new FormControl('UF1234'))).toBeNull();
    expect(validator(new FormControl('ABCDEFG'))).toEqual({ sdiCode: true });
  });

  it('report the first PA error of a control', () => {
    const control = new FormControl('x', cigValidator);

    expect(paErrorOf(control)).toBe('paCig');
    expect(paErrorOf(new FormControl('Z1A2B3C4D5', cigValidator))).toBeNull();
    expect(paErrorOf(null)).toBeNull();
  });
});

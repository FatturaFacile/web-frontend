import { describe, expect, it } from 'vitest';
import { parseDecimal } from './parse-decimal';

describe('parseDecimal', () => {
  it.each(['it-IT', 'it-CH', 'de-CH', 'fr-CH', 'en'])(
    'reads "1.234,50" as 1234.5 in %s, never as 1.2345',
    (locale) => {
      expect(parseDecimal('1.234,50', locale)).toBe(1234.5);
    },
  );

  it.each([
    ['1,234.50', 'en', 1234.5],
    ['1,234.50', 'it-IT', 1234.5],
    ["1'234.50", 'it-CH', 1234.5],
    ['1’234.50', 'de-CH', 1234.5],
    ['1 234,50', 'fr-CH', 1234.5],
    ['1\u00a0234,50', 'fr-CH', 1234.5],
    ['1\u202f234,50', 'fr-CH', 1234.5],
    ['  42  ', 'en', 42],
    ['-12,5', 'it-IT', -12.5],
    ["- 1'000", 'it-CH', -1000],
    ['1.234.567', 'en', 1234567],
    ['1,234,567', 'it-IT', 1234567],
    ['1.234.567,89', 'de-CH', 1234567.89],
    ['1,234,567.89', 'en', 1234567.89],
    ['.5', 'it-CH', 0.5],
    [',5', 'it-CH', 0.5],
    ['5.', 'it-CH', 5],
    ['1.234,', 'it-IT', 1234],
    ['007', 'en', 7],
  ])('reads %j in %s as %s', (input, locale, expected) => {
    expect(parseDecimal(input, locale)).toBe(expected);
  });

  it.each([
    ['1.234', 'it-IT', 1234],
    ['1.234', 'en', 1.234],
    ['1.234', 'it-CH', 1.234],
    ['1,234', 'en', 1234],
    ['1,234', 'en-GB', 1234],
    ['1,234', 'it-IT', 1.234],
    ['1,234', 'de-CH', 1.234],
    ['123.456', 'it-IT', 123456],
    ['1234.567', 'it-IT', 1234.567],
    ['0.123', 'it-IT', 0.123],
    ['0,123', 'en', 0.123],
    ['1.23', 'it-IT', 1.23],
    ['1.2345', 'it-IT', 1.2345],
  ])('treats the single separator of %j in %s as %s', (input, locale, expected) => {
    expect(parseDecimal(input, locale)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    '-',
    '.',
    ',',
    'abc',
    '12a',
    '1e5',
    '+5',
    '--5',
    '5-',
    'CHF 10',
    '1.23.456',
    '1,23,456',
    '1234.567.890',
    '0.123.456',
    '12,34.5',
    '1234,567.89',
    '1.234,5,6',
    ',1.5',
    '0.123,45',
  ])('refuses %j', (input) => {
    expect(parseDecimal(input, 'en')).toBeNull();
  });

  it('refuses a missing value and a number too large to represent', () => {
    expect(parseDecimal(null, 'en')).toBeNull();
    expect(parseDecimal(undefined, 'en')).toBeNull();
    expect(parseDecimal('9'.repeat(400), 'en')).toBeNull();
  });

  it('never returns a negative zero', () => {
    expect(Object.is(parseDecimal('-0', 'en'), 0)).toBe(true);
  });
});

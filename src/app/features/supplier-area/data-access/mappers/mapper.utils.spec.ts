import { describe, expect, it } from 'vitest';
import { blankToNull, decimalString, oneOf, oneOfOrNull, toNumber, toNumberOr } from './mapper.utils';

describe('mapper utils', () => {
  it('reads decimal strings of the API as numbers', () => {
    expect(toNumber('2.7500')).toBe(2.75);
    expect(toNumber(3)).toBe(3);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber('abc')).toBeNull();
    expect(toNumberOr('x', 7)).toBe(7);
  });

  it('writes numbers as plain decimal strings', () => {
    expect(decimalString(2.5)).toBe('2.5');
    expect(decimalString(1 / 3)).toBe('0.3333');
    expect(decimalString(10)).toBe('10');
  });

  it('accepts only the values the API may answer', () => {
    expect(oneOf('b', ['a', 'b'] as const, 'a')).toBe('b');
    expect(oneOf('z', ['a', 'b'] as const, 'a')).toBe('a');
    expect(oneOfOrNull('z', ['a', 'b'] as const)).toBeNull();
    expect(oneOfOrNull('a', ['a', 'b'] as const)).toBe('a');
  });

  it('turns blank text into null', () => {
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(undefined)).toBeNull();
    expect(blankToNull('x')).toBe('x');
  });
});

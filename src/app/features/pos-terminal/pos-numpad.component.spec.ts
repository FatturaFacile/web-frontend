import { describe, expect, it } from 'vitest';
import { applyNumpadKey } from './pos-numpad.component';

describe('applyNumpadKey', () => {
  const press = (
    keys: Parameters<typeof applyNumpadKey>[1][],
    options?: Parameters<typeof applyNumpadKey>[2],
  ): string => keys.reduce((value, key) => applyNumpadKey(value, key, options), '');

  it('types digits and one decimal point', () => {
    expect(press(['1', '2', '.', '5'])).toBe('12.5');
    expect(press(['1', '.', '2', '.', '3'])).toBe('1.23');
    expect(press(['.', '5'])).toBe('0.5');
  });

  it('limits the decimals', () => {
    expect(press(['1', '.', '2', '3', '4'])).toBe('1.23');
    expect(press(['1', '.', '2', '3', '4'], { allowDecimal: true, maxDecimals: 4 })).toBe('1.234');
  });

  it('ignores the decimal point for integer entries', () => {
    expect(press(['1', '.', '5'], { allowDecimal: false, maxDecimals: 0 })).toBe('15');
  });

  it('does not keep a leading zero', () => {
    expect(press(['0', '0', '7'])).toBe('7');
  });

  it('deletes and clears', () => {
    expect(press(['1', '2', 'back'])).toBe('1');
    expect(press(['1', '2', 'clear'])).toBe('');
    expect(press(['back'])).toBe('');
  });

  it('caps the length', () => {
    expect(press(Array.from({ length: 20 }, () => '9' as const))).toHaveLength(12);
  });
});

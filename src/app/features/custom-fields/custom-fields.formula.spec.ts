import { describe, expect, it } from 'vitest';
import {
  evaluateFormula,
  FORMULA_FUNCTIONS,
  FormulaError,
  formulaVariables,
} from './custom-fields.formula';

describe('custom field formulas', () => {
  it('follows the usual precedence and parentheses', () => {
    expect(evaluateFormula('1 + 2 * 3', {})).toBe(7);
    expect(evaluateFormula('(1 + 2) * 3', {})).toBe(9);
    expect(evaluateFormula('10 / 4', {})).toBe(2.5);
    expect(evaluateFormula('10 % 4', {})).toBe(2);
    expect(evaluateFormula('2 * -3', {})).toBe(-6);
  });

  it('reads variables by dotted path and counts a missing one as zero', () => {
    const context = { total_net: 200, custom: { discount: 10 } };

    expect(evaluateFormula('total_net - custom.discount', context)).toBe(190);
    expect(evaluateFormula('total_net + missing', context)).toBe(200);
  });

  it('gives no value for a division by zero', () => {
    expect(evaluateFormula('5 / 0', {})).toBeNull();
  });

  it('compares and combines booleans', () => {
    expect(evaluateFormula('3 > 2 and 2 >= 2', {})).toBe(true);
    expect(evaluateFormula('3 < 2 or 1 == 2', {})).toBe(false);
    expect(evaluateFormula('!(1 == 2)', {})).toBe(true);
    expect(evaluateFormula('"a" != "b"', {})).toBe(true);
  });

  it('runs the whitelisted functions', () => {
    expect(evaluateFormula('round(2.456, 2)', {})).toBe(2.46);
    expect(evaluateFormula('ceil(2.1)', {})).toBe(3);
    expect(evaluateFormula('floor(2.9)', {})).toBe(2);
    expect(evaluateFormula('abs(-4)', {})).toBe(4);
    expect(evaluateFormula('min(4, 2, 9)', {})).toBe(2);
    expect(evaluateFormula('max(4, 2, 9)', {})).toBe(9);
    expect(evaluateFormula('sum(1, 2, 3)', {})).toBe(6);
    expect(evaluateFormula('if(1 > 2, "yes", "no")', {})).toBe('no');
    expect(evaluateFormula('coalesce(missing, 0, 5)', {})).toBe(0);
    expect(evaluateFormula('concat("A", "-", 7)', {})).toBe('A-7');
    expect(evaluateFormula('upper("abc")', {})).toBe('ABC');
    expect(evaluateFormula('lower("ABC")', {})).toBe('abc');
    expect(evaluateFormula('len("abcd")', {})).toBe(4);
    expect(evaluateFormula('days_between("2027-01-01", "2027-01-31")', {})).toBe(30);
  });

  it('offers the same function list as the API', () => {
    expect([...FORMULA_FUNCTIONS].sort()).toEqual(
      [
        'abs',
        'ceil',
        'coalesce',
        'concat',
        'days_between',
        'floor',
        'if',
        'len',
        'lower',
        'max',
        'min',
        'round',
        'sum',
        'upper',
      ].sort(),
    );
  });

  it('refuses anything outside the grammar instead of running it', () => {
    for (const expression of [
      '',
      'system("id")',
      'a +',
      'round(1, 2',
      '"abc',
      '1 # 2',
      'eval("1")',
      'constructor.constructor("x")()',
    ]) {
      expect(() => evaluateFormula(expression, {}), expression).toThrow(FormulaError);
    }
  });

  it('does not reach the prototype chain through a variable', () => {
    expect(evaluateFormula('constructor', {})).toBeNull();
    expect(evaluateFormula('__proto__.polluted', {})).toBeNull();
  });

  it('lists the variables read once each and reports a syntax error', () => {
    expect(
      formulaVariables('total_net + custom.a * custom.a - if(x > 1, y, 0)').variables.sort(),
    ).toEqual(['custom.a', 'total_net', 'x', 'y']);
    expect(formulaVariables('1 +').error).not.toBeNull();
    expect(formulaVariables('1 + 2').error).toBeNull();
  });
});

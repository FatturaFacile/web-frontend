import { describe, expect, it } from 'vitest';
import { buildExpression, isPlausibleExpression, parseExpression } from './expression-builder';

describe('expression builder', () => {
  it('builds a comparison with a quoted string, a number and a boolean', () => {
    expect(
      buildExpression([
        { path: 'Document.Currency', operator: '==', value: 'EUR', valueType: 'string' },
      ]),
    ).toBe("Document.Currency == 'EUR'");
    expect(
      buildExpression([
        { path: 'Document.Totals.GrandTotal', operator: '>=', value: '1000', valueType: 'number' },
      ]),
    ).toBe('Document.Totals.GrandTotal >= 1000');
    expect(
      buildExpression([
        { path: 'Document.SplitPayment', operator: '==', value: 'true', valueType: 'boolean' },
      ]),
    ).toBe('Document.SplitPayment == true');
  });

  it('joins the rules and escapes quotes in values', () => {
    const rules = [
      { path: 'Document.Currency', operator: '==', value: 'EUR', valueType: 'string' },
      { path: 'Document.Customer.Country', operator: '!=', value: "C'H", valueType: 'string' },
    ] as const;
    expect(buildExpression([...rules], 'and')).toBe(
      "Document.Currency == 'EUR' && Document.Customer.Country != 'C\\'H'",
    );
    expect(buildExpression([...rules], 'or')).toContain(' || ');
  });

  it('skips rules whose path is not a valid binding path', () => {
    expect(
      buildExpression([{ path: 'alert(1)', operator: '==', value: 'x', valueType: 'string' }]),
    ).toBe('');
  });

  it('reads back what it builds', () => {
    const text = "Document.Currency == 'EUR' && Document.Totals.GrandTotal > 100";
    const parsed = parseExpression(text);
    expect(parsed?.joiner).toBe('and');
    expect(parsed?.rules).toEqual([
      { path: 'Document.Currency', operator: '==', value: 'EUR', valueType: 'string' },
      { path: 'Document.Totals.GrandTotal', operator: '>', value: '100', valueType: 'number' },
    ]);
    expect(buildExpression(parsed?.rules ?? [], parsed?.joiner)).toBe(text);
  });

  it('normalises strict operators and returns null for expressions it cannot represent', () => {
    expect(parseExpression("Document.Currency === 'EUR'")?.rules[0].operator).toBe('==');
    expect(parseExpression('A == 1 && B == 2 || C == 3')).toBeNull();
    expect(parseExpression('!Document.SplitPayment')).toBeNull();
    expect(parseExpression('')).toEqual({ rules: [], joiner: 'and' });
  });

  it('rejects statements, unbalanced quotes and parentheses', () => {
    expect(isPlausibleExpression("Document.Currency == 'EUR'")).toBe(true);
    expect(isPlausibleExpression('(A == 1) && (B == 2)')).toBe(true);
    expect(isPlausibleExpression('A == 1; drop')).toBe(false);
    expect(isPlausibleExpression("A == 'EUR")).toBe(false);
    expect(isPlausibleExpression('((A == 1)')).toBe(false);
    expect(isPlausibleExpression('eval(A)')).toBe(false);
    expect(isPlausibleExpression('')).toBe(true);
  });
});

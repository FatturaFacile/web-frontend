import { describe, expect, it } from 'vitest';
import {
  listPlaceholders,
  placeholderErrorKey,
  validatePlaceholders,
} from './placeholder-validator';

describe('placeholder validator', () => {
  const codes = (source: string, candidate: string): string[] =>
    validatePlaceholders(source, candidate).errors.map((error) => error.code);

  it('accepts a text that keeps every placeholder of the system text', () => {
    expect(
      validatePlaceholders('Fattura {{number}} di {name}', 'Rechnung {name}: {{number}}').valid,
    ).toBe(true);
  });

  it('reports a missing placeholder', () => {
    expect(validatePlaceholders('Totale {amount}', 'Totale').valid).toBe(false);
    expect(codes('Totale {amount}', 'Totale')).toContain('missing_placeholder');
  });

  it('reports a placeholder the system text does not have', () => {
    expect(codes('Totale', 'Totale {amount}')).toContain('unknown_placeholder');
  });

  it('reports unbalanced braces', () => {
    expect(codes('Totale {amount}', 'Totale {amount')).toContain('unbalanced_braces');
  });

  it('requires the other branch of an ICU plural', () => {
    expect(
      codes('{count, plural, one {# riga} other {# righe}}', '{count, plural, one {# line}}'),
    ).toContain('icu_missing_other');
  });

  it('lists the placeholders in order of appearance and maps every error to a translation key', () => {
    expect(listPlaceholders('{a} {{b}}').map((placeholder) => placeholder.name)).toEqual([
      'a',
      'b',
    ]);
    expect(placeholderErrorKey('missing_placeholder')).toBe(
      'I18N_CUSTOMIZER.VALIDATION.MISSING_PLACEHOLDER',
    );
  });
});

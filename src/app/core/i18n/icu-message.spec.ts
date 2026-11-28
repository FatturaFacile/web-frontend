import { describe, expect, it, vi } from 'vitest';
import { formatMessage } from './icu-message';
import { documentLocaleOf, localeLanguage, localeRegion, toSupportedLocale } from './i18n.types';
import { formatRegionalDate, formatRegionalMoney, formatRegionalNumber } from './regional-format';

describe('formatMessage', () => {
  it('interpolates {name} placeholders with strings and numbers', () => {
    expect(formatMessage('Ciao {name}, {n} nuovi', { name: 'Anna', n: 3 }, 'it-IT')).toBe('Ciao Anna, 3 nuovi');
  });

  it('selects exact, one and other plural branches and substitutes #', () => {
    const text = '{count, plural, =0 {nessuna fattura} one {# fattura} other {# fatture}}';
    expect(formatMessage(text, { count: 0 }, 'it-IT')).toBe('nessuna fattura');
    expect(formatMessage(text, { count: 1 }, 'it-IT')).toBe('1 fattura');
    expect(formatMessage(text, { count: 12 }, 'it-IT')).toBe('12 fatture');
  });

  it('applies the plural rules of the locale', () => {
    const text = '{n, plural, one {# Rechnung} other {# Rechnungen}}';
    expect(formatMessage(text, { n: 1 }, 'de-CH')).toBe('1 Rechnung');
    expect(formatMessage(text, { n: 2 }, 'de-CH')).toBe('2 Rechnungen');
  });

  it('reports each missing placeholder and keeps it as written', () => {
    const missing: string[] = [];
    expect(formatMessage('{a} e {b}', { a: 'x' }, 'en', (name) => missing.push(name))).toBe('x e {b}');
    expect(missing).toEqual(['b']);
  });

  it('keeps malformed selectors and unclosed braces as written without throwing', () => {
    const onMissing = vi.fn();
    expect(formatMessage('{count, plural, one}', { count: 1 }, 'en', onMissing)).toBe('{count, plural, one}');
    expect(formatMessage('open {brace', {}, 'en')).toBe('open {brace');
    expect(formatMessage('{n, select, a {x}}', { n: 1 }, 'en')).toBe('{n, select, a {x}}');
  });
});

describe('locale helpers', () => {
  it('splits a locale into language and region', () => {
    expect(localeLanguage('de-CH')).toBe('de');
    expect(localeRegion('de-CH')).toBe('CH');
    expect(localeRegion('it-IT')).toBe('IT');
    expect(localeRegion('en')).toBeNull();
  });

  it('builds the locale of a language in a region', () => {
    expect(toSupportedLocale('it', 'CH')).toBe('it-CH');
    expect(toSupportedLocale('it', null)).toBe('it-IT');
    expect(toSupportedLocale('de', 'IT')).toBe('de-CH');
    expect(toSupportedLocale('en', 'CH')).toBe('en');
  });

  it('turns the document language of a contact into a locale', () => {
    expect(documentLocaleOf('fr-CH', 'IT')).toBe('fr-CH');
    expect(documentLocaleOf('it', 'CH')).toBe('it-CH');
    expect(documentLocaleOf('it', 'IT')).toBe('it-IT');
    expect(documentLocaleOf('de', 'DE')).toBe('de-CH');
    expect(documentLocaleOf(null, 'CH')).toBeNull();
    expect(documentLocaleOf('xx', 'CH')).toBeNull();
  });
});

describe('regional formatting', () => {
  const apostrophe = String.fromCharCode(0x27);

  it('formats numbers per locale with two decimals', () => {
    expect(formatRegionalNumber(1234.5, 'de-CH')).toBe(`1${apostrophe}234.50`);
    expect(formatRegionalNumber('1234.5', 'it-IT')).toBe('1.234,50');
    expect(formatRegionalNumber(1234.5, 'en')).toBe('1,234.50');
    expect(formatRegionalNumber(999.999, 'en')).toBe('1,000.00');
    expect(formatRegionalNumber(-0.001, 'en')).toBe('0.00');
    expect(formatRegionalNumber('x', 'en')).toBe('');
  });

  it('formats money with the currency position of each locale', () => {
    expect(formatRegionalMoney(1234.5, 'chf', 'fr-CH')).toBe(`CHF 1${apostrophe}234.50`);
    expect(formatRegionalMoney(1234.5, 'EUR', 'it-IT')).toBe('1.234,50 €');
    expect(formatRegionalMoney(1234.5, 'EUR', 'en')).toBe('€1,234.50');
  });

  it('formats dates per locale and honours a pattern override', () => {
    const day = new Date(2026, 11, 31);
    expect(formatRegionalDate(day, 'it-CH')).toBe('31.12.2026');
    expect(formatRegionalDate(day, 'it-IT')).toBe('31/12/2026');
    expect(formatRegionalDate(day, 'en')).toBe('2026-12-31');
    expect(formatRegionalDate(day, 'en', { dateFormat: 'dd.MM.yyyy' })).toBe('31.12.2026');
    expect(formatRegionalDate(new Date('nope'), 'en')).toBe('');
  });
});

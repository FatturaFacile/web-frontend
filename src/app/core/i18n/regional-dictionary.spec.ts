import { describe, expect, it } from 'vitest';
import { dictionaryLocale, localeLanguage, localeRegion, regionOfCountry, SUPPORTED_LOCALES } from './i18n.types';

describe('regional dictionaries', () => {
  it('picks the regional variant the API ships', () => {
    expect(dictionaryLocale('de', 'CH')).toBe('de-CH');
    expect(dictionaryLocale('fr', 'CH')).toBe('fr-CH');
    expect(dictionaryLocale('it', 'CH')).toBe('it-CH');
    expect(dictionaryLocale('it', 'IT')).toBe('it-IT');
  });

  it('keeps the language where there is no variant', () => {
    expect(dictionaryLocale('en', 'CH')).toBe('en');
    expect(dictionaryLocale('de', 'IT')).toBe('de');
    expect(dictionaryLocale('fr', 'IT')).toBe('fr');
    expect(dictionaryLocale('de', null)).toBe('de');
  });

  it('maps the tenant country to a region', () => {
    expect(regionOfCountry('ch')).toBe('CH');
    expect(regionOfCountry('IT')).toBe('IT');
    expect(regionOfCountry('DE')).toBeNull();
    expect(regionOfCountry(undefined)).toBeNull();
  });
});

describe('regional locale codes', () => {
  const seeded = ['it', 'de', 'fr', 'en'];

  it.each(SUPPORTED_LOCALES)('%s resolves to a seeded dictionary through its language', (locale) => {
    expect(seeded).toContain(localeLanguage(locale));
  });

  it.each(SUPPORTED_LOCALES)('%s is requested from the API under its own code', (locale) => {
    // The API layers the regional variant (it-CH, de-CH, fr-CH, it-IT) over its language; `en` is requested as it is.
    expect(dictionaryLocale(localeLanguage(locale), localeRegion(locale))).toBe(locale);
  });
});

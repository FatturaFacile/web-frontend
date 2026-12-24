import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiLocaleOf, resolveInitialLanguage, SUPPORTED_LOCALES, toSupportedLocale } from '@core/i18n/i18n.types';

describe('resolveInitialLanguage', () => {
  function browserLanguages(...languages: string[]) {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('prefers the language saved in the browser', () => {
    browserLanguages('de-CH');
    localStorage.setItem('lang', 'fr');
    expect(resolveInitialLanguage()).toBe('fr');
  });

  it('also reads the legacy key', () => {
    browserLanguages('de-CH');
    localStorage.setItem('ff_lang', 'it');
    expect(resolveInitialLanguage()).toBe('it');
  });

  it('ignores an unsupported saved value', () => {
    browserLanguages('de');
    localStorage.setItem('lang', 'es');
    expect(resolveInitialLanguage()).toBe('de');
  });

  it('uses the browser language, regional variants included', () => {
    browserLanguages('it-CH', 'en');
    expect(resolveInitialLanguage()).toBe('it');
  });

  it('takes the first supported browser language', () => {
    browserLanguages('es-ES', 'pt', 'FR-ch', 'en');
    expect(resolveInitialLanguage()).toBe('fr');
  });

  it('falls back to English', () => {
    browserLanguages('es-ES');
    expect(resolveInitialLanguage()).toBe('en');
  });
});

describe('apiLocaleOf', () => {
  it('turns a bare language into the locale code the API accepts', () => {
    expect(['it', 'de', 'fr', 'en'].map(apiLocaleOf)).toEqual(['it-IT', 'de-CH', 'fr-CH', 'en']);
  });

  it('keeps the full locales', () => {
    expect(SUPPORTED_LOCALES.map(apiLocaleOf)).toEqual([...SUPPORTED_LOCALES]);
  });
});

describe('toSupportedLocale', () => {
  it('follows the region for Italian and falls back to Italy', () => {
    expect(toSupportedLocale('it', 'IT')).toBe('it-IT');
    expect(toSupportedLocale('it', 'CH')).toBe('it-CH');
    expect(toSupportedLocale('it', null)).toBe('it-IT');
  });
});

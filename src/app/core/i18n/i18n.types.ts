export type SupportedLanguage = 'en' | 'it' | 'de' | 'fr';

/** Where the tenant operates: it selects the regional variant of a language (it-CH, de-CH, fr-CH, it-IT). */
export type TranslationRegion = 'CH' | 'IT';

const REGIONAL_VARIANTS: Readonly<Record<TranslationRegion, readonly SupportedLanguage[]>> = {
  CH: ['it', 'de', 'fr'],
  IT: ['it'],
};

/** The dictionary to load for a language in a region: the regional variant the API ships, else the language itself. */
export function dictionaryLocale(language: SupportedLanguage, region: TranslationRegion | null): string {
  return region !== null && REGIONAL_VARIANTS[region].includes(language) ? `${language}-${region}` : language;
}

/** The region of a tenant country (ISO code): Switzerland and Italy have regional dictionaries. */
export function regionOfCountry(country: string | null | undefined): TranslationRegion | null {
  const code = country?.toUpperCase();
  return code === 'CH' || code === 'IT' ? code : null;
}

/** Locales of the localization engine: the Swiss languages, Italian for Italy and neutral English. */
export type SupportedLocale = 'it-CH' | 'de-CH' | 'fr-CH' | 'it-IT' | 'en';

export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ['it-CH', 'de-CH', 'fr-CH', 'it-IT', 'en'];

export function isSupportedLocale(value: string | null | undefined): value is SupportedLocale {
  return SUPPORTED_LOCALES.includes(value as SupportedLocale);
}

/** The language of a locale (`de-CH` -> `de`). */
export function localeLanguage(locale: SupportedLocale): SupportedLanguage {
  return locale.split('-')[0] as SupportedLanguage;
}

/** The region of a locale (`de-CH` -> `CH`, `en` -> null). */
export function localeRegion(locale: SupportedLocale): TranslationRegion | null {
  const region = locale.split('-')[1];
  return region === 'CH' || region === 'IT' ? region : null;
}

/** The locale of a language in a region: German and French are Swiss, Italian follows the region (Italy by default). */
export function toSupportedLocale(language: SupportedLanguage, region: TranslationRegion | null): SupportedLocale {
  switch (language) {
    case 'en':
      return 'en';
    case 'de':
      return 'de-CH';
    case 'fr':
      return 'fr-CH';
    case 'it':
    default:
      return region === 'CH' ? 'it-CH' : 'it-IT';
  }
}

/**
 * The locale code the API knows for a dictionary key: a full locale is kept, a bare language (`it`) becomes the default
 * locale of that language (`it-IT`), as the API accepts only the codes of {@link SUPPORTED_LOCALES}.
 */
export function apiLocaleOf(dictionaryKey: string): string {
  if (isSupportedLocale(dictionaryKey)) {
    return dictionaryKey;
  }
  const language = asSupportedLanguage(dictionaryKey);
  return language ? toSupportedLocale(language, null) : dictionaryKey;
}

/**
 * The document locale a contact's language stands for: a full locale is kept, a bare language (`de`) takes the region of
 * the contact's country. Null when the contact has no document language (the company default applies).
 */
export function documentLocaleOf(contactLanguage: string | null | undefined, country: string | null | undefined): SupportedLocale | null {
  if (!contactLanguage) {
    return null;
  }
  if (isSupportedLocale(contactLanguage)) {
    return contactLanguage;
  }
  const language = contactLanguage.split('-')[0]?.toLowerCase();
  const supported = SUPPORTED_LANGUAGES.find((option) => option.code === language)?.code;
  return supported ? toSupportedLocale(supported, regionOfCountry(country)) : null;
}

export interface LanguageOption {
  readonly code: SupportedLanguage;
  readonly label: string;
  readonly flag: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
];

export type TranslationValue = string | { [key: string]: TranslationValue };
export type TranslationDictionary = Record<string, TranslationValue>;

function asSupportedLanguage(value: string | null | undefined): SupportedLanguage | null {
  return SUPPORTED_LANGUAGES.find((language) => language.code === value)?.code ?? null;
}

/**
 * The first language of a visit: the choice saved in this browser, then the preferred languages of the browser
 * (`it-CH` counts as `it`), then English.
 */
export function resolveInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined' && window.localStorage) {
    const saved = asSupportedLanguage(localStorage.getItem('lang'));
    const legacy = asSupportedLanguage(localStorage.getItem('ff_lang'));
    if (saved ?? legacy) {
      return (saved ?? legacy) as SupportedLanguage;
    }
  }
  if (typeof navigator !== 'undefined') {
    for (const language of navigator.languages ?? []) {
      const supported = asSupportedLanguage(language.split('-')[0]?.toLowerCase());
      if (supported) {
        return supported;
      }
    }
  }
  return 'en';
}

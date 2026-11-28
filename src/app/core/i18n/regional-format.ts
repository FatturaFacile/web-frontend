import { SupportedLocale } from './i18n.types';

/** Separators of a locale's number format. */
export interface RegionalNumberFormat {
  readonly decimal: string;
  readonly thousands: string;
}

/** Tenant-level overrides of the regional defaults (settings/localization). */
export interface RegionalFormatOverrides {
  readonly decimalSeparator?: string | null;
  readonly thousandsSeparator?: string | null;
  readonly dateFormat?: string | null;
}

/** Straight apostrophe (U+0027): the Swiss grouping separator, never the typographic one Intl would emit. */
const STRAIGHT_APOSTROPHE = String.fromCharCode(0x27);

const DEFAULTS: Readonly<Record<SupportedLocale, RegionalNumberFormat>> = {
  'it-CH': { decimal: '.', thousands: STRAIGHT_APOSTROPHE },
  'de-CH': { decimal: '.', thousands: STRAIGHT_APOSTROPHE },
  'fr-CH': { decimal: '.', thousands: STRAIGHT_APOSTROPHE },
  'it-IT': { decimal: ',', thousands: '.' },
  en: { decimal: '.', thousands: ',' },
};

const DATE_FORMATS: Readonly<Record<SupportedLocale, string>> = {
  'it-CH': 'dd.MM.yyyy',
  'de-CH': 'dd.MM.yyyy',
  'fr-CH': 'dd.MM.yyyy',
  'it-IT': 'dd/MM/yyyy',
  en: 'yyyy-MM-dd',
};

export function numberFormatOf(locale: SupportedLocale, overrides?: RegionalFormatOverrides): RegionalNumberFormat {
  const base = DEFAULTS[locale];
  return {
    decimal: overrides?.decimalSeparator || base.decimal,
    thousands: overrides?.thousandsSeparator ?? base.thousands,
  };
}

export function dateFormatOf(locale: SupportedLocale, overrides?: RegionalFormatOverrides): string {
  return overrides?.dateFormat || DATE_FORMATS[locale];
}

/** Formats a decimal with the grouping and decimal separators of a locale. */
export function formatRegionalNumber(
  value: number | string,
  locale: SupportedLocale,
  fractionDigits = 2,
  overrides?: RegionalFormatOverrides,
): string {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(numeric)) {
    return '';
  }
  const { decimal, thousands } = numberFormatOf(locale, overrides);
  const fixed = Math.abs(numeric).toFixed(fractionDigits);
  const [integer, fraction] = fixed.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  const text = fraction ? `${grouped}${decimal}${fraction}` : grouped;
  return numeric < 0 && Number(fixed) !== 0 ? `-${text}` : text;
}

/** `CHF 1'234.50`, `1.234,50 €`, `€1,234.50`. */
export function formatRegionalMoney(
  value: number | string,
  currency: string,
  locale: SupportedLocale,
  overrides?: RegionalFormatOverrides,
): string {
  const amount = formatRegionalNumber(value, locale, 2, overrides);
  if (amount === '') {
    return '';
  }
  const code = currency.toUpperCase();
  if (locale === 'it-IT') {
    return `${amount} ${code === 'EUR' ? '€' : code}`;
  }
  if (locale === 'en' && code === 'EUR') {
    return `€${amount}`;
  }
  return `${code} ${amount}`;
}

const pad = (n: number, size = 2): string => String(n).padStart(size, '0');

/** Formats a date with the `dd`, `MM`, `yyyy` patterns (the only ones the localization settings offer). */
export function formatRegionalDate(date: Date, locale: SupportedLocale, overrides?: RegionalFormatOverrides): string {
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return dateFormatOf(locale, overrides)
    .replace('yyyy', pad(date.getFullYear(), 4))
    .replace('MM', pad(date.getMonth() + 1))
    .replace('dd', pad(date.getDate()));
}

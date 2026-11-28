import { SupportedLocale } from '../i18n/i18n.types';

/** Languages the tenant can print its documents in, and the regional formats the settings page offers. */
export type DateFormatPattern = 'dd.MM.yyyy' | 'dd/MM/yyyy' | 'yyyy-MM-dd';

export interface NumberFormatSettings {
  decimal_separator: string;
  thousands_separator: string;
}

export interface AvailableLocale {
  code: SupportedLocale;
  language: string;
  region: string | null;
  currency: string;
  ng_zorro_locale: string;
}

/** GET / PUT /settings/localization. */
export interface LocalizationSettings {
  active_locales: SupportedLocale[];
  default_locale: SupportedLocale;
  number_format: NumberFormatSettings | null;
  date_format: DateFormatPattern | null;
  available_locales: AvailableLocale[];
}

export type LocalizationSettingsPayload = Pick<
  LocalizationSettings,
  'active_locales' | 'default_locale' | 'number_format' | 'date_format'
>;

/** One row of the translation editor: the effective text of a key in the filtered locale. */
export interface TranslationRow {
  key: string;
  group: string;
  locale: string;
  value: string | null;
  system_value: string | null;
  is_overridden: boolean;
  is_locked: boolean;
  is_deprecated: boolean;
  is_missing: boolean;
}

export interface TranslationListMeta {
  total: number;
  current_page: number;
  per_page: number;
  last_page: number;
  missing_count: number;
  groups: string[];
}

export interface TranslationListParams {
  locale: string;
  group?: string | null;
  missing?: boolean;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export type TranslationImportAction = 'create' | 'update' | 'unchanged' | 'rejected' | 'blocked';

export interface TranslationImportRow {
  row: number;
  key: string;
  locale: string;
  action: TranslationImportAction;
  old_value: string | null;
  new_value: string | null;
  errors: string[];
}

export interface TranslationImportResult {
  dry_run: boolean;
  summary: { created: number; updated: number; unchanged: number; rejected: number };
  has_errors: boolean;
  rows: TranslationImportRow[];
}

/** Slugs of the master data that carry per-locale texts. */
export type TranslatableResourceSlug =
  | 'products'
  | 'product-categories'
  | 'payment-terms'
  | 'shipping-reasons'
  | 'units-of-measure'
  | 'standard-texts';

export interface ResourceLocaleTranslations {
  locale: SupportedLocale;
  values: Record<string, string | null>;
  filled: number;
  total: number;
  percent: number;
}

export interface TranslationCompleteness {
  filled: number;
  total: number;
  percent: number;
}

/** GET / PUT /{resource}/{id}/translations. */
export interface ResourceTranslations {
  resource: TranslatableResourceSlug;
  id: string;
  fields: string[];
  active_locales: SupportedLocale[];
  locales: ResourceLocaleTranslations[];
  completeness: TranslationCompleteness;
}

export type ResourceTranslationsPayload = Record<string, Record<string, string | null>>;

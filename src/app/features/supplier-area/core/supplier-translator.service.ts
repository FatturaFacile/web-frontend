import { inject, Injectable, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';

export type SupplierTranslationParams = Record<string, string | number | null | undefined>;

/**
 * Fills `{{name}}` (supplier qualification and order dictionaries) and `{name}` (rating and billing dictionaries)
 * placeholders. A placeholder without a value stays as written.
 */
export function fillPlaceholders(text: string, params: SupplierTranslationParams): string {
  return text.replace(
    /\{\{\s*(\w+)\s*\}\}|\{(\w+)\}/g,
    (match: string, double: string | undefined, single: string | undefined) => {
      const value = params[double ?? single ?? ''];
      return value === null || value === undefined ? match : String(value);
    },
  );
}

/**
 * Every text of the supplier area comes from the API dictionary served by `I18nService` (the public
 * `GET /i18n/dictionary`, which also serves the login page of the back office). The four supplier dictionaries do not
 * agree on the placeholder syntax, so the parameters are filled here instead of by the ICU formatter of the service.
 */
@Injectable({ providedIn: 'root' })
export class SupplierTranslator {
  private readonly i18n = inject(I18nService);

  /** The text of a key (the key itself while the dictionary has no such entry, like the rest of the application). */
  t(key: string, params?: SupplierTranslationParams): string {
    const raw = this.i18n.translate(key);
    return params ? fillPlaceholders(raw, params) : raw;
  }

  /** The text of a key, or null when the dictionary does not know it. */
  find(key: string, params?: SupplierTranslationParams): string | null {
    const raw = this.i18n.translate(key);
    if (raw === key) {
      return null;
    }
    return params ? fillPlaceholders(raw, params) : raw;
  }
}

/** `{{ 'KEY' | st: { days: 3 } }}`: the translation of a key with `{{days}}` / `{days}` placeholders filled. */
@Pipe({ name: 'st', pure: false })
export class SupplierTranslatePipe implements PipeTransform {
  private readonly translator = inject(SupplierTranslator);

  transform(key: string | null | undefined, params?: SupplierTranslationParams): string {
    return key ? this.translator.t(key, params) : '';
  }
}

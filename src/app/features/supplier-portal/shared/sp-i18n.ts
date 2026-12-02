import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '@core';

export type SpParams = Record<string, string | number>;

/** Anything that can translate a key: the I18nService, or a test double. */
export interface SpTranslator {
  translate(key: string, params?: SpParams): string;
}

/**
 * Fills the placeholders of a dictionary text. The dictionaries of the supplier portal use both `{{name}}` and `{name}`;
 * a placeholder without a value stays as written.
 */
export function interpolate(text: string, params: SpParams): string {
  return text
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => (name in params ? String(params[name]) : match))
    .replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Text of a key from the API dictionary with its placeholders filled. */
export function translateWith(i18n: SpTranslator, key: string, params?: SpParams): string {
  const text = i18n.translate(key);
  return params ? interpolate(text, params) : text;
}

/** True when the dictionary has a text for the key (a missing key is answered as the key itself). */
export function hasTranslation(i18n: SpTranslator, key: string): boolean {
  return i18n.translate(key) !== key;
}

/** `{{ 'KEY' | spTranslate: { days: 3 } }}`: like `translate`, for the texts that use `{{name}}` placeholders too. */
@Pipe({ name: 'spTranslate', pure: false })
export class SpTranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string, params?: SpParams): string {
    return translateWith(this.i18n, key, params);
  }
}

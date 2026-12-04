import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  DOCK_DRIVER_LANGUAGES,
  DockDriverLanguage,
  DockPublicScope,
  DockSchedulingPublicApiService,
} from '@core';

/** Language of the browser when the pages support it, English otherwise. */
export function initialPublicLanguage(preferred?: readonly string[]): DockDriverLanguage {
  const candidates =
    preferred ??
    (typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]));
  for (const candidate of candidates) {
    const code = candidate.slice(0, 2).toLowerCase();
    const match = DOCK_DRIVER_LANGUAGES.find((language) => language === code);
    if (match) {
      return match;
    }
  }
  return 'en';
}

/** Replaces the `{name}` placeholders of a text; a placeholder without a value stays as written. */
export function interpolate(
  text: string,
  params?: Readonly<Record<string, string | number | null | undefined>>,
): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? whole : String(value);
  });
}

/**
 * Texts of the public pages (carrier portal and gatehouse kiosk). There is no login and no application dictionary, so every label comes from
 * `GET /public/dock-scheduling/dictionary?locale=&scope=`, served from the backend translation seeders; nothing is written in the pages.
 * Provide it in the page component: each page owns its language.
 */
@Injectable()
export class DockPublicI18n {
  private readonly api = inject(DockSchedulingPublicApiService);

  readonly locale = signal<DockDriverLanguage>(initialPublicLanguage());
  readonly texts = signal<Readonly<Record<string, string>>>({});
  readonly version = signal<string | null>(null);
  readonly ready = signal(false);
  readonly failed = signal(false);

  private scope: DockPublicScope = 'portal';

  /** Loads the dictionary of a scope in a language (the current one when omitted). */
  async load(scope: DockPublicScope, locale: DockDriverLanguage = this.locale()): Promise<boolean> {
    this.scope = scope;
    try {
      const dictionary = (await firstValueFrom(this.api.getDictionary(locale, scope))).data;
      this.locale.set(locale);
      this.texts.set(dictionary.texts ?? {});
      this.version.set(dictionary.version ?? null);
      this.failed.set(false);
      this.ready.set(true);
      return true;
    } catch {
      this.failed.set(true);
      return false;
    }
  }

  /** Switches the language: the texts are replaced once the new dictionary arrived. */
  setLocale(locale: DockDriverLanguage): Promise<boolean> {
    return this.load(this.scope, locale);
  }

  /** Text of a key, with its `{name}` placeholders replaced; the key itself while the dictionary is missing it. */
  t(key: string, params?: Readonly<Record<string, string | number | null | undefined>>): string {
    const text = this.texts()[key];
    return text === undefined ? key : interpolate(text, params);
  }

  has(key: string): boolean {
    return this.texts()[key] !== undefined;
  }
}

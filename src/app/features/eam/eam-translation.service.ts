import { effect, inject, Pipe, PipeTransform, Service, signal, untracked } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { firstValueFrom } from 'rxjs';
import { EamApiService } from './eam-api.service';

export type EamTextParams = Record<string, string | number | null | undefined>;

/** Replaces the `{name}` placeholders of a text; a missing parameter becomes an empty string (never `null` / `undefined`). */
export function interpolate(text: string, params?: EamTextParams): string {
  if (params === undefined) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (_match, name: string) => String(params[name] ?? ''));
}

/**
 * Texts of the EAM screens. They are served by `GET /eam/dictionary` (the user's locale) and loaded once per locale; a key that
 * the API does not know is shown as the key itself, so a gap is visible instead of silently empty.
 */
@Service()
export class EamTranslationService {
  private readonly api = inject(EamApiService);
  private readonly i18n = inject(I18nService);

  private readonly loadedLocales = new Set<string>();
  private readonly inFlight = new Map<string, Promise<void>>();

  /** The texts of the active locale (empty until the first load completes). */
  readonly texts = signal<Record<string, string>>({});
  readonly ready = signal(false);

  constructor() {
    effect(() => {
      const language = this.i18n.currentLanguage();
      untracked(() => void this.load(language));
    });
  }

  /** Loads the dictionary of a locale once; a failed load can be retried by the next call. */
  load(locale: string = this.i18n.currentLanguage()): Promise<void> {
    if (this.loadedLocales.has(locale)) {
      return Promise.resolve();
    }

    const pending =
      this.inFlight.get(locale) ??
      (async () => {
        try {
          const dictionary = (await firstValueFrom(this.api.getDictionary())).data;
          this.texts.set(dictionary?.texts ?? {});
          this.loadedLocales.add(locale);
          this.ready.set(true);
        } catch {
          // Keys stay visible; the next screen that asks retries.
        } finally {
          this.inFlight.delete(locale);
        }
      })();

    this.inFlight.set(locale, pending);

    return pending;
  }

  /** True when the dictionary knows the key (a loaded dictionary is needed to tell). */
  has(key: string): boolean {
    return key in this.texts();
  }

  /** The text of a key with its placeholders replaced, or the key itself when it is unknown. */
  t(key: string, params?: EamTextParams): string {
    return interpolate(this.texts()[key] ?? key, params);
  }
}

/**
 * Template use: a key, the pipe name and an optional parameter object. The pipe only reads the signal of the service: it is
 * not pure on purpose, because a pure pipe would keep the key shown after the dictionary arrives.
 */
@Pipe({ name: 'eamT', pure: false })
export class EamTPipe implements PipeTransform {
  private readonly service = inject(EamTranslationService);

  transform(key: string | null | undefined, params?: EamTextParams): string {
    return key === null || key === undefined || key === '' ? '' : this.service.t(key, params);
  }
}

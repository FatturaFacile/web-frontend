import { HttpTestingController } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { I18nService } from '@core';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../../icons-provider';

/**
 * Helpers of the Employee 360 specs (not used by the application): a translator that shows the key (with its parameters
 * when there are some, so the specs can see what a text was asked for) and the NG-ZORRO providers the components need.
 */
export const keyTranslator = {
  translate: (key: string, params?: Record<string, unknown>): string =>
    params && Object.keys(params).length > 0 ? `${key}|${Object.entries(params).map(([name, value]) => `${name}=${String(value)}`).join(',')}` : key,
  instant: (key: string): string => key,
  translateIn: (_lang: string, key: string): string => key,
  currentLanguage: signal('en'),
};

/** Providers that make a component show translation keys and render the NG-ZORRO widgets. */
export function provideKeyTranslations() {
  return [{ provide: I18nService, useValue: keyTranslator }, provideNzI18n(en_US), provideNzDateFnsAdapter(), provideNzIcons(icons)];
}

/** Answers every pending request whose URL contains a key of `routes` (the longest key wins); returns the URLs it answered. */
export function answerRequests(http: HttpTestingController, routes: Record<string, unknown | { status: number }>): string[] {
  const answered: string[] = [];

  for (const request of http.match(() => true)) {
    const key = Object.keys(routes)
      .filter((route) => request.request.url.includes(route))
      .sort((a, b) => b.length - a.length)[0];
    const reply = key === undefined ? { success: true, message: '', data: [], meta: {} } : routes[key];

    answered.push(`${request.request.method} ${request.request.urlWithParams}`);

    if (reply !== null && typeof reply === 'object' && 'status' in reply && Object.keys(reply).length === 1) {
      request.flush({}, { status: (reply as { status: number }).status, statusText: 'Error' });
    } else {
      request.flush(reply as object | null);
    }
  }

  return answered;
}

/** A successful API envelope. */
export function envelope<T>(data: T): { success: true; message: string; data: T } {
  return { success: true, message: '', data };
}

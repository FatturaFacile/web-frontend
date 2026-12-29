import '@angular/compiler';
import '@angular/localize/init';
import { ANIMATION_MODULE_TYPE, NgModule } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import en from '@angular/common/locales/en';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from './app/icons-provider';

registerLocaleData(en);

@NgModule({
  providers: [
    provideNzIcons(icons),
    provideNzI18n(en_US),
    provideNzDateFnsAdapter(),
    { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
  ],
})
class GlobalTestProvidersModule {}

getTestBed().initTestEnvironment([BrowserTestingModule, GlobalTestProvidersModule], platformBrowserTesting());

// The UI strings live only in the API and the frontend has no copy of them. A component that creates the real
// I18nService gets an empty dictionary from the translations endpoint, so it shows translation keys. The specs that
// need real translations read the seeded dictionaries through src/testing/seeded-dictionaries.ts.
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

  const apiMatch = urlStr.match(/\/api\/(?:v\d+\/)?(?:translations|i18n\/bundles)\/([a-z]{2})/i);
  if (apiMatch) {
    return new Response(
      JSON.stringify({
        success: true,
        data: { locale: apiMatch[1], version_hash: 'test', entries: { __test__: '1' } },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  if (originalFetch) {
    try {
      return await originalFetch(input, init);
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  }

  return new Response('Not Found', { status: 404 });
};

// Vitest 5 cannot read the bytes of a jsdom Blob to build its object URL: a download started by a test would throw
// outside the test and fail the whole run. The specs that care about the URL replace these.
URL.createObjectURL = (): string => 'blob:test';
URL.revokeObjectURL = (): void => undefined;

// jsdom does not expose crypto.subtle; borrow the Node implementation (browsers have it in secure contexts).
if (!globalThis.crypto?.subtle) {
  const { webcrypto } = await import('node:crypto');
  Object.defineProperty(globalThis.crypto, 'subtle', { value: webcrypto.subtle, configurable: true });
}

// jsdom 31+ throws NotFoundError on setPointerCapture/releasePointerCapture for synthetic pointer/mouse events.
if (typeof Element !== 'undefined') {
  const origSetPointerCapture = Element.prototype.setPointerCapture;
  if (origSetPointerCapture) {
    Element.prototype.setPointerCapture = function (pointerId: number): void {
      try {
        origSetPointerCapture.call(this, pointerId);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'NotFoundError')) {
          throw err;
        }
      }
    };
  }
  const origReleasePointerCapture = Element.prototype.releasePointerCapture;
  if (origReleasePointerCapture) {
    Element.prototype.releasePointerCapture = function (pointerId: number): void {
      try {
        origReleasePointerCapture.call(this, pointerId);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'NotFoundError')) {
          throw err;
        }
      }
    };
  }
}

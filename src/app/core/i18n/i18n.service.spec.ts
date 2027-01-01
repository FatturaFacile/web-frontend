import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { NzI18nService } from 'ng-zorro-antd/i18n';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { apiLocaleOf } from '@core/i18n/i18n.types';

/** What GET /translations/{locale} answers: the envelope with the translations. */
const dictionary = (locale: string, translations: Record<string, unknown>) => ({
  success: true,
  message: 'ok',
  data: { locale, translations },
});

describe('I18nService', () => {
  let service: I18nService;
  let httpTesting: HttpTestingController;

  const dictionaryRequests = (locale: string): TestRequest[] =>
    httpTesting.match((req) => req.url.endsWith(`/translations/${apiLocaleOf(locale)}`));
  const expectDictionary = (locale: string): TestRequest =>
    httpTesting.expectOne((req) => req.url.endsWith(`/translations/${apiLocaleOf(locale)}`));

  beforeEach(() => {
    localStorage.setItem('lang', 'it');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    service = TestBed.inject(I18nService);
  });

  afterEach(() => {
    httpTesting.match(() => true);
    localStorage.removeItem('lang');
  });

  it('uses the API dictionary when the dictionary call succeeds', async () => {
    expectDictionary('it').flush(dictionary('it', { 'NAV.DASHBOARD': 'Dashboard API' }));

    await vi.waitFor(() => expect(service.translate('NAV.DASHBOARD')).toBe('Dashboard API'));
    expect(service.dictionary()).toEqual({ 'NAV.DASHBOARD': 'Dashboard API' });
    expect(httpTesting.match('/assets/i18n/it.json')).toHaveLength(0);
  });

  it('has no bundled fallback: the keys are shown while the dictionary call fails', async () => {
    expectDictionary('it').error(new ProgressEvent('error'));

    await vi.waitFor(() => expect(service.translate('NAV.DASHBOARD')).toBe('NAV.DASHBOARD'));
    expect(httpTesting.match('/assets/i18n/it.json')).toHaveLength(0);
  });

  it('does not request any static file when the API returns no entries', async () => {
    expectDictionary('it').flush(dictionary('it', {}));

    await vi.waitFor(() => expect(service.translate('NAV.DASHBOARD')).toBe('NAV.DASHBOARD'));
    expect(httpTesting.match((req) => req.url.includes('/assets/i18n/'))).toHaveLength(0);
  });

  it('resolves hierarchical dot-notation keys and supports instant() with params', async () => {
    expectDictionary('it').flush(
      dictionary('it', {
        cases: {
          errors: { loadFailed: 'Errore nel caricamento pratiche' },
          deleteModal: { content: 'Sei sicuro di voler eliminare la pratica {id}?' },
        },
      }),
    );

    await vi.waitFor(() => {
      expect(service.instant('cases.errors.loadFailed')).toBe('Errore nel caricamento pratiche');
      expect(service.instant('cases.deleteModal.content', { id: 'PR-102' })).toBe(
        'Sei sicuro di voler eliminare la pratica PR-102?',
      );
    });
  });

  it('returns an empty dictionary and asks the API again on the next call after a failure', async () => {
    const result = service.loadDictionary('de');

    expectDictionary('de').error(new ProgressEvent('error'));
    await expect(result).resolves.toEqual({});

    const retry = service.loadDictionary('de');
    expectDictionary('de').flush(dictionary('de', { 'NAV.DASHBOARD': 'Übersicht' }));
    await expect(retry).resolves.toEqual({ 'NAV.DASHBOARD': 'Übersicht' });
  });

  it('deduplicates concurrent calls to loadDictionary for the same language', async () => {
    const p1 = service.loadDictionary('fr');
    const p2 = service.loadDictionary('fr');

    const requests = dictionaryRequests('fr');
    expect(requests).toHaveLength(1);

    requests[0].flush(dictionary('fr', { 'NAV.DASHBOARD': 'Tableau de bord' }));

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1).toEqual({ 'NAV.DASHBOARD': 'Tableau de bord' });
    expect(res2).toEqual({ 'NAV.DASHBOARD': 'Tableau de bord' });
  });

  it('loadInitialTranslations completes safely even when the API returns an error', async () => {
    // Flush initial requests triggered by constructor
    httpTesting.match(() => true).forEach((req) => req.error(new ProgressEvent('network error')));

    const result = await service.loadInitialTranslations();
    expect(Array.isArray(result)).toBe(true);
  });

  it('waitForInitialTranslations stays pending while the API fails and resolves once it recovers', async () => {
    vi.useFakeTimers();
    try {
      let settled = false;
      const waiting = service.waitForInitialTranslations().then(() => {
        settled = true;
      });

      // Primo tentativo (it + en fallback): 502 su entrambe
      httpTesting.match(() => true).forEach((req) => req.error(new ProgressEvent('error'), { status: 502 }));
      await vi.advanceTimersByTimeAsync(1000);
      expect(settled).toBe(false);

      // Secondo tentativo: l'API risponde
      httpTesting.match(() => true).forEach((req) =>
        req.flush(dictionary(req.request.params.get('locale') ?? 'en', { 'NAV.DASHBOARD': 'Ok' })),
      );
      await vi.advanceTimersByTimeAsync(0);
      await waiting;
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('message formatting', () => {
    beforeEach(async () => {
      expectDictionary('it').flush(
        dictionary('it', {
          'invoices.count': '{count, plural, =0 {Nessuna fattura} one {# fattura} other {# fatture}}',
          'invoices.owner': '{count, plural, one {# fattura di {name}} other {# fatture di {name}}}',
          'greeting': 'Ciao {name}, hai {unread} messaggi',
        }),
      );
      await vi.waitFor(() => expect(service.translate('greeting')).not.toBe('greeting'));
    });

    it('selects the ICU plural form for the active language', () => {
      expect(service.translate('invoices.count', { count: 0 })).toBe('Nessuna fattura');
      expect(service.translate('invoices.count', { count: 1 })).toBe('1 fattura');
      expect(service.translate('invoices.count', { count: 5 })).toBe('5 fatture');
    });

    it('interpolates placeholders nested in a plural branch', () => {
      expect(service.translate('invoices.owner', { count: 2, name: 'Rossi' })).toBe('2 fatture di Rossi');
    });

    it('leaves a missing placeholder as written, logs a warning and never throws', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

      expect(service.translate('greeting', { name: 'Anna' })).toBe('Ciao Anna, hai {unread} messaggi');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain('unread');

      // The same missing placeholder is not logged again.
      service.translate('greeting', { name: 'Bea' });
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });

    it('keeps a plural without its count uninterpolated', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect(service.translate('invoices.count', {})).toContain('{count, plural');
      warn.mockRestore();
    });
  });

  describe('caching and revalidation', () => {
    it('replaces the dictionary when it is requested again', async () => {
      expectDictionary('it').flush(dictionary('it', { 'NAV.DASHBOARD': 'Dashboard' }));
      await vi.waitFor(() => expect(service.translate('NAV.DASHBOARD')).toBe('Dashboard'));
      httpTesting.match(() => true);

      const revalidation = service.revalidate('it');
      expectDictionary('it').flush(dictionary('it', { 'NAV.DASHBOARD': 'Cruscotto' }));

      await revalidation;
      expect(service.translate('NAV.DASHBOARD')).toBe('Cruscotto');
    });

    it('does not call the API again for a dictionary that is already cached', async () => {
      expectDictionary('it').flush(dictionary('it', { a: 'b' }));
      await vi.waitFor(() => expect(service.dictionary()).toEqual({ a: 'b' }));
      httpTesting.match(() => true);

      await service.loadDictionary('it');
      expect(dictionaryRequests('it')).toHaveLength(0);
    });

    it('accepts the bare translations body of the legacy endpoint', async () => {
      expectDictionary('it').flush({ translations: { a: 'legacy' } });
      await vi.waitFor(() => expect(service.dictionary()).toEqual({ a: 'legacy' }));
    });

    it('re-requests every loaded locale of a remote update and counts it', async () => {
      expectDictionary('it').flush(dictionary('it', { a: 'old' }));
      await vi.waitFor(() => expect(service.dictionary()).toEqual({ a: 'old' }));
      httpTesting.match(() => true);

      const applying = service.applyRemoteUpdate({ localeCodes: ['it'] } as unknown as Parameters<I18nService['applyRemoteUpdate']>[0]);
      expectDictionary('it').flush(dictionary('it', { a: 'new' }));
      await applying;

      expect(service.dictionary()).toEqual({ a: 'new' });
      expect(service.remoteUpdates()).toBe(1);
    });
  });

  describe('instant locale switch', () => {
    it('switches language, region and NG-ZORRO locale without reloading and persists for a signed-in user', async () => {
      httpTesting.match(() => true).forEach((req) => req.flush(dictionary(req.request.params.get('locale') ?? 'en', { k: 'v' })));
      const nz = TestBed.inject(NzI18nService);
      const setLocale = vi.spyOn(nz, 'setLocale');

      const switching = service.switchLocale('de-CH', { persist: true });
      expect(service.currentLanguage()).toBe('de');
      expect(service.locale()).toBe('de-CH');
      expect(setLocale).toHaveBeenCalledTimes(1);
      expect(String(setLocale.mock.calls[0][0].locale)).toBe('de');

      // German is loaded for the regional variant, then the choice is saved on the profile.
      // HttpTestingController.match() removes what it returns: keep the requests to answer them.
      const pending: TestRequest[] = [];
      await vi.waitFor(() => {
        pending.push(...httpTesting.match((req) => req.url.includes('/translations/')));
        expect(pending.length).toBeGreaterThan(0);
      });
      pending.forEach((req) => req.flush(dictionary(req.request.params.get('locale') ?? 'de', { k: 'Wert' })));
      const profile = await vi.waitFor(() => httpTesting.expectOne((req) => req.url.endsWith('/profile/locale')));
      expect(profile.request.method).toBe('PUT');
      expect(profile.request.body).toEqual({ locale: 'de-CH' });
      profile.flush({ success: true, message: 'ok', data: { locale: 'de-CH' } });

      await switching;
      expect(document.documentElement.lang).toBe('de');
    });

    it('does not call the profile endpoint for a visitor who is not signed in', async () => {
      httpTesting.match(() => true).forEach((req) => req.flush(dictionary(req.request.params.get('locale') ?? 'en', { k: 'v' })));

      const switching = service.switchLocale('fr-CH');
      const pending: TestRequest[] = [];
      await vi.waitFor(() => {
        pending.push(...httpTesting.match((req) => req.url.includes('/translations/')));
        expect(pending.length).toBeGreaterThan(0);
      });
      pending.forEach((req) => req.flush(dictionary('fr', { k: 'v' })));
      await switching;

      expect(httpTesting.match((req) => req.url.endsWith('/profile/locale'))).toHaveLength(0);
      expect(service.locale()).toBe('fr-CH');
    });
  });

  it('saves a translation under its group and key', async () => {
    const saving = service.saveTranslation('NAV.DASHBOARD.TITLE', 'Home');
    const request = httpTesting.expectOne((req) => req.url.endsWith('/settings/translations/NAV/DASHBOARD.TITLE'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ locale: service.currentLanguage(), value: 'Home' });
    request.flush({ success: true });
    await saving;

    expect(service.translate('NAV.DASHBOARD.TITLE')).toBe('Home');
  });
});

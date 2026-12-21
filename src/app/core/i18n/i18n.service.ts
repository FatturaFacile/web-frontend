import { registerLocaleData } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { de_DE, en_US, fr_FR, it_IT, NzI18nService } from 'ng-zorro-antd/i18n';
import type { NzI18nInterface } from 'ng-zorro-antd/i18n';
import { firstValueFrom } from 'rxjs';
import { environment } from '@env';
import { formatMessage, MessageParams } from './icu-message';
import {
  apiLocaleOf,
  dictionaryLocale,
  localeLanguage,
  localeRegion,
  resolveInitialLanguage,
  SupportedLanguage,
  SupportedLocale,
  toSupportedLocale,
  TranslationRegion,
  SUPPORTED_LANGUAGES,
  TranslationDictionary,
} from './i18n.types';
import { RegionalFormatOverrides } from './regional-format';
import { TRANSLATION_BUNDLE_STORAGE } from './customizer/bundle-storage';
import { dictionaryKeyOfLocaleCode, TranslationsUpdatedEvent } from './customizer/customizer.models';
import { TranslationRenderRegistry } from './customizer/translation-render-registry';

function getInitialTenantId(): string {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem('tenant_id') || localStorage.getItem('ff_tenant_id') || '';
  }
  return '';
}

/**
 * Body of GET /translations/{locale} (inside the `{ success, message, data }` envelope): the whole bundle or, when the request carried
 * the version the client holds, the delta since it.
 */
interface DictionaryData {
  locale: string;
  version_hash?: string;
  mode?: 'full' | 'delta';
  entries?: TranslationDictionary;
  translations?: TranslationDictionary;
  added?: TranslationDictionary;
  updated?: TranslationDictionary;
  deleted?: string[];
}

/** Answer of the dictionary endpoint: the envelope, or the bare `{ translations }` of the legacy endpoint. */
interface DictionaryResponse {
  data?: DictionaryData;
  translations?: TranslationDictionary;
}

function resolveTranslation(
  dict: TranslationDictionary | undefined,
  key: string
): string | undefined {
  if (!dict || !key) return undefined;
  if (typeof dict[key] === 'string') {
    return dict[key] as string;
  }
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

/** Angular locale data of the Swiss variants, loaded when the first user switches to one of them. */
const ANGULAR_LOCALE_LOADERS: Readonly<Partial<Record<SupportedLocale, () => Promise<{ default: unknown }>>>> = {
  'it-CH': () => import('@angular/common/locales/it-CH'),
  'de-CH': () => import('@angular/common/locales/de-CH'),
  'fr-CH': () => import('@angular/common/locales/fr-CH'),
};

function nzLocaleOf(language: SupportedLanguage): NzI18nInterface {
  switch (language) {
    case 'it':
      return it_IT;
    case 'de':
      return de_DE;
    case 'fr':
      return fr_FR;
    case 'en':
    default:
      return en_US;
  }
}

@Injectable({
  providedIn: 'root',
})
export class I18nService {
  private readonly http = inject(HttpClient);
  private readonly nzI18n = inject(NzI18nService, { optional: true });
  private readonly storage = inject(TRANSLATION_BUNDLE_STORAGE);
  private readonly renderRegistry = inject(TranslationRenderRegistry);

  private readonly apiUrl = environment.apiBaseUrl; // URL base del backend (versionata)

  readonly languages = SUPPORTED_LANGUAGES;
  readonly currentLanguage = signal<SupportedLanguage>(resolveInitialLanguage());
  readonly currentTenantId = signal<string>(getInitialTenantId());
  /** The region of the active tenant (null until known): it picks the regional dictionary of the language. */
  readonly region = signal<TranslationRegion | null>(null);
  readonly dictionaryLocale = computed(() => dictionaryLocale(this.currentLanguage(), this.region()));

  /** The active locale (`de-CH`, `it-IT`, `en`, ...): language and region together. */
  readonly locale = computed<SupportedLocale>(() => toSupportedLocale(this.currentLanguage(), this.region()));

  /** Tenant overrides of the number and date formats; null means the regional defaults. */
  readonly formatOverrides = signal<RegionalFormatOverrides | null>(null);

  // Cache in memoria dei dizionari per lingua
  private readonly dictionaries = signal<Record<string, TranslationDictionary>>({});
  /** ETag (version hash) of every cached dictionary, sent back as If-None-Match when it is revalidated. */
  private readonly hashes = signal<Record<string, string>>({});

  // Tracciamento chiavi di traduzione mancanti e catena di fallback configurabile
  readonly missingKeys = new Set<string>();
  readonly fallbackChain: SupportedLanguage[] = ['en', 'it'];
  private readonly warnedPlaceholders = new Set<string>();

  /** Counts the dictionary updates pushed by the server: a text was saved or reset by an administrator, in this or another session. */
  readonly remoteUpdates = signal(0);

  // Richieste HTTP in corso per deduplicare chiamate concorrenti dello stesso tenant
  private readonly inFlightRequests = new Map<string, Promise<TranslationDictionary>>();

  /** The languages whose dictionary is loaded in memory (the editor revalidates exactly these after a change). */
  loadedLanguages(): string[] {
    return Object.keys(this.dictionaries()).filter((lang) => Object.keys(this.dictionaries()[lang] ?? {}).length > 0);
  }

  readonly currentDictionary = computed<TranslationDictionary>(() => {
    // The regional variant is complete (it derives from its language); until it is loaded the language itself is shown.
    const dictionaries = this.dictionaries();
    return dictionaries[this.dictionaryLocale()] ?? dictionaries[this.currentLanguage()] ?? {};
  });

  /** The dictionary being displayed (alias of {@link currentDictionary}). */
  readonly dictionary = this.currentDictionary;

  /** Version hash of the displayed dictionary, null until it is loaded. */
  readonly versionHash = computed<string | null>(() => {
    const hashes = this.hashes();
    return hashes[this.dictionaryLocale()] ?? hashes[this.currentLanguage()] ?? null;
  });

  constructor() {
    const initialLang = this.currentLanguage();
    if (typeof document !== 'undefined') {
      document.documentElement.lang = initialLang;
    }
    this.syncNzLocale(initialLang);

    // Carica la lingua iniziale dall'API e precarica l'eventuale fallback
    void this.loadInitialTranslations();
  }

  /**
   * Carica la lingua attiva e l'inglese come fallback (in parallelo se lingua attiva != 'en').
   * Risolve sempre senza lanciare eccezioni per garantire che il bootstrap dell'app non si blocchi.
   */
  loadInitialTranslations(): Promise<TranslationDictionary[]> {
    const initialLang = this.currentLanguage();
    const tasks: Promise<TranslationDictionary>[] = [this.loadDictionary(initialLang)];
    if (initialLang !== 'en') {
      tasks.push(this.loadDictionary('en'));
    }
    return Promise.all(tasks).catch((error: unknown) => {
      console.error('Impossibile completare il caricamento iniziale delle traduzioni', error);
      return [];
    });
  }

  /**
   * Usato dall'initializer dell'app: non risolve finché le traduzioni (lingua attiva ed eventuale
   * fallback inglese) non sono caricate, riprovando con backoff. Finché è pendente l'app resta sullo
   * splash con lo spinner, senza mostrare il sito con testi mancanti.
   */
  async waitForInitialTranslations(): Promise<void> {
    const required: SupportedLanguage[] = [this.currentLanguage()];
    if (required[0] !== 'en') {
      required.push('en');
    }

    let delayMs = 1000;
    for (;;) {
      await this.loadInitialTranslations();
      if (required.every((lang) => !!this.dictionaries()[lang])) {
        return;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      delayMs = Math.min(delayMs * 2, 10000);
    }
  }

  /** Sets the region of the active tenant and loads the regional dictionary of the current language, if there is one. */
  setRegion(region: TranslationRegion | null): void {
    if (this.region() === region) {
      return;
    }
    this.region.set(region);
    this.loadRegional();
  }

  private loadRegional(): void {
    const locale = this.dictionaryLocale();
    if (locale !== this.currentLanguage()) {
      void this.loadDictionary(locale);
    }
  }

  setTenantId(tenantId: string): void {
    this.currentTenantId.set(tenantId);
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('tenant_id', tenantId);
      localStorage.setItem('ff_tenant_id', tenantId);
    }

    // Invalida la cache in memoria e le richieste in sospeso per il nuovo tenant
    this.inFlightRequests.clear();
    this.dictionaries.set({});
    this.hashes.set({});
    void this.loadInitialTranslations().then(() => this.loadRegional());
  }

  setLanguage(lang: SupportedLanguage): Promise<TranslationDictionary> {
    this.currentLanguage.set(lang);

    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem('lang', lang);
      localStorage.setItem('ff_lang', lang);
    }

    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }

    this.syncNzLocale(lang);
    this.loadRegional();
    return this.loadDictionary(lang);
  }

  /**
   * Switches the interface to a locale at runtime, without reloading the page: the dictionary (cached ones are
   * revalidated with If-None-Match), the NG-ZORRO locale and the Angular locale data follow, and for a signed-in user
   * the choice is saved on the profile.
   */
  async switchLocale(locale: SupportedLocale, options: { persist?: boolean } = {}): Promise<TranslationDictionary> {
    const language = localeLanguage(locale);
    const region = localeRegion(locale);
    this.region.set(region);
    const dictionary = this.setLanguage(language);

    await this.registerAngularLocale(locale);
    this.revalidate(this.dictionaryLocale());

    if (options.persist) {
      await this.persistLocale(locale);
    }
    return dictionary;
  }

  /** Saves the locale on the profile of the signed-in user (PUT /profile/locale); a failure never blocks the switch. */
  async persistLocale(locale: SupportedLocale): Promise<void> {
    try {
      await firstValueFrom(this.http.put(`${this.apiUrl}/profile/locale`, { locale }));
    } catch (error) {
      console.warn(`Impossibile salvare la lingua ${locale} sul profilo`, error);
    }
  }

  private async registerAngularLocale(locale: SupportedLocale): Promise<void> {
    const load = ANGULAR_LOCALE_LOADERS[locale];
    if (!load) {
      return;
    }
    try {
      const module = await load();
      registerLocaleData(module.default as Parameters<typeof registerLocaleData>[0], locale);
    } catch (error) {
      console.warn(`Dati di locale Angular non disponibili per ${locale}`, error);
    }
  }

  /** Overrides applied by the formatting pipes (settings/localization); null restores the regional defaults. */
  setFormatOverrides(overrides: RegionalFormatOverrides | null): void {
    this.formatOverrides.set(overrides);
  }

  /** Loads a dictionary: a language (it, en, de, fr) or a regional variant of it (it-CH, de-CH, fr-CH, it-IT). */
  loadDictionary(lang: string): Promise<TranslationDictionary> {
    const existing = this.dictionaries()[lang];
    if (existing) {
      return Promise.resolve(existing);
    }
    return this.requestDictionary(lang);
  }

  /** Asks the API again for a cached dictionary with its ETag: a 304 keeps the cache, a 200 replaces it. */
  revalidate(lang: string): Promise<TranslationDictionary> {
    if (!this.dictionaries()[lang]) {
      return this.loadDictionary(lang);
    }
    return this.requestDictionary(lang);
  }

  /**
   * Applies a change pushed by the server (the `translations.updated` event of the tenant channel): every loaded dictionary of the
   * changed locales is patched in memory from the delta since the version it holds, so the open pages re-render at once without a
   * reload. A version the event announces and the client already holds is skipped (the save was made from this very session).
   */
  async applyRemoteUpdate(event: TranslationsUpdatedEvent): Promise<void> {
    const tasks: Promise<unknown>[] = [];

    for (const code of event.localeCodes) {
      const lang = dictionaryKeyOfLocaleCode(code);
      if (!this.dictionaries()[lang]) {
        continue;
      }

      const announced = event.versionHashes?.[code] ?? (event.localeCodes.length === 1 ? event.versionHash : null);
      if (announced && announced === this.hashes()[lang]) {
        continue;
      }

      tasks.push(this.refresh(lang));
    }

    await Promise.all(tasks);
    this.remoteUpdates.update((count) => count + 1);
  }

  /** Patches the cached dictionary of a language with texts the client already knows (a save of this session): no request needed. */
  patchEntries(lang: string, changed: Readonly<Record<string, string>>, removed: readonly string[] = []): void {
    this.dictionaries.update((curr) => {
      const next: TranslationDictionary = { ...(curr[lang] ?? {}), ...changed };
      for (const key of removed) {
        delete next[key];
      }
      return { ...curr, [lang]: next };
    });
  }

  /** A request that never returns the answer of an older one: it waits for the request in flight and asks again. */
  private async refresh(lang: string): Promise<TranslationDictionary> {
    const inFlight = this.inFlightRequests.get(`${lang}:${this.currentTenantId()}`);
    if (inFlight) {
      await inFlight.catch(() => undefined);
    }
    return this.requestDictionary(lang);
  }

  private storageKey(lang: string): string {
    return `${this.currentTenantId() || 'guest'}:${lang}`;
  }

  private requestDictionary(lang: string): Promise<TranslationDictionary> {
    const tenantId = this.currentTenantId();
    const flightKey = `${lang}:${tenantId}`;
    const inFlight = this.inFlightRequests.get(flightKey);
    if (inFlight) {
      return inFlight;
    }

    const endpoint = `${this.apiUrl}/translations/${encodeURIComponent(apiLocaleOf(lang))}`;
    let params = new HttpParams();
    let headers = new HttpHeaders({ 'X-Tenant-ID': tenantId });
    const memoryHash = this.hashes()[lang];
    const cached = this.dictionaries()[lang];
    // The ETag of a bundle kept from an earlier visit is known synchronously: even the first request of this visit can be a 304.
    const knownHash = (cached ? memoryHash : undefined) ?? this.storage.peekHash(this.storageKey(lang));
    if (knownHash) {
      headers = headers.set('If-None-Match', `"${knownHash}"`);
    }
    if (cached && memoryHash) {
      // The version held by the client: the API answers with what changed since, not with the whole dictionary.
      params = params.set('since_version', memoryHash);
    }

    const requestPromise = (async (): Promise<TranslationDictionary> => {
      try {
        const res = await firstValueFrom(
          this.http.get<DictionaryResponse>(endpoint, { params, headers, observe: 'response' })
        );
        return this.storeDictionary(lang, res);
      } catch (error) {
        // 304: the dictionary did not change since the hash we sent
        if (error instanceof HttpErrorResponse && error.status === 304) {
          return cached ?? (await this.restoreStored(lang));
        }
        // Il dizionario non viene memorizzato: la prossima richiesta riprova
        console.error(`Impossibile caricare le traduzioni per la lingua ${lang} e tenant ${tenantId}`, error);
        return cached ?? {};
      } finally {
        this.inFlightRequests.delete(flightKey);
      }
    })();

    this.inFlightRequests.set(flightKey, requestPromise);
    return requestPromise;
  }

  /**
   * The API said 304 to the hash of a bundle kept from an earlier visit: the entries come from the storage. When they are gone
   * (storage cleared meanwhile) the stored hash is dropped and the whole dictionary is downloaded.
   */
  private async restoreStored(lang: string): Promise<TranslationDictionary> {
    const stored = await this.storage.read(this.storageKey(lang));
    if (stored && Object.keys(stored.entries).length > 0) {
      this.dictionaries.update((curr) => ({ ...curr, [lang]: stored.entries }));
      this.hashes.update((curr) => ({ ...curr, [lang]: stored.hash }));
      return stored.entries;
    }

    await this.storage.clear(this.storageKey(lang));
    this.inFlightRequests.delete(`${lang}:${this.currentTenantId()}`);
    return this.requestDictionary(lang);
  }

  private storeDictionary(lang: string, res: HttpResponse<DictionaryResponse>): TranslationDictionary {
    const cached = this.dictionaries()[lang];
    if (res.status === 304 && cached) {
      return cached;
    }

    const body = res.body;
    const hash = body?.data?.version_hash ?? res.headers.get('ETag')?.replace(/^W\//, '').replaceAll('"', '') ?? null;

    // Delta: the texts added, changed and removed since the version this client holds.
    if (body?.data?.mode === 'delta') {
      if (!cached) {
        throw new Error('Delta traduzioni senza dizionario di partenza');
      }
      const merged: TranslationDictionary = { ...cached, ...body.data.added, ...body.data.updated };
      for (const key of body.data.deleted ?? []) {
        delete merged[key];
      }
      this.keepDictionary(lang, merged, hash);
      return merged;
    }

    // Le traduzioni arrivano solo dall'API (seeders + eventuali override del tenant): il frontend non ne ha una copia
    const dict = body?.data?.entries ?? body?.data?.translations ?? body?.translations;
    if (!dict || typeof dict !== 'object' || Object.keys(dict).length === 0) {
      throw new Error('Risposta traduzioni vuota o non valida');
    }

    this.keepDictionary(lang, dict, hash);
    return dict;
  }

  private keepDictionary(lang: string, dict: TranslationDictionary, hash: string | null): void {
    this.dictionaries.update((curr) => ({ ...curr, [lang]: dict }));
    if (hash) {
      this.hashes.update((curr) => ({ ...curr, [lang]: hash }));
      void this.storage.write(this.storageKey(lang), { hash, entries: dict });
    }
  }

  async saveTranslation(key: string, value: string): Promise<void> {
    const lang = this.currentLanguage();
    const tenantId = this.currentTenantId();

    try {
      await firstValueFrom(
        this.http.post(
          `${this.apiUrl}/translations`,
          {
            tenant_id: tenantId,
            locale: lang,
            key,
            value,
          },
          {
            headers: new HttpHeaders({ 'X-Tenant-ID': tenantId }),
          }
        )
      );

      // Aggiorna lo stato reattivo in memoria
      this.dictionaries.update((curr) => ({
        ...curr,
        [lang]: {
          ...(curr[lang] ?? {}),
          [key]: value,
        },
      }));
    } catch (error) {
      console.error(`Errore nel salvataggio della traduzione per la chiave ${key}`, error);
      throw error;
    }
  }

  translate(key: string, params?: MessageParams): string {
    if (!key) return '';

    const dict = this.currentDictionary();
    let resolved = resolveTranslation(dict, key);
    if (resolved === undefined) {
      for (const fallbackLang of this.fallbackChain) {
        if (fallbackLang === this.currentLanguage()) {
          continue;
        }
        const fallbackDict = this.dictionaries()[fallbackLang];
        resolved = resolveTranslation(fallbackDict, key);
        if (resolved !== undefined) {
          break;
        }
      }
    }
    if (resolved === undefined) {
      this.missingKeys.add(key);
    }
    const text = resolved ?? key;
    const rendered = params ? this.interpolate(key, text, params, this.locale()) : text;

    // Provenance of the rendered text for the visual editor (no DOM instrumentation): see TranslationRenderRegistry.
    if (resolved !== undefined) {
      this.renderRegistry.record(rendered, key);
    }

    return rendered;
  }

  /** Text of a key in the dictionary of a given language (not the active one), e.g. a document printed in another language. */
  translateIn(lang: string, key: string): string {
    return resolveTranslation(this.dictionaries()[lang], key) ?? key;
  }

  instant(key: string, params?: MessageParams): string {
    return this.translate(key, params);
  }

  /** `{name}` placeholders and ICU plurals; a placeholder without a parameter stays as written and is logged once. */
  private interpolate(key: string, text: string, params: MessageParams, locale: string): string {
    if (!text.includes('{')) {
      return text;
    }
    return formatMessage(text, params, locale, (name) => {
      const id = `${key}:${name}`;
      if (!this.warnedPlaceholders.has(id)) {
        this.warnedPlaceholders.add(id);
        console.warn(`Parametro "${name}" mancante per la traduzione "${key}"`);
      }
    });
  }

  private syncNzLocale(lang: SupportedLanguage): void {
    this.nzI18n?.setLocale(nzLocaleOf(lang));
  }
}

export { I18nService as TranslateService };

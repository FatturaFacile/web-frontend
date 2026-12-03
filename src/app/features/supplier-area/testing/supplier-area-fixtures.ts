import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { environment } from '@env';
import { SupplierPortalUser } from '../domain/auth.model';

export const TEST_API_BASE_URL = 'https://api.fatturafacile.eu/api/v1';
export const SUPPLIER_TEST_BASE = `${TEST_API_BASE_URL}/supplier-self-service`;

/** Points the application at a fixed HTTPS API and returns the function that restores the previous value. */
export function useTestApiBase(): () => void {
  const original = environment.apiBaseUrl;
  environment.apiBaseUrl = TEST_API_BASE_URL;
  return () => {
    environment.apiBaseUrl = original;
  };
}

/** `I18nService` stand-in: the dictionary is a plain map, a missing key answers with the key (like the real service). */
export function i18nStub(dictionary: Record<string, string> = {}) {
  const language = signal<'en' | 'it' | 'de' | 'fr'>('en');
  return {
    currentLanguage: language,
    languages: [
      { code: 'it', label: 'Italiano', flag: 'IT' },
      { code: 'en', label: 'English', flag: 'EN' },
      { code: 'de', label: 'Deutsch', flag: 'DE' },
      { code: 'fr', label: 'Francais', flag: 'FR' },
    ],
    translate: (key: string) => dictionary[key] ?? key,
    instant: (key: string) => dictionary[key] ?? key,
    setLanguage: (code: 'en' | 'it' | 'de' | 'fr') => {
      language.set(code);
      return Promise.resolve({});
    },
  };
}

export function messageStub() {
  return { success: () => undefined, error: () => undefined, warning: () => undefined, info: () => undefined };
}

export function httpError(status: number, body: unknown = {}): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body, statusText: String(status) });
}

export function portalUser(overrides: Partial<SupplierPortalUser> = {}): SupplierPortalUser {
  return {
    id: 'u-1',
    name: 'Giulia Rossi',
    email: 'giulia@fornitore.test',
    orgRole: 'OWNER',
    status: 'ACTIVE',
    locale: 'it',
    twoFactorEnabled: false,
    twoFactorMethod: null,
    lastLoginAt: null,
    invitedAt: null,
    ...overrides,
  };
}

/** A far future expiry so the session timer never fires inside a test. */
export const FUTURE_EXPIRY = '2099-01-01T00:00:00Z';

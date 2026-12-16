import type { Page } from '@playwright/test';

const IT_IT_DICTIONARY: Readonly<Record<string, string>> = {
  'APP.TITLE': 'FatturaFacile',
  'a11y.skipToContent': 'Vai al contenuto principale',
  'NAV.DASHBOARD': 'Dashboard',
  'NAV.CRM': 'CRM',
  'NAV.SALES': 'Vendite',
  'NAV.INVENTORY': 'Magazzino',
  'NAV.TREASURY': 'Tesoreria',
  'NAV.SETTINGS': 'Impostazioni',
  'NAV.ALERTS': 'Avvisi',
  'NAV.PEOPLE': 'Persone',
  'NAV.FIELD_SERVICE': 'Assistenza sul campo',
  'HEADER.PROFILE': 'Profilo',
  'HEADER.SECURITY': 'Sicurezza',
  'HEADER.PREFERENCES': 'Preferenze',
  'HEADER.LOGOUT': 'Esci',
  'HEADER.THEME_LIGHT': 'Tema chiaro',
  'HEADER.THEME_DARK': 'Tema scuro',
  'HEADER.DISPLAY_PREFS': 'Preferenze di visualizzazione',
  'HEADER.DENSITY': 'Densità',
  'HEADER.DENSITY_COMPACT': 'Compatta',
  'HEADER.DENSITY_COMFORTABLE': 'Confortevole',
  'HEADER.BRAND_COLOR': 'Colore del brand',
  'HEADER.BRAND_TEAL': 'Ottanio',
  'HEADER.BRAND_INDIGO': 'Indaco',
  'HEADER.BRAND_PURPLE': 'Viola',
  'HEADER.BRAND_AMBER': 'Ambra',
  'HEADER.BRAND_RESET': 'Ripristina',
  'HEADER.TOGGLE_SIDEBAR_EXPAND': 'Espandi barra laterale',
  'HEADER.TOGGLE_SIDEBAR_COLLAPSE': 'Comprimi barra laterale',
  'COMMON.SAVE': 'Salva',
  'COMMON.CANCEL': 'Annulla',
  'COMMON.SEARCH': 'Cerca',
  'COMMON.DELETE': 'Elimina',
  'COMMON.EDIT': 'Modifica',
  'CRM.CLIENTS': 'Clienti',
  'CRM.NEW_CLIENT': 'Nuovo cliente',
  'SALES.INVOICES': 'Fatture',
  'SALES.FISCAL_DOCUMENT': 'FatturaPA',
  'CPQ.SIGN.TITLE': 'Firma preventivo',
  'CPQ.BUILDER.TITLE': 'Preventivo',
  'DESIGN_SYSTEM.APPEARANCE': 'Aspetto',
  'DESIGN_SYSTEM.THEME': 'Tema',
  'DESIGN_SYSTEM.DENSITY': 'Densità',
  'PLATFORM.NOTIFICATION_PREFERENCES': 'Preferenze notifiche',
  'PLATFORM.RECYCLE_BIN': 'Cestino',
};

const IT_CH_DICTIONARY: Readonly<Record<string, string>> = {
  ...IT_IT_DICTIONARY,
  'SALES.FISCAL_DOCUMENT': 'Fattura QR',
};

const DE_CH_DICTIONARY: Readonly<Record<string, string>> = {
  'APP.TITLE': 'FatturaFacile',
  'a11y.skipToContent': 'Zum Hauptinhalt springen',
  'NAV.DASHBOARD': 'Dashboard',
  'NAV.CRM': 'CRM',
  'NAV.SALES': 'Verkauf',
  'NAV.INVENTORY': 'Lager',
  'NAV.TREASURY': 'Treasury',
  'NAV.SETTINGS': 'Einstellungen',
  'NAV.ALERTS': 'Warnungen',
  'NAV.PEOPLE': 'Personal',
  'NAV.FIELD_SERVICE': 'Aussendienst',
  'HEADER.PROFILE': 'Profil',
  'HEADER.SECURITY': 'Sicherheit',
  'HEADER.PREFERENCES': 'Einstellungen',
  'HEADER.LOGOUT': 'Abmelden',
  'HEADER.THEME_LIGHT': 'Helles Design',
  'HEADER.THEME_DARK': 'Dunkles Design',
  'HEADER.DISPLAY_PREFS': 'Anzeigeeinstellungen',
  'HEADER.DENSITY': 'Dichte',
  'HEADER.DENSITY_COMPACT': 'Kompakt',
  'HEADER.DENSITY_COMFORTABLE': 'Komfortabel',
  'HEADER.BRAND_COLOR': 'Markenfarbe',
  'HEADER.BRAND_TEAL': 'Petrol',
  'HEADER.BRAND_INDIGO': 'Indigo',
  'HEADER.BRAND_PURPLE': 'Violett',
  'HEADER.BRAND_AMBER': 'Bernstein',
  'HEADER.BRAND_RESET': 'Zurücksetzen',
  'HEADER.TOGGLE_SIDEBAR_EXPAND': 'Seitenleiste erweitern',
  'HEADER.TOGGLE_SIDEBAR_COLLAPSE': 'Seitenleiste einklappen',
  'COMMON.SAVE': 'Speichern',
  'COMMON.CANCEL': 'Abbrechen',
  'COMMON.SEARCH': 'Suchen',
  'COMMON.DELETE': 'Löschen',
  'COMMON.EDIT': 'Bearbeiten',
  'CRM.CLIENTS': 'Kunden',
  'CRM.NEW_CLIENT': 'Neuer Kunde',
  'SALES.INVOICES': 'Rechnungen',
  'SALES.FISCAL_DOCUMENT': 'QR-Rechnung',
  'CPQ.SIGN.TITLE': 'Offerte unterzeichnen',
  'CPQ.BUILDER.TITLE': 'Offerte',
  'DESIGN_SYSTEM.APPEARANCE': 'Erscheinungsbild',
  'DESIGN_SYSTEM.THEME': 'Design',
  'DESIGN_SYSTEM.DENSITY': 'Dichte',
  'PLATFORM.NOTIFICATION_PREFERENCES': 'Benachrichtigungseinstellungen',
  'PLATFORM.RECYCLE_BIN': 'Papierkorb',
};

const FR_CH_DICTIONARY: Readonly<Record<string, string>> = {
  'APP.TITLE': 'FatturaFacile',
  'a11y.skipToContent': 'Aller au contenu principal',
  'NAV.DASHBOARD': 'Tableau de bord',
  'NAV.CRM': 'CRM',
  'NAV.SALES': 'Ventes',
  'NAV.INVENTORY': 'Stock',
  'NAV.TREASURY': 'Trésorerie',
  'NAV.SETTINGS': 'Paramètres',
  'NAV.ALERTS': 'Alertes',
  'NAV.PEOPLE': 'Personnel',
  'NAV.FIELD_SERVICE': 'Service terrain',
  'HEADER.PROFILE': 'Profil',
  'HEADER.SECURITY': 'Sécurité',
  'HEADER.PREFERENCES': 'Préférences',
  'HEADER.LOGOUT': 'Déconnexion',
  'HEADER.THEME_LIGHT': 'Thème clair',
  'HEADER.THEME_DARK': 'Thème sombre',
  'HEADER.DISPLAY_PREFS': "Préférences d'affichage",
  'HEADER.DENSITY': 'Densité',
  'HEADER.DENSITY_COMPACT': 'Compacte',
  'HEADER.DENSITY_COMFORTABLE': 'Confortable',
  'HEADER.BRAND_COLOR': 'Couleur de marque',
  'HEADER.BRAND_TEAL': 'Sarcelle',
  'HEADER.BRAND_INDIGO': 'Indigo',
  'HEADER.BRAND_PURPLE': 'Violet',
  'HEADER.BRAND_AMBER': 'Ambre',
  'HEADER.BRAND_RESET': 'Réinitialiser',
  'HEADER.TOGGLE_SIDEBAR_EXPAND': 'Développer le menu latéral',
  'HEADER.TOGGLE_SIDEBAR_COLLAPSE': 'Réduire le menu latéral',
  'COMMON.SAVE': 'Enregistrer',
  'COMMON.CANCEL': 'Annuler',
  'COMMON.SEARCH': 'Rechercher',
  'COMMON.DELETE': 'Supprimer',
  'COMMON.EDIT': 'Modifier',
  'CRM.CLIENTS': 'Clients',
  'CRM.NEW_CLIENT': 'Nouveau client',
  'SALES.INVOICES': 'Factures',
  'SALES.FISCAL_DOCUMENT': 'Facture QR',
  'CPQ.SIGN.TITLE': 'Signature du devis',
  'CPQ.BUILDER.TITLE': 'Devis',
  'DESIGN_SYSTEM.APPEARANCE': 'Apparence',
  'DESIGN_SYSTEM.THEME': 'Thème',
  'DESIGN_SYSTEM.DENSITY': 'Densité',
  'PLATFORM.NOTIFICATION_PREFERENCES': 'Préférences de notification',
  'PLATFORM.RECYCLE_BIN': 'Corbeille',
};

const EN_DICTIONARY: Readonly<Record<string, string>> = {
  'APP.TITLE': 'FatturaFacile',
  'a11y.skipToContent': 'Skip to content',
  'NAV.DASHBOARD': 'Dashboard',
  'NAV.CRM': 'CRM',
  'NAV.SALES': 'Sales',
  'NAV.INVENTORY': 'Inventory',
  'NAV.TREASURY': 'Treasury',
  'NAV.SETTINGS': 'Settings',
  'NAV.ALERTS': 'Alerts',
  'NAV.PEOPLE': 'People',
  'NAV.FIELD_SERVICE': 'Field Service',
  'HEADER.PROFILE': 'Profile',
  'HEADER.SECURITY': 'Security',
  'HEADER.PREFERENCES': 'Preferences',
  'HEADER.LOGOUT': 'Sign out',
  'HEADER.THEME_LIGHT': 'Light theme',
  'HEADER.THEME_DARK': 'Dark theme',
  'HEADER.DISPLAY_PREFS': 'Display preferences',
  'HEADER.DENSITY': 'Density',
  'HEADER.DENSITY_COMPACT': 'Compact',
  'HEADER.DENSITY_COMFORTABLE': 'Comfortable',
  'HEADER.BRAND_COLOR': 'Brand colour',
  'HEADER.BRAND_TEAL': 'Teal',
  'HEADER.BRAND_INDIGO': 'Indigo',
  'HEADER.BRAND_PURPLE': 'Purple',
  'HEADER.BRAND_AMBER': 'Amber',
  'HEADER.BRAND_RESET': 'Reset',
  'HEADER.TOGGLE_SIDEBAR_EXPAND': 'Expand sidebar',
  'HEADER.TOGGLE_SIDEBAR_COLLAPSE': 'Collapse sidebar',
  'COMMON.SAVE': 'Save',
  'COMMON.CANCEL': 'Cancel',
  'COMMON.SEARCH': 'Search',
  'COMMON.DELETE': 'Delete',
  'COMMON.EDIT': 'Edit',
  'CRM.CLIENTS': 'Clients',
  'CRM.NEW_CLIENT': 'New client',
  'SALES.INVOICES': 'Invoices',
  'SALES.FISCAL_DOCUMENT': 'Invoices',
  'CPQ.SIGN.TITLE': 'Quote signature',
  'CPQ.BUILDER.TITLE': 'Quote',
  'DESIGN_SYSTEM.APPEARANCE': 'Appearance',
  'DESIGN_SYSTEM.THEME': 'Theme',
  'DESIGN_SYSTEM.DENSITY': 'Density',
  'PLATFORM.NOTIFICATION_PREFERENCES': 'Notification preferences',
  'PLATFORM.RECYCLE_BIN': 'Recycle bin',
};

export const MOCK_I18N_DICTIONARIES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'it-IT': IT_IT_DICTIONARY,
  'it-CH': IT_CH_DICTIONARY,
  'de-CH': DE_CH_DICTIONARY,
  'fr-CH': FR_CH_DICTIONARY,
  en: EN_DICTIONARY,
  it: IT_IT_DICTIONARY,
  de: DE_CH_DICTIONARY,
  fr: FR_CH_DICTIONARY,
};

export function extractLocaleFromUrl(url: string): string {
  const pathMatch = url.match(/\/api\/v1\/(?:i18n\/bundles|translations)\/([^/?#]+)/);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]);
  }
  try {
    const parsed = new URL(url, 'https://localhost:4200');
    const queryLocale = parsed.searchParams.get('locale');
    if (queryLocale) {
      return queryLocale;
    }
  } catch {
    // Ignore malformed URLs and fall back to 'en'.
  }
  return 'en';
}

export function getMockDictionary(locale: string): Record<string, string> {
  const baseLang = locale.split('-')[0] ?? 'en';
  const dict =
    MOCK_I18N_DICTIONARIES[locale] ??
    MOCK_I18N_DICTIONARIES[baseLang] ??
    MOCK_I18N_DICTIONARIES['en'];
  return { ...dict };
}

export function buildI18nBundleBody(url: string): string {
  const locale = extractLocaleFromUrl(url);
  return JSON.stringify({
    success: true,
    message: 'ok',
    data: {
      locale,
      version_hash: `e2e-mock-${locale}`,
      entries: getMockDictionary(locale),
    },
  });
}

export function buildFeatureDictionaryBody(url: string): string {
  const locale = extractLocaleFromUrl(url);
  return JSON.stringify({
    success: true,
    message: 'ok',
    data: {
      texts: getMockDictionary(locale),
      version: `e2e-mock-${locale}`,
    },
  });
}

export function hasValidI18nDictionary(body: string): boolean {
  try {
    const parsed = JSON.parse(body) as {
      data?: { entries?: unknown; translations?: unknown };
      translations?: unknown;
    } | null;
    const candidates = [
      parsed?.data?.entries,
      parsed?.data?.translations,
      parsed?.translations,
    ];
    return candidates.some(
      (candidate) =>
        candidate !== null &&
        typeof candidate === 'object' &&
        !Array.isArray(candidate) &&
        Object.keys(candidate as Record<string, unknown>).length > 0,
    );
  } catch {
    return false;
  }
}

export async function mockI18nRoutes(
  page: Page,
  onBundleRequest?: (locale: string) => void,
): Promise<void> {
  await page.route('**/api/v1/i18n/**', async (route) => {
    const url = route.request().url();
    const locale = extractLocaleFromUrl(url);
    onBundleRequest?.(locale);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: buildI18nBundleBody(url),
    });
  });

  await page.route('**/api/v1/translations/**', async (route) => {
    const url = route.request().url();
    const locale = extractLocaleFromUrl(url);
    onBundleRequest?.(locale);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: buildI18nBundleBody(url),
    });
  });

  await page.route('**/api/v1/profile/locale', async (route) => {
    let locale = 'en';
    try {
      const payload = route.request().postDataJSON() as { locale?: string } | null;
      if (payload?.locale) {
        locale = payload.locale;
      }
    } catch {
      // Ignore missing body.
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { locale } }),
    });
  });

  await page.route('**/api/v1/eam/dictionary**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: buildFeatureDictionaryBody(route.request().url()),
    });
  });

  await page.route('**/api/v1/public/dock-scheduling/dictionary**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: buildFeatureDictionaryBody(route.request().url()),
    });
  });
}

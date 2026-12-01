import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FXP_ALERT_STATUSES,
  FXP_BREACH_DIRECTIONS,
  FXP_CLAUSE_LOCALES,
  FXP_CORRIDOR_STATUSES,
  FXP_COST_BASES,
  FXP_CURRENCIES,
  FXP_DOCUMENT_TYPES,
  FXP_EVALUATION_OUTCOMES,
  FXP_FX_SOURCES,
  FXP_MARGIN_STATUSES,
  FXP_NO_MARGIN_REASONS,
  FXP_PEG_SOURCES,
  FXP_PROPOSAL_STATUSES,
  FXP_REPRICE_ACTIONS,
  FXP_ROUNDING_DIRECTIONS,
  FXP_ROUNDING_STRATEGIES,
  FXP_THRESHOLD_SOURCES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDERS = join('database', 'seeders', 'Translations');
const UI_SEEDER = join(SEEDERS, 'MultiCurrencyPricingUiFrontendTranslations.php');
const CATALOG_SEEDER = join(SEEDERS, 'MultiCurrencyPricingCatalogTranslations.php');

/** Families the backend catalog seeder owns (`MultiCurrencyPricingCatalogTranslations`): the screens use them, the UI seeder must not define them. */
const CATALOG_FAMILIES = /^FXP\.(V|ERR|ROUNDING)\./;

/** The sources of the feature and the screens of the quotes and the orders that host the margin guard. */
function sources(): { file: string; text: string }[] {
  const feature = readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
  const hosts = [
    '../sales/cycle/quotes/quotes.component.ts',
    '../sales/cycle/quotes/quotes.component.html',
    '../sales/cycle/orders/orders.component.ts',
    '../sales/cycle/orders/orders.component.html',
  ].map((file) => ({ file, text: readFileSync(resolve(__dirname, file), 'utf8') }));

  return [...feature, ...hosts];
}

/** Keys that only start a family: the code completes them with a value at runtime (derived below). */
const FAMILY_PREFIXES = ['FXP.UI.clause.lang', 'FXP.UI.corridor.position'];

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/FXP\.UI(?:\.[A-Za-z0-9_]+){2,}/g)) {
      if (!FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.FX_PRICING[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (PDF languages, positions of the spot rate, outcomes of the evaluation). */
function derivedKeys(): string[] {
  return [
    ...FXP_CLAUSE_LOCALES.map((locale) => `FXP.UI.clause.lang.${locale}`),
    ...['below', 'inside', 'above'].map((place) => `FXP.UI.corridor.position.${place}`),
    ...FXP_EVALUATION_OUTCOMES.map((outcome) => `FXP.UI.outcome.${outcome}`),
  ];
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

/** API error codes the screens show through `FXP.ERR.<code>` (the ones of the exceptions of the module and the margin guard). */
const ERROR_CODES = [
  'rounding_tier_invalid',
  'rounding_tier_range',
  'rounding_tier_overlap',
  'rounding_step_required',
  'rounding_profile_in_use',
  'rounding_profile_read_only',
  'same_currency',
  'fx_rate_invalid',
  'base_price_list_required',
  'validity_range_invalid',
  'code_taken',
  'price_invalid',
  'item_exists',
  'no_base_amount',
  'fx_rate_unavailable',
  'currency_unsupported',
  'price_list_not_found',
  'proposal_not_pending',
  'override_reason_required',
  'margin_below_minimum',
];

/** Codes of the shipped rounding profiles (`FXP.ROUNDING.<CODE>` names). */
const ROUNDING_PROFILES = [
  'CHF_5_RAPPEN',
  'RETAIL_90',
  'RETAIL_95',
  'INDUSTRIAL_4',
  'EU_CENT',
  'TIERED_RETAIL',
];

/** Labels of the enumerations and codes the screens show through `FXP.V.*`, `FXP.ERR.*` and `FXP.ROUNDING.*`. */
function catalogKeys(): string[] {
  const enums: Record<string, readonly string[]> = {
    CURRENCY: [...FXP_CURRENCIES, 'ANY'],
    PEG_SOURCE: FXP_PEG_SOURCES,
    FX_SOURCE: FXP_FX_SOURCES,
    ROUNDING_STRATEGY: FXP_ROUNDING_STRATEGIES,
    ROUNDING_DIRECTION: FXP_ROUNDING_DIRECTIONS,
    CORRIDOR_STATUS: FXP_CORRIDOR_STATUSES,
    BREACH_DIRECTION: FXP_BREACH_DIRECTIONS,
    PROPOSAL_STATUS: FXP_PROPOSAL_STATUSES,
    DOC_TYPE: FXP_DOCUMENT_TYPES,
    ALERT_STATUS: FXP_ALERT_STATUSES,
    MARGIN_STATUS: FXP_MARGIN_STATUSES,
    REPRICE_ACTION: FXP_REPRICE_ACTIONS,
    THRESHOLD_SOURCE: FXP_THRESHOLD_SOURCES,
    COST_BASIS: FXP_COST_BASES,
    NO_MARGIN_REASON: FXP_NO_MARGIN_REASONS,
  };

  return [
    ...Object.entries(enums).flatMap(([name, values]) =>
      values.map((value) => `FXP.V.${name}.${value}`),
    ),
    ...ERROR_CODES.map((code) => `FXP.ERR.${code}`),
    ...ROUNDING_PROFILES.map((code) => `FXP.ROUNDING.${code}`),
  ];
}

/** The entries of a seeder file: key => the four texts [it, en, de, fr] (one entry per line). */
function seederEntries(path: string): Map<string, string[]> {
  const entries = new Map<string, string[]>();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
    if (match) {
      entries.set(
        match[1],
        match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
      );
    }
  }
  return entries;
}

function placeholdersOf(text: string): string {
  return [...text.matchAll(/\{([A-Za-z0-9_]+)\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');
}

describe('fx pricing translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(200);
    expect(interfaceKeys()).toContain('NAV.FX_PRICING');
    expect(interfaceKeys()).toContain('NAV.FX_PRICING_PROFILES');
    expect(interfaceKeys()).toContain('PAGE_TITLE.FX_PRICING_DETAIL');
    expect(interfaceKeys()).toContain('FXP.UI.wizard.apply');
    expect(interfaceKeys()).toContain('FXP.UI.guard.unlockButton');
    expect(interfaceKeys()).toContain('FXP.UI.clause.lang.de');
    expect(interfaceKeys()).toContain('FXP.UI.outcome.NO_RATE');
    expect(catalogKeys()).toContain('FXP.V.MARGIN_STATUS.BREACHED');
    expect(catalogKeys()).toContain('FXP.ERR.margin_below_minimum');
    expect(new Set(catalogKeys()).size).toBe(catalogKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('uses the error codes of the API only through the dictionary', () => {
    const used = new Set<string>();
    for (const { text } of sources()) {
      for (const match of text.matchAll(/FXP\.ERR\.([a-z_0-9]+)/g)) {
        used.add(match[1]);
      }
    }

    expect(used.has('margin_below_minimum')).toBe(true);
    expect([...used].filter((code) => !ERROR_CODES.includes(code))).toEqual([]);
  });

  it('uses only enumeration labels the catalog seeder defines', () => {
    const known = new Set(catalogKeys());
    const used = new Set<string>();
    for (const { text } of sources()) {
      for (const match of text.matchAll(/FXP\.V\.[A-Z_]+\.[A-Za-z_0-9]+/g)) {
        used.add(match[0]);
      }
    }

    expect([...used].filter((key) => !known.has(key))).toEqual([]);
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...interfaceKeys(), ...catalogKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const uiPath = resolve(apiRoot, UI_SEEDER);
  const catalogPath = resolve(apiRoot, CATALOG_SEEDER);

  it.skipIf(!existsSync(uiPath))(
    'has all four locales, and the same placeholders in each, for every key in the UI seeder file',
    () => {
      const entries = seederEntries(uiPath);

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const placeholders = [...entries]
        .filter(([, texts]) => new Set(texts.map(placeholdersOf)).size > 1)
        .map(([key]) => key);
      const missing = interfaceKeys().filter((key) => !entries.has(key));
      const foreign = [...entries.keys()].filter((key) => CATALOG_FAMILIES.test(key));
      const unused = [...entries.keys()].filter((key) => !interfaceKeys().includes(key));

      expect(incomplete).toEqual([]);
      expect(placeholders).toEqual([]);
      expect(missing).toEqual([]);
      expect(foreign).toEqual([]);
      expect(unused).toEqual([]);
    },
  );

  it.skipIf(!existsSync(uiPath) || !existsSync(catalogPath))(
    'defines every catalog key the screens use in the catalog seeder and none of them twice',
    () => {
      const catalog = seederEntries(catalogPath);
      const ui = seederEntries(uiPath);

      expect(catalogKeys().filter((key) => !catalog.has(key))).toEqual([]);
      expect([...ui.keys()].filter((key) => catalog.has(key))).toEqual([]);
    },
  );
});

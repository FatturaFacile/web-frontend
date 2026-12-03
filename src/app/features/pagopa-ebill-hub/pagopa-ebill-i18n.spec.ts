import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EBILL_HUB_FALLBACKS,
  EBILL_HUB_NETWORKS,
  EBILL_HUB_PROVIDERS,
  EBILL_HUB_SUBSCRIPTION_STATUSES,
  EBILL_HUB_TX_STATUSES,
  PAGOPA_AUX_DIGITS,
  PAGOPA_FDR_STATUSES,
  PAGOPA_GPD_STATUSES,
  PAGOPA_INSTALLMENT_STATUSES,
  PAGOPA_PAYMENT_STATUSES,
  PAGOPA_PROVIDERS,
  PAGOPA_RECON_STATES,
  PAGOPA_SPLIT_KINDS,
  PAGOPA_TRANSPORTS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'PagoPaEbillHubUiFrontendTranslations.php');

/** Families the backend catalog owns: the screens use them, the UI seeder must not define them. */
const CATALOG_FAMILIES = /^(PAGOPA|EBILL_HUB)\.(V|MSG|ERR)\./;

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = ['PAGOPA.CONFIG.provider', 'EBILL_HUB.LOOKUP.mode_'];

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Interface keys written in full in the sources, the menu, the routes and the invoice detail. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../sales/components/invoices/invoice-detail-modal.component.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/(?:PAGOPA|EBILL_HUB)(?:\.[A-Za-z0-9_]+)+/g)) {
      if (!CATALOG_FAMILIES.test(match[0]) && !FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.(?:PAGOPA|EBILL|FISCAL_PAGOPA)[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature. */
function derivedKeys(): string[] {
  return [
    ...PAGOPA_PROVIDERS.map((provider) => `PAGOPA.CONFIG.provider.${provider}`),
    ['customer', 'email', 'uid', 'ebill_account_id'].map((mode) => `EBILL_HUB.LOOKUP.mode_${mode}`),
    'PAGOPA.FEEDBACK.unknown',
    'EBILL_HUB.FEEDBACK.unknown',
  ].flat();
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

/** Labels of the enumerations the screens show through `PAGOPA.V.*` and `EBILL_HUB.V.*` (owned by the backend catalog). */
function catalogKeys(): string[] {
  const enums: Record<string, readonly string[]> = {
    'PAGOPA.V.AUX_DIGIT': PAGOPA_AUX_DIGITS,
    'PAGOPA.V.GPD_STATUS': PAGOPA_GPD_STATUSES,
    'PAGOPA.V.PAYMENT_STATUS': PAGOPA_PAYMENT_STATUSES,
    'PAGOPA.V.FDR_STATUS': PAGOPA_FDR_STATUSES,
    'PAGOPA.V.INSTALLMENT_STATUS': PAGOPA_INSTALLMENT_STATUSES,
    'PAGOPA.V.TRANSPORT': PAGOPA_TRANSPORTS,
    'PAGOPA.V.SPLIT_KIND': PAGOPA_SPLIT_KINDS,
    'PAGOPA.V.RECON_STATE': PAGOPA_RECON_STATES,
    'EBILL_HUB.V.SUB_STATUS': EBILL_HUB_SUBSCRIPTION_STATUSES,
    'EBILL_HUB.V.TX_STATUS': EBILL_HUB_TX_STATUSES,
    'EBILL_HUB.V.FALLBACK': EBILL_HUB_FALLBACKS,
    'EBILL_HUB.V.NETWORK': EBILL_HUB_NETWORKS,
    'EBILL_HUB.V.PROVIDER': EBILL_HUB_PROVIDERS,
  };

  return Object.entries(enums).flatMap(([family, values]) =>
    values.map((value) => `${family}.${value}`),
  );
}

/** The keys the UI seeder defines, read from the PHP source. */
function seederKeys(): string[] {
  const path = resolve(process.cwd(), '..', 'web-api', SEEDER);
  const root = process.env['API_ROOT'];
  const file = root ? resolve(root, SEEDER) : path;
  return existsSync(file)
    ? [...readFileSync(file, 'utf8').matchAll(/^\s*'([A-Z_]+(?:\.[A-Za-z0-9_]+)+)' =>/gm)].map((m) => m[1])
    : [];
}

describe('pagopa ebill hub translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(150);
    expect(interfaceKeys()).toContain('NAV.FISCAL_PAGOPA_EBILL');
    expect(interfaceKeys()).toContain('PAGE_TITLE.EBILL_HUB');
    expect(interfaceKeys()).toContain('PAGOPA.COCKPIT.colNotices');
    expect(interfaceKeys()).toContain('EBILL_HUB.TX.confirmFallback');
    expect(catalogKeys()).toContain('PAGOPA.V.GPD_STATUS.pending_publish');
    expect(catalogKeys()).toContain('EBILL_HUB.V.TX_STATUS.fallback_triggered');
    expect(new Set(catalogKeys()).size).toBe(catalogKeys().length);
  });

  it('adds no string to the frontend: the sources carry no dictionary and no i18n json file exists', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
    expect(readdirSync(__dirname).filter((file) => file.endsWith('.json'))).toEqual([]);
  });

  it('defines every interface key of the sources in the UI seeder', () => {
    const defined = new Set(seederKeys());
    if (defined.size === 0) {
      return;
    }
    expect(interfaceKeys().filter((key) => !defined.has(key))).toEqual([]);
  });

  it('keeps the catalog families out of the UI seeder', () => {
    expect(seederKeys().filter((key) => CATALOG_FAMILIES.test(key))).toEqual([]);
  });

  describe.skipIf(!hasSeededDictionaries)('seeded dictionaries', () => {
    it('serves every interface and catalog key in the four languages', () => {
      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = [...interfaceKeys(), ...catalogKeys()].filter((key) => !(key in dictionary));
        expect(missing, language).toEqual([]);
      }
    });
  });
});

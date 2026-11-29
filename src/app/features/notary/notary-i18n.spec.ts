import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NT_ASSET_TYPES,
  NT_CANTONS,
  NT_CHECKLIST_ITEM_TYPES,
  NT_CHECKLIST_STATUSES,
  NT_DEED_CATEGORIES,
  NT_DOSSIER_STATUSES,
  NT_DUE_DILIGENCE_STATUSES,
  NT_ESCROW_STATUSES,
  NT_INSTRUMENT_KINDS,
  NT_JURISDICTIONS,
  NT_LEDGER_BUCKETS,
  NT_LEDGER_MOVEMENT_TYPES,
  NT_MARITAL_REGIMES,
  NT_MUI_STATUSES,
  NT_PARTY_ROLES,
  NT_PROPERTY_SCENARIOS,
  NT_REPERTORY_SERIES,
  NT_RISK_LEVELS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'NotaryUiFrontendTranslations.php');

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/NOTARY\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.NOTARY[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = ['NOTARY.UI.ledger.dialog'];

/** Keys the code builds from a value of the feature (a dialog of the ledger). */
function derivedKeys(): string[] {
  return ['payment', 'debit', 'release', 'interest', 'remit'].map(
    (dialog) => `NOTARY.UI.ledger.dialog.${dialog}`,
  );
}

function interfaceKeys(): string[] {
  return [
    ...new Set([
      ...literalKeys().filter((key) => !FAMILY_PREFIXES.includes(key)),
      ...derivedKeys(),
    ]),
  ];
}

/** Labels of the enumerations and codes the screens show through `NOTARY.V.*`, `NOTARY.TAX.*` and `NOTARY.AML.*`. */
function catalogKeys(): string[] {
  const values = [
    ...NT_JURISDICTIONS,
    ...NT_CANTONS,
    ...NT_DEED_CATEGORIES,
    ...NT_DOSSIER_STATUSES,
    ...NT_PROPERTY_SCENARIOS,
    ...NT_PARTY_ROLES,
    ...NT_MARITAL_REGIMES,
    ...NT_ASSET_TYPES,
    ...NT_CHECKLIST_ITEM_TYPES,
    ...NT_CHECKLIST_STATUSES,
    ...NT_INSTRUMENT_KINDS,
    ...NT_RISK_LEVELS,
    ...NT_DUE_DILIGENCE_STATUSES,
    ...NT_REPERTORY_SERIES,
    ...NT_MUI_STATUSES,
    ...NT_ESCROW_STATUSES,
    ...NT_LEDGER_BUCKETS,
    ...NT_LEDGER_MOVEMENT_TYPES,
    'quote',
    'invoice',
    'in',
    'out',
    'dedicated_l147',
    'klientengeldkonto',
    'ordinary',
    'none',
    'uif',
    'mros',
  ].filter((value) => value !== 'klientengeldkonto');
  const taxes = [
    'registration_tax',
    'mortgage_tax',
    'cadastral_tax',
    'stamp_duty',
    'mortgage_fee',
    'substitute_tax',
    'first_home_credit',
    'archive_tax',
    'land_registry_fee',
    'transfer_duty',
    'stamp_emolument',
    'real_estate_gain_tax',
  ];
  const reasons = [
    'pep',
    'high_risk_country',
    'beneficial_owner_missing',
    'cash_above_limit',
    'cash_payment',
    'complex_structure',
    'high_value',
    'identity_not_verified',
  ];

  return [
    ...values.map((value) => `NOTARY.V.${value}`),
    'NOTARY.V.klientengeld',
    ...taxes.map((code) => `NOTARY.TAX.${code}`),
    ...reasons.map((reason) => `NOTARY.AML.${reason}`),
  ];
}

describe('notary translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(250);
    expect(interfaceKeys()).toContain('NAV.NOTARY');
    expect(interfaceKeys()).toContain('PAGE_TITLE.NOTARY_LEDGER');
    expect(interfaceKeys()).toContain('NOTARY.UI.ledger.dialog.release');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
    expect(catalogKeys()).toContain('NOTARY.V.transcribed_clean');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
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
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the notary seeder file',
    () => {
      const entries = new Map<string, string[]>();
      for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
        const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
        if (match) {
          entries.set(
            match[1],
            match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
          );
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = interfaceKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import {
  POS_CASH_MOVEMENT_TYPES,
  POS_DOCUMENT_TYPES,
  POS_TENDER_TYPES,
} from './pos-terminal.models';
import { POS_CONFLICT_CODES } from './pos-util';

const SEEDER = join('database', 'seeders', 'Translations', 'PosTerminalUiFrontendTranslations.php');

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) =>
        file.endsWith('.ts') && !file.endsWith('.spec.ts') && file !== 'pos-test-fixtures.ts',
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys the code builds from a value (`'PREFIX.' + value`). */
function derivedKeys(): string[] {
  const family = (prefix: string, values: readonly string[]) =>
    values.map((value) => `${prefix}.${value}`);
  return [
    ...family('POSTERMINAL.UI.cart.field', ['quantity', 'discount', 'price']),
    ...family('POSTERMINAL.UI.customer.err', [
      'name',
      'vat',
      'fiscal_code',
      'fiscal_id_required',
      'sdi',
      'pec',
      'uid',
      'address',
      'email',
    ]),
    ...family('POSTERMINAL.UI.issue', [
      'customer_required',
      'fiscal_id_required',
      'sdi_or_pec_required',
      'address_required',
      'uid_required',
    ]),
    ...family('POSTERMINAL.UI.display.pay', [...POS_TENDER_TYPES, 'qr_bill']),
    ...family('POSTERMINAL.UI.report.cash', [
      'opening_cash_float',
      'cash_sales',
      'cash_in',
      'cash_out',
      'safe_drops',
      'expected_closing_cash',
      'counted_closing_cash',
      'cash_difference_amount',
    ]).map((key) => key.replace('report.cash.', 'report.cash_')),
    ...family('POSTERMINAL.UI.terminals', [
      'search',
      'customer',
      'park',
      'split_payment',
      'quick_cash',
      'cancel',
    ]).map((key) => key.replace('terminals.', 'terminals.shortcut_')),
    ...family('POSTERMINAL.V.tender_type', POS_TENDER_TYPES),
    ...family('POSTERMINAL.V.document_type', POS_DOCUMENT_TYPES),
    ...family('POSTERMINAL.V.cash_movement_type', POS_CASH_MOVEMENT_TYPES),
    ...family('POSTERMINAL.V.conflict', POS_CONFLICT_CODES),
    ...family('POSTERMINAL.V.connection', ['online', 'offline', 'syncing']),
    ...family('POSTERMINAL.V.issue', ['conflict', 'failed']),
    ...family('POSTERMINAL.V.variance', ['balanced', 'over', 'short']),
    ...family('POSTERMINAL.V.rounding_mode', ['none', 'chf_005']),
  ];
}

/** Literal keys of the sources; a literal that ends with a dot starts a family completed at runtime. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/POSTERMINAL\.(?:UI|V)\.[A-Za-z0-9_.]*/g)) {
      if (!/[._]$/.test(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.POS_[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }
  return [...keys];
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('POS terminal translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(250);
    expect(requiredKeys()).toContain('NAV.POS_TERMINAL');
    expect(requiredKeys()).toContain('POSTERMINAL.UI.pay.confirm');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );
      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the POS terminal seeder file',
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
      const missing = requiredKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});

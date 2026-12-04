import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONSIGNMENT_AGREEMENT_STATUSES,
  CONSIGNMENT_AGREEMENT_TYPES,
  CONSIGNMENT_CONSUMPTION_MODES,
  CONSIGNMENT_DIRECTIONS,
  CONSIGNMENT_INTRASTAT_SECTIONS,
  CONSIGNMENT_JURISDICTIONS,
  CONSIGNMENT_LOT_STATUSES,
  CONSIGNMENT_MOVEMENT_TYPES,
  CONSIGNMENT_TRAFFIC_LIGHTS,
  CONSIGNMENT_TREATMENTS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDERS = [
  join('database', 'seeders', 'Translations', 'ConsignmentStockUiTranslations.php'),
  join('database', 'seeders', 'Translations', 'ConsignmentStockTranslations.php'),
];

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/**
 * Keys written in full in the sources. A literal that ends with a dot before its closing quote starts a family
 * (`'CONSIGNMENT.V.' + type`): it is completed by a value at runtime and is not an entry of the dictionary.
 */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/['"]((?:CONSIGNMENT\.[A-Za-z0-9_.]*[A-Za-z0-9])|(?:(?:NAV|PAGE_TITLE)\.CONSIGNMENT[A-Z_]*))['"]/g)) {
      keys.add(match[1]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (the labels of enumerations). */
function derivedKeys(): string[] {
  const families: Record<string, readonly string[]> = {
    DIRECTION: CONSIGNMENT_DIRECTIONS,
    AGREEMENT_TYPE: CONSIGNMENT_AGREEMENT_TYPES,
    AGREEMENT_STATUS: CONSIGNMENT_AGREEMENT_STATUSES,
    JURISDICTION: CONSIGNMENT_JURISDICTIONS,
    LOT_STATUS: CONSIGNMENT_LOT_STATUSES,
    TRAFFIC_LIGHT: CONSIGNMENT_TRAFFIC_LIGHTS,
    MOVEMENT: CONSIGNMENT_MOVEMENT_TYPES,
    INTRASTAT: CONSIGNMENT_INTRASTAT_SECTIONS,
    MODE: CONSIGNMENT_CONSUMPTION_MODES,
    TREATMENT: CONSIGNMENT_TREATMENTS,
    DOCUMENT: ['sales_invoice', 'purchase_order'],
  };

  return Object.entries(families).flatMap(([family, values]) => values.map((value) => `CONSIGNMENT.V.${family}.${value}`));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('consignment stock translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.CONSIGNMENT');
    expect(requiredKeys()).toContain('PAGE_TITLE.CONSIGNMENT_DASHBOARD');
    expect(requiredKeys()).toContain('CONSIGNMENT.V.LOT_STATUS.open');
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
  const seederPaths = SEEDERS.map((seeder) => resolve(apiRoot, seeder));

  it.skipIf(!seederPaths.every((path) => existsSync(path)))(
    'has all four locales for every key in the seeder files',
    () => {
      const entries = new Map<string, string[]>();
      for (const path of seederPaths) {
        for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
          const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
          if (match) {
            entries.set(
              match[1],
              match[2].split(/',\s*'/).map((entry) => entry.replace(/^'|'$/g, '')),
            );
          }
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((entry) => entry.trim() === ''))
        .map(([key]) => key);
      const missing = requiredKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});
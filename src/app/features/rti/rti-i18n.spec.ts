import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RTI_AGING_BUCKETS,
  RTI_BILLING_CYCLES,
  RTI_BILLING_STATUSES,
  RTI_BILLING_TYPES,
  RTI_CATEGORIES,
  RTI_COUNTERPARTY_TYPES,
  RTI_CYCLE_STATUSES,
  RTI_CYCLE_TYPES,
  RTI_DEPOSIT_ENTRY_TYPES,
  RTI_HOLDER_TYPES,
  RTI_MOVEMENT_TYPES,
  RTI_PICKUP_STATUSES,
  RTI_TRACKING_MODES,
  RTI_UNIT_STATUSES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDERS = [
  join('database', 'seeders', 'Translations', 'RtiUiTranslations.php'),
  join('database', 'seeders', 'Translations', 'RtiTranslations.php'),
];

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/**
 * Keys written in full in the sources. A literal that ends with a dot before its closing quote starts a family
 * (`'RTI.V.' + type`): it is completed by a value at runtime and is not an entry of the dictionary.
 */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/['"]((?:RTI\.[A-Za-z0-9_.]*[A-Za-z0-9])|(?:(?:NAV|PAGE_TITLE)\.RTI[A-Z_]*))['"]/g)) {
      keys.add(match[1]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (the labels of enumerations). */
function derivedKeys(): string[] {
  const families: Record<string, readonly string[]> = {
    CATEGORY: RTI_CATEGORIES,
    TRACKING: RTI_TRACKING_MODES,
    BILLING_CYCLE: RTI_BILLING_CYCLES,
    UNIT_STATUS: RTI_UNIT_STATUSES,
    COUNTERPARTY: RTI_COUNTERPARTY_TYPES,
    HOLDER: RTI_HOLDER_TYPES,
    MOVEMENT: RTI_MOVEMENT_TYPES,
    CYCLE_TYPE: RTI_CYCLE_TYPES,
    CYCLE_STATUS: RTI_CYCLE_STATUSES,
    BILLING_TYPE: RTI_BILLING_TYPES,
    BILLING_STATUS: RTI_BILLING_STATUSES,
    PICKUP_STATUS: RTI_PICKUP_STATUSES,
    BUCKET: RTI_AGING_BUCKETS,
    DEPOSIT_ENTRY: RTI_DEPOSIT_ENTRY_TYPES,
    VIA: ['internal', 'portal'],
    LINE_KIND: ['open', 'returned'],
    SOURCE: ['counterparty_type_rule', 'counterparty_rule', 'tier_type_rule', 'tier_rule', 'container_type_default'],
    BLOCK: [
      'returned_pending_sanitation',
      'in_sanitation',
      'quarantined_incompatible',
      'inspection_expired',
      'inspection_overdue',
      'maintenance',
      'lost_billed',
      'scrapped',
      'already_out',
    ],
  };

  const consoleModes = ['dispatch', 'return', 'transfer', 'lost', 'adjust'];

  return [
    ...Object.entries(families).flatMap(([family, values]) => values.map((value) => `RTI.V.${family}.${value}`)),
    ...consoleModes.flatMap((mode) => [`RTI.UI.mode_${mode}`, `RTI.UI.submit_${mode}`]),
  ];
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('returnable transport items translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(150);
    expect(requiredKeys()).toContain('NAV.RTI_DEPOSITS');
    expect(requiredKeys()).toContain('PAGE_TITLE.RTI_DEPOSITS');
    expect(requiredKeys()).toContain('RTI.UI.deposit_ledger');
    expect(requiredKeys()).toContain('RTI.V.CATEGORY.epal_eur1');
    expect(requiredKeys()).toContain('RTI.V.DEPOSIT_ENTRY.forfeit');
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
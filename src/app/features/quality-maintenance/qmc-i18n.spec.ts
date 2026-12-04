import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { QMC_ISHIKAWA_CATEGORIES, QMC_NCR_SOURCES, QMC_PREVENTION_TYPES } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { EIGHT_D_DISCIPLINES, QMC_ALERT_TYPES, qmcEnumLabelKeys } from './qmc.util';

const SEEDER_DIR = join('database', 'seeders', 'Translations');
const UI_SEEDER = join(SEEDER_DIR, 'QualityMaintenanceUiFrontendTranslations.php');
const CATALOG_SEEDER = join(SEEDER_DIR, 'QualityMaintenanceCatalogTranslations.php');

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys of the namespaces the screens must not seed: they belong to the quality-maintenance API module. */
const API_NAMESPACES = /^QMC\.(V|MSG|ERR|ALERT)\./;

/** Keys that only start a family: they are completed by a value at runtime and are not entries of the dictionary. */
const FAMILY_PREFIXES = [
  'QMC.UI.alertSeverity',
  'QMC.UI.effectiveness',
  'QMC.UI.ishikawa',
  'QMC.UI.prevention',
  'QMC.UI.tolerance',
  'QMC.UI.ncrSource',
  'QMC.UI.eightD.d',
  'QMC.UI.eightD.d2',
];

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/QMC\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.QMC[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature. */
function derivedKeys(): string[] {
  return [
    'QMC.UI.tolerance.warning_near_limit',
    'QMC.UI.alertSeverity.high',
    'QMC.UI.alertSeverity.critical',
    ...QMC_ISHIKAWA_CATEGORIES.map((category) => `QMC.UI.ishikawa.${category}`),
    ...QMC_PREVENTION_TYPES.map((type) => `QMC.UI.prevention.${type}`),
    ...QMC_NCR_SOURCES.map((source) => `QMC.UI.ncrSource.${source}`),
    ...EIGHT_D_DISCIPLINES.map((n) => `QMC.UI.eightD.d${n}.name`),
    ...['who', 'what', 'where', 'when', 'why', 'how', 'how_many'].map(
      (field) => `QMC.UI.eightD.d2.${field}`,
    ),
  ];
}

function requiredKeys(): string[] {
  return [
    ...new Set([
      ...literalKeys().filter((key) => !FAMILY_PREFIXES.includes(key)),
      ...derivedKeys(),
    ]),
  ];
}

/** Keys the screens use that the API module seeds: the labels of the enumerations and of the alerts. */
function catalogKeys(): string[] {
  return [...qmcEnumLabelKeys(), ...QMC_ALERT_TYPES.map((type) => `QMC.ALERT.${type}`)];
}

/** The entries `'KEY' => [it, en, de, fr],` of a seeder file. */
function entriesOf(path: string): Map<string, string[]> {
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

describe('quality-maintenance translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(300);
    expect(requiredKeys()).toContain('NAV.QMC');
    expect(requiredKeys()).toContain('PAGE_TITLE.QMC_WORK_ORDERS');
    expect(requiredKeys()).toContain('QMC.UI.eightD.d4.name');
    expect(requiredKeys()).toContain('QMC.UI.tolerance.warning_near_limit');
    expect(catalogKeys()).toContain('QMC.V.WO_KIND.breakdown');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('leaves the keys of the API namespaces to the API module', () => {
    expect(requiredKeys().filter((key) => API_NAMESPACES.test(key))).toEqual([]);
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...requiredKeys(), ...catalogKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const uiSeeder = resolve(apiRoot, UI_SEEDER);
  const catalogSeeder = resolve(apiRoot, CATALOG_SEEDER);

  it.skipIf(!existsSync(uiSeeder))(
    'has all four locales for every key in the quality-maintenance UI seeder file',
    () => {
      const entries = entriesOf(uiSeeder);

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = requiredKeys().filter((key) => !entries.has(key));
      const foreign = [...entries.keys()].filter((key) => API_NAMESPACES.test(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
      expect(foreign).toEqual([]);
    },
  );

  it.skipIf(!existsSync(catalogSeeder))(
    'has every enumeration and alert label the screens use in the API catalog seeder',
    () => {
      const entries = entriesOf(catalogSeeder);

      const missing = catalogKeys().filter((key) => !entries.has(key));
      const incomplete = catalogKeys().filter((key) => {
        const texts = entries.get(key);
        return (
          texts !== undefined && (texts.length !== 4 || texts.some((text) => text.trim() === ''))
        );
      });

      expect(missing).toEqual([]);
      expect(incomplete).toEqual([]);
    },
  );
});

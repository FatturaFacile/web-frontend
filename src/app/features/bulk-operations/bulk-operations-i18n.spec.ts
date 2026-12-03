import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join(
  'database',
  'seeders',
  'Translations',
  'BulkOperationsUiFrontendTranslations.php',
);

/** The sources of the feature, in every sub folder (the specs carry no dictionary keys of their own). */
function sources(directory = __dirname): { file: string; text: string }[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      return sources(path);
    }
    return name.endsWith('.ts') && !name.endsWith('.spec.ts')
      ? [{ file: path, text: readFileSync(path, 'utf8') }]
      : [];
  });
}

/** Keys that only start a family: the code completes them with a value of the API at runtime. */
const FAMILY_PREFIXES = [
  'BULKUI.changeMode',
  'BULKUI.format',
  'BULKUI.reviewAction',
  'BULKUI.reviewStatus',
  'BULKUI.rowStatus',
  'BULKUI.ruleType',
  'BULKUI.severity',
  'BULKUI.summary',
];

/** Keys the code builds from a value returned by the API. */
function derivedKeys(): string[] {
  const family = (prefix: string, values: string[]): string[] =>
    values.map((value) => `${prefix}.${value}`);
  return [
    ...family('BULKUI.changeMode', [
      'set',
      'clear',
      'increase_percent',
      'decrease_percent',
      'increase_amount',
      'decrease_amount',
    ]),
    ...family('BULKUI.format', ['csv', 'xlsx']),
    ...family('BULKUI.reviewAction', ['merge', 'keep_both', 'dismiss']),
    ...family('BULKUI.reviewStatus', ['pending', 'merged', 'kept', 'dismissed']),
    ...family('BULKUI.rowStatus', ['valid', 'warning', 'error', 'duplicate']),
    ...family('BULKUI.ruleType', ['normalization', 'integrity', 'deduplication']),
    ...family('BULKUI.severity', ['error', 'warning', 'info']),
    ...family('BULKUI.summary', ['created', 'updated', 'skipped', 'flagged']),
    ...family('BULKUI.delimiter', ['comma', 'semicolon', 'tab', 'pipe', 'other']),
  ];
}

/** Keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/BULKUI\.[A-Za-z0-9_.]*[A-Za-z0-9]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.BULK_[A-Z_]*[A-Z]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !FAMILY_PREFIXES.includes(key));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('bulk operations translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(150);
    expect(requiredKeys()).toContain('NAV.BULK_IMPORT');
    expect(requiredKeys()).toContain('PAGE_TITLE.BULK_QUALITY');
    expect(requiredKeys()).toContain('BULKUI.wizard.step4');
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
    'has all four locales for every key in the bulk operations seeder file',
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

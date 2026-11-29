import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CUT_EXECUTION_STATUSES,
  CUT_EXPORT_FORMATS,
  CUT_GRAIN_DIRECTIONS,
  CUT_JOB_STATUSES,
  CUT_OPTIMIZATION_TYPES,
  CUT_REMNANT_STATUSES,
  CUT_SOURCE_TYPES,
  CUT_STOCK_KINDS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { DEFECT_TYPES } from './cutting-defect-editor.component';

const SEEDER = join('database', 'seeders', 'Translations', 'CuttingOptimizerTranslations.php');

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/CUTTING\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.CUTTING[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (enumeration labels, export formats, defect types). */
function derivedKeys(): string[] {
  const values = (prefix: string, list: readonly string[]) =>
    list.map((value) => `${prefix}${value}`);

  // A value shared by two enumerations (e.g. `Executed`) is one dictionary key.
  return [
    ...new Set([
      ...values('CUTTING.V.', [
        ...CUT_OPTIMIZATION_TYPES,
        ...CUT_JOB_STATUSES,
        ...CUT_SOURCE_TYPES,
        ...CUT_GRAIN_DIRECTIONS,
        ...CUT_REMNANT_STATUSES,
        ...CUT_EXECUTION_STATUSES,
        ...CUT_STOCK_KINDS,
        'PROFILE',
        'REMNANT',
      ]),
      ...values('CUTTING.UI.export.', CUT_EXPORT_FORMATS),
      ...values('CUTTING.UI.defect.type_', DEFECT_TYPES),
    ]),
  ];
}

/** Keys that only start a family: they are completed by a value at runtime and are not entries of the dictionary. */
const FAMILY_PREFIXES = ['CUTTING.UI.export', 'CUTTING.UI.defect.type_'];

function requiredKeys(): string[] {
  return [
    ...new Set([
      ...literalKeys().filter((key) => !FAMILY_PREFIXES.includes(key)),
      ...derivedKeys(),
    ]),
  ];
}

describe('cutting translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(150);
    expect(requiredKeys()).toContain('NAV.CUTTING');
    expect(requiredKeys()).toContain('PAGE_TITLE.CUTTING_REMNANTS');
    expect(requiredKeys()).toContain('CUTTING.V.2D_TrueShapeDxf');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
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
    'has all four locales for every key in the cutting seeder file',
    () => {
      const entries = new Map<string, string[]>();
      for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
        const match = /^\s*'([A-Za-z0-9_.]+)' => \$v\((.*)\),\s*$/.exec(line);
        if (match) {
          entries.set(
            match[1],
            match[2].split(/',\s*'/).map((entry) => entry.replace(/^'|'$/g, '')),
          );
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((entry) => entry.trim() === ''))
        .map(([key]) => key);
      // CUTTING.MSG / CUTTING.ERR come from the lang files; every other required key is an entry of this seeder.
      const missing = requiredKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});

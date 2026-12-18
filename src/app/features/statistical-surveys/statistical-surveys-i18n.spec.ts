import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SVY_LINEAGE_KINDS } from '@core';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
  seededEntries,
  seededTuple,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys of the other namespaces the sources must not seed: they belong to the statistical surveys API module. */
const API_NAMESPACES = /STATSURVEY\.(V|MSG|ERR|PLAUS|FIELD|SECTION)\./;

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/STATSURVEY\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.STATSURVEYS[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (the other namespaces are seeded by the API module). */
function derivedKeys(): string[] {
  return SVY_LINEAGE_KINDS.map((kind) => `STATSURVEY.UI.lineage.${kind}`);
}

/** Keys that only start a family: they are completed by a value at runtime and are not entries of the dictionary. */
const FAMILY_PREFIXES = ['STATSURVEY.UI.lineage'];

function requiredKeys(): string[] {
  return [
    ...new Set([
      ...literalKeys().filter((key) => !FAMILY_PREFIXES.includes(key)),
      ...derivedKeys(),
    ]),
  ];
}

describe('statistical surveys translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.STATSURVEYS');
    expect(requiredKeys()).toContain('PAGE_TITLE.STATSURVEYS_MAPPINGS');
    expect(requiredKeys()).toContain('STATSURVEY.UI.lineage.GL_LINES');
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
    it(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  it('has all four locales for every key of the statistical surveys UI', () => {
    const entries = seededEntries('STATSURVEY.UI.');
    const incomplete = [...entries]
      .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
      .map(([key]) => key);
    const missing = requiredKeys().filter((key) =>
      seededTuple(key).some((text) => text.trim() === ''),
    );

    expect(entries.size).toBeGreaterThan(100);
    expect(incomplete).toEqual([]);
    expect(missing).toEqual([]);
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SUP_IMPORT_FORMATS,
  SUP_IMPORT_STATUSES,
  SUP_ORIGIN_DOCUMENT_TYPES,
  SUP_ORIGIN_VALIDITIES,
  SUP_PREFERENTIAL_STATUSES,
  SUP_RULE_TYPES,
  SUP_STRATEGIES,
} from '@core';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
  seededEntries,
  type SeededTuple,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/**
 * Keys written in full in the sources. A literal that ends with a dot or an underscore before its closing quote starts a family
 * (`'SUPCAT.V.' + type`): it is completed by a value at runtime and is not an entry of the dictionary.
 */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
    readFileSync(
      resolve(__dirname, '../sales/cycle/shared/document-lines-editor.component.ts'),
      'utf8',
    ),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(
      /'((?:SUPCAT\.[A-Za-z0-9_.]*[A-Za-z0-9_])|(?:(?:NAV|PAGE_TITLE)\.SUPCAT[A-Z_]*))'/g,
    )) {
      keys.add(match[1]);
    }
    for (const match of text.matchAll(
      /"((?:SUPCAT\.[A-Za-z0-9_.]*[A-Za-z0-9_])|(?:(?:NAV|PAGE_TITLE)\.SUPCAT[A-Z_]*))"/g,
    )) {
      keys.add(match[1]);
    }
  }

  return [...keys].filter((key) => !/[._]$/.test(key));
}

/** Keys the code builds from a value of the feature (format, status, rule type and strategy labels). */
function derivedKeys(): string[] {
  return [
    ...new Set(
      [
        ...SUP_IMPORT_FORMATS,
        ...SUP_IMPORT_STATUSES,
        ...SUP_RULE_TYPES,
        ...SUP_STRATEGIES,
        ...SUP_PREFERENTIAL_STATUSES,
        ...SUP_ORIGIN_DOCUMENT_TYPES,
      ].map((value) => `SUPCAT.V.${value}`),
    ),
    ...SUP_ORIGIN_VALIDITIES.map((value) => `SUPCAT.V.validity_${value}`),
  ];
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('supplier catalog translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.SUPCAT');
    expect(requiredKeys()).toContain('PAGE_TITLE.SUPCAT_COMPARISON');
    expect(requiredKeys()).toContain('SUPCAT.V.single_supplier');
    expect(requiredKeys()).toContain('SUPCAT.UI.picker.open');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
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

  it('has all four locales for every key of the supplier catalog dictionary', () => {
    const entries = new Map<string, SeededTuple>([
      ...seededEntries('SUPCAT.'),
      ...seededEntries('NAV.SUPCAT'),
      ...seededEntries('PAGE_TITLE.SUPCAT'),
    ]);

    const incomplete = [...entries]
      .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
      .map(([key]) => key);
    const missing = requiredKeys().filter((key) => !entries.has(key));

    expect(incomplete).toEqual([]);
    expect(missing).toEqual([]);
  });
});

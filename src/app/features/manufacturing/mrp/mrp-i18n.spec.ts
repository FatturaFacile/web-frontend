import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
  seededEntries,
} from '../../../../testing/seeded-dictionaries';

const DIR = __dirname;
const MENU = join(DIR, '..', '..', '..', 'layout', 'sidebar', 'menu-sections.ts');

/** Keys written in full in the sources (templates and code, not the specs) and the menu entry. */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(DIR)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    for (const match of readFileSync(join(DIR, file), 'utf8').matchAll(/MRP\.[A-Z0-9_]+/g)) {
      keys.add(match[0]);
    }
  }
  for (const match of readFileSync(MENU, 'utf8').matchAll(/MRP\.[A-Z0-9_]+/g)) {
    keys.add(match[0]);
  }

  return [...keys];
}

const placeholders = (text: string): string =>
  [...text.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');

describe('MRP planning translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('MRP.NAV');
    expect(literalKeys()).toContain('MRP.MASS_FIRM_RELEASE');
    expect(literalKeys().length).toBeGreaterThan(100);
  });

  it('keeps no UI text in the sources: every key has the MRP prefix and upper snake case', () => {
    for (const key of literalKeys()) {
      expect(key).toMatch(/^MRP\.[A-Z0-9]+(_[A-Z0-9]+)*$/);
    }
  });

  it('has every key in the exported dictionaries in it, en, de and fr with a non-empty text', () => {
    const entries = seededEntries('MRP.');

    for (const key of literalKeys()) {
      const texts = entries.get(key);

      expect(texts, `${key} is missing in the MRP dictionaries`).toBeDefined();
      expect(texts).toHaveLength(4);
      expect(
        (texts ?? []).every((text) => text.trim() !== ''),
        `${key} has an empty language`,
      ).toBe(true);
    }
  });

  it('uses the same placeholders in every language', () => {
    for (const [key, texts] of seededEntries('MRP.')) {
      expect(
        new Set(texts.map(placeholders)).size,
        `${key} has different placeholders per language`,
      ).toBe(1);
    }
  });

  it('defines no key the feature does not use', () => {
    const used = new Set(literalKeys());
    const unused = [...seededEntries('MRP.').keys()].filter((key) => !used.has(key));

    expect(unused, `unused keys: ${unused.join(', ')}`).toEqual([]);
  });

  it('has every key in the seeded dictionaries of it, en, de and fr', () => {
    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = literalKeys().filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });
});

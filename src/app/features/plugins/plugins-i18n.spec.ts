import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLG_CATEGORIES } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime (permission, hook, category, error code, ...). */
const FAMILY_PREFIXES =
  /^PLUGINS\.(PERM|PERM_DESC|CATEGORY|HOOK|SLOT_NAME|EXT|ERR)$|^PLUGINS\.(CONFIG\.err_|HEALTH\.state_|HEALTH\.state_help_)$/;

function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
    ...sources().map((source) => source.text),
  ];

  for (const text of outside) {
    for (const match of text.matchAll(/PLUGINS(?:\.[A-Za-z0-9_]+){2,}/g)) {
      if (!FAMILY_PREFIXES.test(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.PLUGINS_[A-Z]+/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

describe('plugins feature dictionaries', () => {
  it('keeps the dictionaries in the API: no inline text dictionaries in the sources', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/TRANSLATIONS\s*[:=]/);
      expect(text, file).not.toMatch(/\b(it|de|fr)\s*:\s*\{\s*'PLUGINS\./);
    }
  });

  it('finds the keys the screens use', () => {
    const keys = literalKeys();

    expect(keys.length).toBeGreaterThan(40);
    expect(keys).toContain('PLUGINS.REVIEW.confirm_upgrade');
    expect(keys).toContain('NAV.PLUGINS_CATALOG');
  });

  it.skipIf(!hasSeededDictionaries)('seeds every key the screens use in the four languages', () => {
    const wanted = [
      ...literalKeys(),
      ...PLG_CATEGORIES.map((category) => `PLUGINS.CATEGORY.${category}`),
      ...['CLOSED', 'HALF_OPEN', 'OPEN'].flatMap((state) => [
        `PLUGINS.HEALTH.state_${state}`,
        `PLUGINS.HEALTH.state_help_${state}`,
      ]),
      ...[
        'required',
        'type',
        'enum',
        'min_length',
        'max_length',
        'pattern',
        'email',
        'uri',
        'minimum',
        'maximum',
      ].map((rule) => `PLUGINS.CONFIG.err_${rule}`),
    ];

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = wanted.filter((key) => !(key in dictionary));

      expect(missing, language).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries)(
    'translates the plugin dictionaries, not just the keys, in every language',
    () => {
      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};

        for (const key of [
          'PLUGINS.REVIEW.confirm_install',
          'PLUGINS.HEALTH.state_OPEN',
          'PLUGINS.PERM.WriteGlEntries',
        ]) {
          expect(dictionary[key], `${language} ${key}`).toBeTruthy();
          expect(dictionary[key], `${language} ${key}`).not.toBe(key);
        }
      }
    },
  );
});

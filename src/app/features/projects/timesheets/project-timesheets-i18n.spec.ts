import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../../testing/seeded-dictionaries';

const FEATURE_DIR = __dirname;
const STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'LOCKED'];
const EXPENSE_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'PAID'];
const RECONCILIATION = ['MATCHED', 'UNDERLOGGED', 'OVERLOGGED', 'MISSINGATTENDANCE'];

/** Keys written in full in the sources of the feature, the menu and the routes (not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const files = [
    ...readdirSync(FEATURE_DIR)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .map((file) => join(FEATURE_DIR, file)),
    join(FEATURE_DIR, '..', 'projects.routes.ts'),
    join(FEATURE_DIR, '..', '..', '..', 'layout', 'sidebar', 'menu-sections.ts'),
    join(FEATURE_DIR, '..', '..', '..', 'layout', 'header', 'header.component.html'),
  ];

  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(/PROJECT_TIMESHEETS\.[A-Z0-9_]+/g)) {
      keys.add(match[0]);
    }
  }

  // Prefixes the code completes with a value; derivedKeys() lists the full keys.
  return [...keys].filter((key) => !key.endsWith('_'));
}

function derivedKeys(): string[] {
  return [
    ...STATUSES.map((status) => `PROJECT_TIMESHEETS.STATUS_${status}`),
    ...EXPENSE_STATUSES.map((status) => `PROJECT_TIMESHEETS.EXP_STATUS_${status}`),
    ...RECONCILIATION.map((status) => `PROJECT_TIMESHEETS.RECON_${status}`),
  ];
}

describe('project timesheets translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('PROJECT_TIMESHEETS.TITLE');
    expect(literalKeys().length).toBeGreaterThan(80);
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key in it, en, de and fr with a non-empty text',
    () => {
      const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const key of [...new Set([...literalKeys(), ...derivedKeys()])]) {
      const variants = new Set(
        SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')),
      );

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BSI_BALANCE_STATUSES } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../../testing/seeded-dictionaries';
import { PREVIEW_TABS } from './bank-import.util';
import { WIZARD_STEPS } from './bank-import.stores';

/** Families the backend catalog defines (`BANK_IMPORT.V|ERR|WARN|MSG|PRESET|RULE`): the screens use them, the UI seeder must not. */
const CATALOG_FAMILIES = /^BANK_IMPORT\.(V|ERR|WARN|MSG|PRESET|RULE)\./;

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): string[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(__dirname, file), 'utf8'));
}

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../treasury.routes.ts'), 'utf8'),
    readFileSync(resolve(__dirname, './bank-import.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources(), ...outside]) {
    for (const match of text.matchAll(/BANK_IMPORT(?:\.[A-Za-z0-9_]+){2,}/g)) {
      if (!CATALOG_FAMILIES.test(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.BANK_IMPORT[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  // Keys the code completes at run time (`'BANK_IMPORT.HINT.BALANCE_' + kind`) are listed by `derivedKeys`.
  keys.delete('BANK_IMPORT.HINT.BALANCE_');
  return [...keys];
}

/** Keys the code builds from a value of the feature (steps, filter tabs, balance verdicts). */
function derivedKeys(): string[] {
  return [
    ...WIZARD_STEPS.map((step) => `BANK_IMPORT.STEP.${step.toUpperCase()}`),
    ...PREVIEW_TABS.map((tab) => `BANK_IMPORT.TAB.${tab.toUpperCase()}`),
    ...BSI_BALANCE_STATUSES.map((status) => `BANK_IMPORT.HINT.BALANCE_${status.toUpperCase()}`),
  ];
}

const interfaceKeys = (): string[] => [...new Set([...literalKeys(), ...derivedKeys()])];

const placeholdersOf = (text: string): string[] =>
  [...text.matchAll(/\{([A-Za-z_]+)(?:,|\})/g)].map((match) => match[1]).sort();

describe('bank statement import dictionaries', () => {
  it('uses keys of the BANK_IMPORT, NAV and PAGE_TITLE groups only', () => {
    const keys = interfaceKeys();
    expect(keys.length).toBeGreaterThan(100);
    expect(keys).toContain('NAV.BANK_IMPORT');
    expect(keys).toContain('PAGE_TITLE.BANK_IMPORT_PROFILES');
    expect(keys.filter((key) => !/^(BANK_IMPORT|NAV|PAGE_TITLE)\./.test(key))).toEqual([]);
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(
      `has a text for every key of the screens in ${language}`,
      () => {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = interfaceKeys().filter((key) => !dictionary[key]?.trim());
        expect(missing).toEqual([]);
      },
    );
  }

  it.skipIf(!hasSeededDictionaries)('keeps the same placeholders in the four languages', () => {
    const [first, ...others] = SEEDED_LANGUAGES;
    const reference = seededDictionaries[first] ?? {};
    const different: string[] = [];

    for (const key of interfaceKeys()) {
      for (const language of others) {
        const text = seededDictionaries[language]?.[key] ?? '';
        if (placeholdersOf(text).join() !== placeholdersOf(reference[key] ?? '').join()) {
          different.push(`${language}:${key}`);
        }
      }
    }

    expect(different).toEqual([]);
  });
});

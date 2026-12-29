import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const FILES = [
  ...readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => join(__dirname, file)),
  resolve(__dirname, '../sales/components/invoices/invoices.component.ts'),
  resolve(__dirname, '../../layout/sidebar/menu-sections.ts'),
];

/** Keys written in full in the sources; keys built at runtime (`ARUBA.NOTIFY.${type}`) are covered by their families below. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const file of FILES) {
    for (const match of readFileSync(file, 'utf8').matchAll(
      /'((?:ARUBA|NAV\.ARUBA|PAGE_TITLE\.ARUBA)[A-Za-z0-9_.]*)'/g,
    )) {
      // A literal ending with a dot or an underscore is the start of a family completed at run time
      if (!/[._]$/.test(match[1])) {
        keys.add(match[1]);
      }
    }
  }

  return [...keys].sort();
}

describe('aruba translations', () => {
  it('finds the keys the screens use', () => {
    expect(literalKeys().length).toBeGreaterThan(50);
  });

  for (const language of SEEDED_LANGUAGES) {
    it(`seeds every literal key in ${language}`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = literalKeys().filter((key) => !(key in dictionary));
      expect(missing).toEqual([]);
    });

    it(`seeds the runtime families in ${language}`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const families = [
        'ARUBA.NOTIFY.RC',
        'ARUBA.NOTIFY.NE_EC01',
        'ARUBA.NOTIFY.NE_EC02',
        'ARUBA.PREFLIGHT.invalid_file_name',
        'ARUBA.ERR.SYNC',
        'ARUBA.ERR.SDI',
        'ARUBA.ERR.ASYNC',
      ];
      expect(families.filter((key) => !(key in dictionary))).toEqual([]);
    });
  }
});

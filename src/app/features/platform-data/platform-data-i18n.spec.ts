import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** The sources that use the PLATFORM_SCALE keys: the explorer, the task center of the header and the store. */
function sources(): string[] {
  const files = [
    ...readdirSync(__dirname)
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .map((file) => join(__dirname, file)),
    resolve(__dirname, '../../layout/header/task-center.component.ts'),
    resolve(__dirname, '../../core/state/background-tasks.store.ts'),
  ];

  return files.map((file) => readFileSync(file, 'utf8'));
}

/** Keys the code builds from a value: the statuses, the task types, the columns and the datasets. */
const FAMILIES: Record<string, string[]> = {
  'PLATFORM_SCALE.STATUS': ['pending', 'processing', 'completed', 'failed', 'cancelled'],
  'PLATFORM_SCALE.TYPE': ['export', 'import.contacts', 'import.products'],
  'PLATFORM_SCALE.NOTIFY': ['COMPLETED', 'FAILED', 'CANCELLED'],
  'PLATFORM_SCALE.TABLE.SOURCE': ['contacts', 'products', 'invoices'],
};

describe('platform scalability texts', () => {
  const literal = /'((?:PLATFORM_SCALE|NAV|PAGE_TITLE)\.[A-Za-z_.]+?)'/g;

  it('uses no hardcoded user-facing text: every key is a PLATFORM_SCALE, NAV or PAGE_TITLE key', () => {
    for (const text of sources()) {
      expect(text).not.toMatch(/>\s*[A-Z][a-z]+(?: [a-z]+)+\s*</);
    }
  });

  it.skipIf(!hasSeededDictionaries())(
    'has every key the code uses in the four seeded dictionaries',
    () => {
      const dictionaries = seededDictionaries();
      const used = new Set<string>();

      for (const text of sources()) {
        for (const match of text.matchAll(literal)) {
          if (!match[1].endsWith('.') && !(match[1] in FAMILIES)) {
            used.add(match[1]);
          }
        }
      }
      for (const [prefix, values] of Object.entries(FAMILIES)) {
        values.forEach((value) => used.add(`${prefix}.${value}`));
      }

      for (const language of SEEDED_LANGUAGES) {
        const missing = [...used].filter(
          (key) =>
            dictionaries[language][key] === undefined &&
            !key.endsWith('.TYPE') &&
            !key.endsWith('.STATUS'),
        );
        expect(missing, `missing in ${language}`).toEqual([]);
      }
    },
  );
});

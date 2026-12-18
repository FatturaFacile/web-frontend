import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IO_QUADRANTS } from '@core';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
  seededEntries,
  seededTuple,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys the code builds from a value (the labels of the enumerations are `MEIO.V.*`). */
function derivedKeys(): string[] {
  return [
    ...IO_QUADRANTS.flatMap((quadrant) => [`MEIO.V.${quadrant}`, `MEIO.V.${quadrant}_desc`]),
    ...['A', 'B', 'C'].map((value) => `MEIO.V.abc_${value}`),
    ...['X', 'Y', 'Z'].map((value) => `MEIO.V.xyz_${value}`),
    ...['OK', 'INTERNAL_TRANSFER', 'EXTERNAL_PO'].map((value) => `MEIO.V.action_${value}`),
    ...['below_rop', 'ok'].map((value) => `MEIO.V.reorder_${value}`),
    ...['PENDING', 'APPROVED', 'REJECTED', 'EXECUTED'].map((value) => `MEIO.V.status_${value}`),
    ...['revenue', 'contribution_margin', 'pick_frequency'].map(
      (value) => `MEIO.V.criterion_${value}`,
    ),
    ...['history', 'catalog', 'policy'].map((value) => `MEIO.V.lt_${value}`),
    ...['90', '180', '365'].map((value) => `MEIO.V.slob_${value}`),
    ...Array.from({ length: 12 }, (_, index) => `MEIO.V.month_${index + 1}`),
  ];
}

/** Keys written in full in the sources and in the menu; a key followed by `_`, `.` or `' +` starts a family and is skipped. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const menu = readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8');
  for (const text of [...sources().map((source) => source.text), menu]) {
    for (const match of text.matchAll(/MEIO\.[A-Za-z0-9_.]*[A-Za-z0-9](?![A-Za-z0-9_.]|'\s*\+)/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.WMS_INVENTORY_OPTIMIZATION/g)) {
      keys.add(match[0]);
    }
  }
  return [...keys];
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('inventory optimization translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.WMS_INVENTORY_OPTIMIZATION');
    expect(requiredKeys()).toContain('PAGE_TITLE.WMS_INVENTORY_OPTIMIZATION');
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

  it('has all four locales for every key of the feature', () => {
    const incomplete = [...seededEntries('MEIO.')]
      .filter(([, texts]) => texts.some((text) => text.trim() === ''))
      .map(([key]) => key);
    const missing = requiredKeys().filter((key) =>
      seededTuple(key).some((text) => text.trim() === ''),
    );

    expect(incomplete).toEqual([]);
    expect(missing).toEqual([]);
  });
});

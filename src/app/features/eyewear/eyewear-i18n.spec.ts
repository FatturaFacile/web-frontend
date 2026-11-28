import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EW_AVAILABILITIES,
  EW_BAG_STATUSES,
  EW_BOM_TYPES,
  EW_CAMPAIGNS,
  EW_ERROR_CODES,
  EW_FINISHES,
  EW_FRAMEWORKS,
  EW_ITEM_STATUSES,
  EW_LASER_FORMATS,
  EW_LENS_TYPES,
  EW_LOCALES,
  EW_LOT_STATUSES,
  EW_MATERIALS,
  EW_MISSING_RESOLUTIONS,
  EW_ORIGINS,
  EW_POP_TYPES,
  EW_REGULATORY_CLASSES,
  EW_STAGE_STATUSES,
  EW_STAGES,
  EW_TRANSFER_TYPES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** File names of the feature that look like keys (`eyewear.scss`, `eyewear.util`). */
const FILE_NAMES = /^eyewear\.(scss|stores|util|routes|testing)$/;

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/eyewear\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      if (!FILE_NAMES.test(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.EYEWEAR[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `eyewear.${group}.${value}`);

  return [
    ...values('regulatoryClass', EW_REGULATORY_CLASSES),
    ...values('material', EW_MATERIALS),
    ...values('lens', EW_LENS_TYPES),
    ...values('bomType', EW_BOM_TYPES),
    ...values('finish', EW_FINISHES),
    ...values('stage', EW_STAGES),
    ...values('stageStatus', EW_STAGE_STATUSES),
    ...values('lotStatus', EW_LOT_STATUSES),
    ...values('ddtType', EW_TRANSFER_TYPES),
    ...values('laserFormat', EW_LASER_FORMATS),
    ...values('bagStatus', EW_BAG_STATUSES),
    ...values('itemStatus', EW_ITEM_STATUSES),
    ...values('missingResolution', EW_MISSING_RESOLUTIONS),
    ...values('popType', EW_POP_TYPES),
    ...values('framework', EW_FRAMEWORKS),
    ...values('origin', EW_ORIGINS),
    ...values('campaign', EW_CAMPAIGNS),
    ...values('availability', EW_AVAILABILITIES),
    ...values('locale', EW_LOCALES),
    ...values('error', EW_ERROR_CODES),
    'NAV.EYEWEAR',
    'NAV.EYEWEAR_DASHBOARD',
    'NAV.EYEWEAR_COLLECTION',
    'NAV.EYEWEAR_BOM',
    'NAV.EYEWEAR_LOTS',
    'NAV.EYEWEAR_BAGS',
    'NAV.EYEWEAR_TRADE_FAIR',
    'NAV.EYEWEAR_COMPLIANCE',
    'PAGE_TITLE.EYEWEAR_DASHBOARD',
    'PAGE_TITLE.EYEWEAR_COLLECTION',
    'PAGE_TITLE.EYEWEAR_BOM',
    'PAGE_TITLE.EYEWEAR_LOTS',
    'PAGE_TITLE.EYEWEAR_BAGS',
    'PAGE_TITLE.EYEWEAR_TRADE_FAIR',
    'PAGE_TITLE.EYEWEAR_COMPLIANCE',
  ];
}

describe('eyewear translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(100);
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
        continue;
      }
      const source = readFileSync(join(__dirname, file), 'utf8');

      expect(source, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const families = Object.keys(dictionary);
      // A literal that only starts a family (`eyewear.error` + code) is completed at runtime.
      const complete = literalKeys().filter(
        (key) => !families.some((candidate) => candidate.startsWith(`${key}.`)),
      );
      const missing = [...complete, ...derivedKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

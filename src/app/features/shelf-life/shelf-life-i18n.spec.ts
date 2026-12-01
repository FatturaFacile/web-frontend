import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SHELF_LIFE_ENFORCEMENT_MODES,
  SHELF_LIFE_LOT_STATUSES,
  SHELF_LIFE_OVERRIDE_REASONS,
  SHELF_LIFE_REFERENCE_DATE_TYPES,
  SHELF_LIFE_SALES_CHANNELS,
  SHELF_LIFE_EXCLUDED_REASONS,
  SHELF_LIFE_TRAFFIC_LIGHTS,
  SHELF_LIFE_VIOLATION_TYPES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Keys written in full in the sources (a key that only starts a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/shelfLife\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.SHELF_LIFE[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `shelfLife.${group}.${value}`);

  return [
    ...values('trafficLight', SHELF_LIFE_TRAFFIC_LIGHTS),
    ...values('trafficLightRange', SHELF_LIFE_TRAFFIC_LIGHTS),
    ...values('trafficLightHint', SHELF_LIFE_TRAFFIC_LIGHTS),
    ...values('status', SHELF_LIFE_LOT_STATUSES),
    ...values('channel', SHELF_LIFE_SALES_CHANNELS),
    ...values('enforcement', SHELF_LIFE_ENFORCEMENT_MODES),
    ...values('referenceDate', SHELF_LIFE_REFERENCE_DATE_TYPES),
    ...values('reason', SHELF_LIFE_OVERRIDE_REASONS),
    ...values('violation', SHELF_LIFE_VIOLATION_TYPES),
    ...values('shortfall.excluded', SHELF_LIFE_EXCLUDED_REASONS),
    ...values('allocation.requirementSource', ['rule', 'item_default', 'none']),
    ...values('zone', ['quarantine', 'scrap_expired']),
    'NAV.SHELF_LIFE',
    'NAV.SHELF_LIFE_DASHBOARD',
    'NAV.SHELF_LIFE_RULES',
    'NAV.SHELF_LIFE_ALLOCATION',
    'NAV.SHELF_LIFE_OVERRIDE_LOGS',
    'PAGE_TITLE.SHELF_LIFE_DASHBOARD',
    'PAGE_TITLE.SHELF_LIFE_RULES',
    'PAGE_TITLE.SHELF_LIFE_ALLOCATION',
    'PAGE_TITLE.SHELF_LIFE_OVERRIDE_LOGS',
    // Field labels and enum labels of the item and lot forms (resource pages).
    'shelfLife.item.trackingMode',
    'shelfLife.item.totalShelfLife',
    'shelfLife.item.minResidualDays',
    'shelfLife.item.minResidualPercent',
    'shelfLife.item.alertLeadDays',
    'shelfLife.item.expiryBasis',
    'shelfLife.lot.bestBeforeDate',
    'shelfLife.lot.removalAlertDate',
    'shelfLife.lot.serialOrSscc',
    'RES.V.fefo_strict',
    'RES.V.expiry_date',
    'RES.V.best_before_date',
  ];
}

describe('shelf-life translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(80);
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
      // A literal that only starts a family (`shelfLife.violation` + type) is completed at runtime.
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

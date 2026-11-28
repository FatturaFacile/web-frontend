import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OM_BYPRODUCT_DESTINATIONS,
  OM_BYPRODUCT_TYPES,
  OM_CERTIFICATIONS,
  OM_COMMODITIES,
  OM_CYCLE_STATUSES,
  OM_DELIVERY_STATUSES,
  OM_ERROR_CODES,
  OM_OIL_CATEGORIES,
  OM_ORIGIN_DESIGNATIONS,
  OM_PROCESSING_MODES,
  OM_SETTLEMENT_MODES,
  OM_SIAN_CAUSALS,
  OM_SIAN_STATUSES,
  OM_TANK_MATERIALS,
  OM_TARIFF_MODES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/oliveMill\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.OLIVE_MILL[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `oliveMill.${group}.${value}`);

  return [
    ...values('processingMode', OM_PROCESSING_MODES),
    ...values('commodity', OM_COMMODITIES),
    ...values('certification', OM_CERTIFICATIONS),
    ...values('category', OM_OIL_CATEGORIES),
    ...values('origin', OM_ORIGIN_DESIGNATIONS),
    ...values('deliveryStatus', OM_DELIVERY_STATUSES),
    ...values('cycleStatus', OM_CYCLE_STATUSES),
    ...values('causal', OM_SIAN_CAUSALS),
    ...values('sianStatus', OM_SIAN_STATUSES),
    ...values('tariffMode', OM_TARIFF_MODES),
    ...values('field.tariffValue', OM_TARIFF_MODES),
    ...values('settlementMode', OM_SETTLEMENT_MODES),
    ...values('cashDirection', ['farmer_pays', 'mill_pays', 'none']),
    ...values('byproduct', OM_BYPRODUCT_TYPES),
    ...values('destination', OM_BYPRODUCT_DESTINATIONS),
    ...values('material', OM_TANK_MATERIALS),
    ...values('smsStatus', ['SENT', 'FAILED']),
    ...values('warning', ['quality_below_declared', 'evo_acidity_exceeded']),
    ...values('section.tank', ['transfer', 'package', 'adjust', 'tank']),
    ...values('error', OM_ERROR_CODES),
    'NAV.OLIVE_MILL',
    'NAV.OLIVE_MILL_DASHBOARD',
    'NAV.OLIVE_MILL_DELIVERIES',
    'NAV.OLIVE_MILL_SCHEDULE',
    'NAV.OLIVE_MILL_SETTLEMENTS',
    'NAV.OLIVE_MILL_TANKS',
    'NAV.OLIVE_MILL_SIAN',
    'PAGE_TITLE.OLIVE_MILL_DASHBOARD',
    'PAGE_TITLE.OLIVE_MILL_DELIVERIES',
    'PAGE_TITLE.OLIVE_MILL_SCHEDULE',
    'PAGE_TITLE.OLIVE_MILL_SETTLEMENTS',
    'PAGE_TITLE.OLIVE_MILL_TANKS',
    'PAGE_TITLE.OLIVE_MILL_SIAN',
  ];
}

describe('olive mill translations', () => {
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
      // A literal that only starts a family (`oliveMill.error` + code) is completed at runtime.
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

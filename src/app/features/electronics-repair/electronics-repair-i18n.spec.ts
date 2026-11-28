import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ER_CHANNELS,
  ER_CHECK_POINTS,
  ER_CHECK_RESULTS,
  ER_CONDITIONS,
  ER_DAMAGE_TYPES,
  ER_DEALER_SERVICES,
  ER_DEALER_STATUSES,
  ER_DEVICE_TYPES,
  ER_ERROR_CODES,
  ER_FMI_STATUSES,
  ER_PRICE_TIERS,
  ER_PURPOSES,
  ER_QUALITY_TIERS,
  ER_QUOTE_STATUSES,
  ER_RMA_STATUSES,
  ER_TICKET_STATUSES,
  ER_WIPE_EVENTS,
  ER_WIPE_TRIGGERS,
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
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/erepair\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.EREPAIR[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `erepair.${group}.${value}`);

  return [
    ...values('status', ER_TICKET_STATUSES),
    ...values('tier', ER_QUALITY_TIERS),
    ...values('fmi', ER_FMI_STATUSES),
    ...values('damage', ER_DAMAGE_TYPES),
    ...values('deviceType', ER_DEVICE_TYPES),
    ...values('condition', ER_CONDITIONS),
    ...values('channel', ER_CHANNELS),
    ...values('rma', ER_RMA_STATUSES),
    ...values('dealerService', ER_DEALER_SERVICES),
    ...values('dealerStatus', ER_DEALER_STATUSES),
    ...values('priceTier', ER_PRICE_TIERS),
    ...values('purpose', ER_PURPOSES),
    ...values('quoteStatus', ER_QUOTE_STATUSES),
    ...values('result', ER_CHECK_RESULTS),
    ...values('check', ER_CHECK_POINTS),
    ...values('wipeEvent', ER_WIPE_EVENTS),
    ...values('wipeTrigger', ER_WIPE_TRIGGERS),
    ...values('flag', ['LIQUID', 'UNTESTED', 'FMI_ON']),
    ...values('error', [...ER_ERROR_CODES, 'unknown']),
    'NAV.EREPAIR',
    'NAV.EREPAIR_INTAKE',
    'NAV.EREPAIR_BOARD',
    'NAV.EREPAIR_PARTS',
    'NAV.EREPAIR_NETWORK',
    'PAGE_TITLE.EREPAIR_INTAKE',
    'PAGE_TITLE.EREPAIR_BOARD',
    'PAGE_TITLE.EREPAIR_PARTS',
    'PAGE_TITLE.EREPAIR_NETWORK',
    'PAGE_TITLE.EREPAIR_TRACKING',
  ];
}

describe('electronics repair translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(100);
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
    expect(ER_CHECK_POINTS).toHaveLength(20);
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
      // A literal that only starts a family (`erepair.error` + code) is completed at runtime.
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

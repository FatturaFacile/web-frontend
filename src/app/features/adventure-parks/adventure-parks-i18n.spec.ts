import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AP_ALERT_TYPES,
  AP_ANNUAL_CHECK_ITEM_KEYS,
  AP_BLOCK_REASONS,
  AP_DAILY_CHECK_ITEM_KEYS,
  AP_ERROR_CODES,
  AP_INSPECTION_OUTCOMES,
  AP_INSPECTION_TYPES,
  AP_PPE_CATEGORIES,
  AP_PPE_SIZES,
  AP_PPE_STATUSES,
  AP_SCHOOL_STATUSES,
  AP_TICKET_STATUSES,
  AP_WORKSHOP_CODES,
  AP_WRISTBAND_COLORS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'adventureParks.alert',
  'adventureParks.blockReason',
  'adventureParks.category',
  'adventureParks.error',
  'adventureParks.inspectionOutcome',
  'adventureParks.inspectionType',
  'adventureParks.ppeStatus',
  'adventureParks.schoolStatus',
  'adventureParks.size',
  'adventureParks.ticketStatus',
  'adventureParks.wristband',
];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/adventureParks\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.ADVENTURE_PARKS[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value, the checklists, the workshops, the menu entries and the page titles of the routes. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `${group}.${value}`);

  return [
    ...values('adventureParks.category', AP_PPE_CATEGORIES),
    ...values('adventureParks.size', AP_PPE_SIZES),
    ...values('adventureParks.ppeStatus', AP_PPE_STATUSES),
    ...values('adventureParks.inspectionType', AP_INSPECTION_TYPES),
    ...values('adventureParks.inspectionOutcome', AP_INSPECTION_OUTCOMES),
    ...values('adventureParks.ticketStatus', AP_TICKET_STATUSES),
    ...values('adventureParks.schoolStatus', AP_SCHOOL_STATUSES),
    ...values('adventureParks.wristband', AP_WRISTBAND_COLORS),
    ...values('adventureParks.alert', AP_ALERT_TYPES),
    ...values('adventureParks.blockReason', AP_BLOCK_REASONS),
    ...values('adventureParks.error', AP_ERROR_CODES),
    ...values('adventure_parks.daily_check', AP_DAILY_CHECK_ITEM_KEYS),
    ...values('adventure_parks.annual_check', AP_ANNUAL_CHECK_ITEM_KEYS),
    ...AP_WORKSHOP_CODES.map((code) => `adventure_parks.workshop.${code}.name`),
    'NAV.ADVENTURE_PARKS',
    'NAV.ADVENTURE_PARKS_DASHBOARD',
    'NAV.ADVENTURE_PARKS_DRESSING_DESK',
    'NAV.ADVENTURE_PARKS_PPE',
    'NAV.ADVENTURE_PARKS_SCHOOL_TRIPS',
    'PAGE_TITLE.ADVENTURE_PARKS_DASHBOARD',
    'PAGE_TITLE.ADVENTURE_PARKS_DRESSING_DESK',
    'PAGE_TITLE.ADVENTURE_PARKS_PPE',
    'PAGE_TITLE.ADVENTURE_PARKS_SCHOOL_TRIPS',
    'PAGE_TITLE.ADVENTURE_PARKS_WAIVER',
  ];
}

describe('adventure parks translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('adventureParks.desk.startCourse');
    expect(literalKeys()).toContain('adventureParks.blocked.title');
    expect(literalKeys()).toContain('PAGE_TITLE.ADVENTURE_PARKS_WAIVER');
    expect(literalKeys().length).toBeGreaterThan(80);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
        continue;
      }
      const source = readFileSync(join(__dirname, file), 'utf8');
      expect(source, file).not.toMatch(/translateOr\(/);
    }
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

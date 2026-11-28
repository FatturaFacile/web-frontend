import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SS_ASSIGNMENT_METHODS,
  SS_AVAILABILITY_KINDS,
  SS_COURSE_STATUSES,
  SS_DISCIPLINES,
  SS_ERROR_CODES,
  SS_ITEM_STATUSES,
  SS_ITEM_TYPES,
  SS_LESSON_STATUSES,
  SS_LICENSE_TYPES,
  SS_PAYOUT_STATUSES,
  SS_REASONS,
  SS_REGIMES,
  SS_RETENTION_MODES,
  SS_VAT_REGIMES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SNOW_LEAGUE_LEVELS = [
  'SNOWLI',
  'BLUE_PRINCE',
  'BLUE_KING',
  'BLUE_STAR',
  'RED_PRINCE',
  'RED_KING',
  'RED_STAR',
  'BLACK_PRINCE',
  'BLACK_KING',
  'BLACK_STAR',
];
const FISI_AMSI_LEVELS = ['BRONZE', 'SILVER', 'GOLD'];

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/skiSchool\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.SKI_SCHOOL[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `skiSchool.${group}.${value}`);

  return [
    ...values('discipline', SS_DISCIPLINES),
    ...values('lang', ['IT', 'DE', 'FR', 'EN']),
    ...values('licenseType', SS_LICENSE_TYPES),
    ...values('retentionMode', SS_RETENTION_MODES),
    ...values('regime', SS_REGIMES),
    ...values('regimeNote', SS_REGIMES),
    ...values('lessonStatus', SS_LESSON_STATUSES),
    ...values('assignmentMethod', SS_ASSIGNMENT_METHODS),
    ...values('courseStatus', SS_COURSE_STATUSES),
    ...values('payoutStatus', SS_PAYOUT_STATUSES),
    ...values('itemType', SS_ITEM_TYPES),
    ...values('itemStatus', SS_ITEM_STATUSES),
    ...values('vatRegime', SS_VAT_REGIMES),
    ...values('availabilityKind', SS_AVAILABILITY_KINDS),
    ...values('reason', SS_REASONS),
    ...values('commissionSource', ['LESSON', 'COURSE']),
    ...values('level.SNOW_LEAGUE', SNOW_LEAGUE_LEVELS),
    ...values('level.FISI_AMSI', FISI_AMSI_LEVELS),
    ...values('error', SS_ERROR_CODES),
    'NAV.SKI_SCHOOL',
    'NAV.SKI_SCHOOL_DASHBOARD',
    'NAV.SKI_SCHOOL_PLANNING',
    'NAV.SKI_SCHOOL_COURSES',
    'NAV.SKI_SCHOOL_INSTRUCTORS',
    'NAV.SKI_SCHOOL_PAYOUTS',
    'PAGE_TITLE.SKI_SCHOOL_DASHBOARD',
    'PAGE_TITLE.SKI_SCHOOL_PLANNING',
    'PAGE_TITLE.SKI_SCHOOL_COURSES',
    'PAGE_TITLE.SKI_SCHOOL_INSTRUCTORS',
    'PAGE_TITLE.SKI_SCHOOL_PAYOUTS',
    'PAGE_TITLE.SKI_SCHOOL_BOOKING',
  ];
}

describe('ski school translations', () => {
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
      // A literal that only starts a family (`skiSchool.error` + code) is completed at runtime.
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

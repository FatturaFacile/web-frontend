import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CMMS_ASSET_LEVELS,
  CMMS_CALENDAR_STATES,
  CMMS_CRITICALITIES,
  CMMS_METER_TYPES,
  CMMS_OPERATIONAL_STATUSES,
  CMMS_PARETO_MODES,
  CMMS_PRIORITIES,
  CMMS_READING_SOURCES,
  CMMS_REORDER_STATUSES,
  CMMS_REORDER_TRIGGERS,
  CMMS_STOCK_HEALTHS,
  CMMS_TASK_TYPES,
  CMMS_TIME_UNITS,
  CMMS_TRIGGER_TYPES,
  CMMS_WO_STATUSES,
  CMMS_WO_TYPES,
} from '@core';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with an enumeration value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'CMMS.V.ASSET_LEVEL',
  'CMMS.V.CAL_STATE',
  'CMMS.V.CRITICALITY',
  'CMMS.V.HEALTH',
  'CMMS.V.METER_TYPE',
  'CMMS.V.OPERATIONAL_STATUS',
  'CMMS.V.PARETO_BY',
  'CMMS.V.PRIORITY',
  'CMMS.V.READING_SOURCE',
  'CMMS.V.REORDER_STATUS',
  'CMMS.V.REORDER_TRIGGER',
  'CMMS.V.TASK_TYPE',
  'CMMS.V.TIME_UNIT',
  'CMMS.V.TRIGGER_TYPE',
  'CMMS.V.WO_STATUS',
  'CMMS.V.WO_TRANSITION',
  'CMMS.V.WO_TYPE',
];

function sources(): string[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(__dirname, file), 'utf8'));
}

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const source of sources()) {
    for (const match of source.matchAll(/CMMS\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.CMMS[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from an enumeration value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `CMMS.V.${group}.${value}`);

  return [
    ...values('ASSET_LEVEL', CMMS_ASSET_LEVELS),
    ...values('CAL_STATE', CMMS_CALENDAR_STATES),
    ...values('CRITICALITY', CMMS_CRITICALITIES),
    ...values('HEALTH', CMMS_STOCK_HEALTHS),
    ...values('METER_TYPE', CMMS_METER_TYPES),
    ...values('OPERATIONAL_STATUS', CMMS_OPERATIONAL_STATUSES),
    ...values('PARETO_BY', CMMS_PARETO_MODES),
    ...values('PRIORITY', CMMS_PRIORITIES),
    ...values('READING_SOURCE', CMMS_READING_SOURCES),
    ...values('REORDER_STATUS', CMMS_REORDER_STATUSES),
    ...values('REORDER_TRIGGER', CMMS_REORDER_TRIGGERS),
    ...values('TASK_TYPE', CMMS_TASK_TYPES),
    ...values('TIME_UNIT', CMMS_TIME_UNITS),
    ...values('TRIGGER_TYPE', CMMS_TRIGGER_TYPES),
    ...values('WO_STATUS', CMMS_WO_STATUSES),
    ...values('WO_TRANSITION', CMMS_WO_STATUSES),
    ...values('WO_TYPE', CMMS_WO_TYPES),
    'NAV.CMMS',
    'NAV.CMMS_DASHBOARD',
    'NAV.CMMS_ASSETS',
    'NAV.CMMS_PLANS',
    'NAV.CMMS_WORK_ORDERS',
    'NAV.CMMS_SPARE_PARTS',
    'PAGE_TITLE.CMMS_DASHBOARD',
    'PAGE_TITLE.CMMS_ASSETS',
    'PAGE_TITLE.CMMS_PLANS',
    'PAGE_TITLE.CMMS_WORK_ORDERS',
    'PAGE_TITLE.CMMS_WORK_ORDER_DETAIL',
    'PAGE_TITLE.CMMS_SPARE_PARTS',
  ];
}

describe('cmms translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('CMMS.UI.report_breakdown');
    expect(literalKeys()).toContain('PAGE_TITLE.CMMS_ASSETS');
    expect(literalKeys().length).toBeGreaterThan(150);
  });

  it('never falls back to a text written in the sources', () => {
    for (const source of sources()) {
      expect(source).not.toMatch(/translateOr\(/);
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

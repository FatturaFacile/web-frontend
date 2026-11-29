import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DAIRY_AUTHORITIES,
  DAIRY_CARE_SCOPES,
  DAIRY_CARE_STATUSES,
  DAIRY_CARE_TYPES,
  DAIRY_CHEESE_TYPES,
  DAIRY_DELIVERY_STATUSES,
  DAIRY_DOCUMENT_TYPES,
  DAIRY_ERROR_CODES,
  DAIRY_IMPORT_FORMATS,
  DAIRY_INHIBITOR_RESULTS,
  DAIRY_JURISDICTIONS,
  DAIRY_PRICING_COMPONENTS,
  DAIRY_QUALITY_FLAGS,
  DAIRY_SESSIONS,
  DAIRY_SETTLEMENT_STATUSES,
  DAIRY_SUBMISSION_STATUSES,
  DAIRY_TANK_STATUSES,
  DAIRY_TRACE_DIRECTIONS,
  DAIRY_TRACE_NODE_TYPES,
  DAIRY_TRACE_SOURCES,
  DAIRY_VAT_BATCH_STATUSES,
  DAIRY_WHEEL_GRADES,
  DAIRY_WHEEL_STATUSES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = ['DAIRY.ENUM', 'DAIRY.ERROR', 'DAIRY.FLAG', 'DAIRY.ISSUE'];

/** Issue codes of a filing validation (the part before the colon of an issue), as the API answers them. */
const FILING_ISSUE_CODES = [
  'period_open',
  'no_movements',
  'period_invalid',
  'breeder_bdm_missing',
  'breeder_cuaa_missing',
  'quarantined_milk',
  'quality_test_missing',
];

const DEADLINE_STATUSES = ['pending', 'generated', 'submitted', 'overdue'];
const SETTLEMENT_LINES = [...DAIRY_PRICING_COMPONENTS, 'base'];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/DAIRY\.[A-Z0-9_]+(?:\.[A-Z0-9_]+)*/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.DAIRY[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value: the enumerations, the flags, the API error codes and the menu entries. */
function derivedKeys(): string[] {
  const values = (prefix: string, group: string, list: readonly string[]) =>
    list.map((value) => `${prefix}.${group.toUpperCase()}.${value.toUpperCase()}`);
  const enums = (group: string, list: readonly string[]) => values('DAIRY.ENUM', group, list);

  return [
    ...enums('session', DAIRY_SESSIONS),
    ...enums('tank_status', DAIRY_TANK_STATUSES),
    ...enums('jurisdiction', DAIRY_JURISDICTIONS),
    ...enums('delivery_status', DAIRY_DELIVERY_STATUSES),
    ...enums('inhibitor_result', DAIRY_INHIBITOR_RESULTS),
    ...enums('settlement_status', DAIRY_SETTLEMENT_STATUSES),
    ...enums('vat_batch_status', DAIRY_VAT_BATCH_STATUSES),
    ...enums('wheel_status', DAIRY_WHEEL_STATUSES),
    ...enums('wheel_grade', DAIRY_WHEEL_GRADES),
    ...enums('care_type', DAIRY_CARE_TYPES),
    ...enums('care_status', DAIRY_CARE_STATUSES),
    ...enums('care_scope', DAIRY_CARE_SCOPES),
    ...enums('authority', DAIRY_AUTHORITIES),
    ...enums('submission_status', DAIRY_SUBMISSION_STATUSES),
    ...enums('cheese_type', DAIRY_CHEESE_TYPES),
    ...enums('pricing_component_type', DAIRY_PRICING_COMPONENTS),
    ...enums('import_format', DAIRY_IMPORT_FORMATS),
    ...enums('document_type', DAIRY_DOCUMENT_TYPES),
    ...enums('trace_node', DAIRY_TRACE_NODE_TYPES),
    ...enums('trace_source', DAIRY_TRACE_SOURCES),
    ...enums('trace_direction', DAIRY_TRACE_DIRECTIONS),
    ...enums('deadline_status', DEADLINE_STATUSES),
    ...values('DAIRY', 'flag', DAIRY_QUALITY_FLAGS),
    ...values('DAIRY', 'error', DAIRY_ERROR_CODES),
    ...values('DAIRY', 'issue', FILING_ISSUE_CODES),
    ...values('DAIRY.SETTLEMENT', 'line', SETTLEMENT_LINES),
    'NAV.DAIRY_CHEESE',
    'NAV.DAIRY_CHEESE_DASHBOARD',
    'NAV.DAIRY_CHEESE_COLLECTION',
    'NAV.DAIRY_CHEESE_VAT_BATCHES',
    'NAV.DAIRY_CHEESE_CELLAR',
    'NAV.DAIRY_CHEESE_COMPLIANCE',
    'PAGE_TITLE.DAIRY_DASHBOARD',
    'PAGE_TITLE.DAIRY_COLLECTION',
    'PAGE_TITLE.DAIRY_VAT_BATCHES',
    'PAGE_TITLE.DAIRY_CELLAR',
    'PAGE_TITLE.DAIRY_COMPLIANCE',
  ];
}

describe('dairy translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('DAIRY.FIELD.BREEDER');
    expect(literalKeys()).toContain('DAIRY.TRACE.GENERATE_REPORT');
    expect(literalKeys()).toContain('PAGE_TITLE.DAIRY_CELLAR');
    expect(literalKeys().length).toBeGreaterThan(200);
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

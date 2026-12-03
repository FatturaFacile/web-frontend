import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CR_ACCOUNTING_MODES,
  CR_BATCH_STATUSES,
  CR_BATCH_TYPES,
  CR_ERROR_CODES,
  CR_FACILITY_TYPES,
  CR_ITEM_STATUSES,
  CR_MANDATE_STATUSES,
  CR_REASON_CODES,
  CR_RETURN_FORMATS,
  CR_R_TRANSACTIONS,
  CR_RISK_STATUSES,
  CR_SCHEME_TYPES,
  CR_SEQUENCE_TYPES,
  CR_TRAFFIC_LIGHTS,
  CR_VALIDATION_CODES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'collections.batchStatus',
  'collections.batchType',
  'collections.ebill',
  'collections.error',
  'collections.facility',
  'collections.file',
  'collections.itemStatus',
  'collections.mandateStatus',
  'collections.mode',
  'collections.noteStatus',
  'collections.rTransaction',
  'collections.reason',
  'collections.returnFormat',
  'collections.risk',
  'collections.scheme',
  'collections.sequence',
  'collections.traffic',
  'collections.unmatched',
  'collections.validation',
];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/collections\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `collections.${group}.${value}`);

  return [
    ...values('batchStatus', CR_BATCH_STATUSES),
    ...values('batchType', CR_BATCH_TYPES),
    ...values('error', CR_ERROR_CODES),
    ...values('facility', CR_FACILITY_TYPES),
    ...values('itemStatus', CR_ITEM_STATUSES),
    ...values('mandateStatus', CR_MANDATE_STATUSES),
    ...values('mode', CR_ACCOUNTING_MODES),
    ...values('rTransaction', CR_R_TRANSACTIONS),
    ...values('reason', CR_REASON_CODES),
    ...values('returnFormat', CR_RETURN_FORMATS),
    ...values('risk', CR_RISK_STATUSES),
    ...values('scheme', CR_SCHEME_TYPES),
    ...values('sequence', CR_SEQUENCE_TYPES),
    ...values('traffic', CR_TRAFFIC_LIGHTS),
    ...values('validation', CR_VALIDATION_CODES),
  ];
}

describe('collection remittances translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(60);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
        continue;
      }
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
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

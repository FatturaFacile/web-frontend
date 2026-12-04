import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CI_ADJUSTMENT_BASES,
  CI_ADJUSTMENT_DIRECTIONS,
  CI_ADJUSTMENT_STATUSES,
  CI_ATTACHMENT_KINDS,
  CI_CLAIM_COST_TYPES,
  CI_CLAIM_DIRECTIONS,
  CI_CLAIM_STATUSES,
  CI_COVERED_ASSET_TYPES,
  CI_CURRENCIES,
  CI_DEFERRAL_STATUSES,
  CI_ERROR_CODES,
  CI_GEOGRAPHIC_ZONES,
  CI_JURISDICTIONS,
  CI_PAYMENT_FREQUENCIES,
  CI_POLICY_CATEGORIES,
  CI_POLICY_STATUSES,
  CI_RISK_CLASSES,
  CI_TAX_KINDS,
  CI_VAT_EXEMPTIONS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = ['corporate_insurance.enum', 'corporate_insurance.error'];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/corporate_insurance\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.CORPORATE_INSURANCE[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `corporate_insurance.enum.${group}.${value}`);

  return [
    ...values('policy_category', CI_POLICY_CATEGORIES),
    ...values('policy_status', CI_POLICY_STATUSES),
    ...values('payment_frequency', CI_PAYMENT_FREQUENCIES),
    ...values('jurisdiction', CI_JURISDICTIONS),
    ...values('adjustment_basis', CI_ADJUSTMENT_BASES),
    ...values('adjustment_status', CI_ADJUSTMENT_STATUSES),
    ...values('covered_asset_type', CI_COVERED_ASSET_TYPES),
    ...values('deferral_status', CI_DEFERRAL_STATUSES),
    ...values('claim_direction', CI_CLAIM_DIRECTIONS),
    ...values('claim_status', CI_CLAIM_STATUSES),
    ...values('claim_cost_type', CI_CLAIM_COST_TYPES),
    ...values('geographic_zone', CI_GEOGRAPHIC_ZONES),
    ...values('risk_class', CI_RISK_CLASSES),
    ...values('attachment_kind', CI_ATTACHMENT_KINDS),
    ...values('currency', CI_CURRENCIES),
    ...values('tax_kind', CI_TAX_KINDS),
    ...values('vat_exemption', CI_VAT_EXEMPTIONS),
    ...values('direction', CI_ADJUSTMENT_DIRECTIONS),
    ...CI_ERROR_CODES.map((code) => `corporate_insurance.error.${code}`),
    'corporate_insurance.error.generic',
  ];
}

describe('corporate insurance translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(100);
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

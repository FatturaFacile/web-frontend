import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  IP_AGREEMENT_STATUSES,
  IP_ANNUITY_STATUSES,
  IP_AWARD_REGIMES,
  IP_AWARD_STATUSES,
  IP_BILLING_FREQUENCIES,
  IP_COVERAGE_STATES,
  IP_DIRECTIONS,
  IP_DOSSIER_STATUSES,
  IP_ERROR_CODES,
  IP_EXCLUSIVITIES,
  IP_FEE_TYPES,
  IP_GUARANTEE_PERIODS,
  IP_INVENTION_CATEGORIES,
  IP_MARK_TYPES,
  IP_NICE_CLASSES,
  IP_OFFICES,
  IP_OPPOSITION_STATUSES,
  IP_RECAPTURE_STATUSES,
  IP_ROYALTY_BASES,
  IP_STATEMENT_STATUSES,
  IP_STATUSES,
  IP_TAX_REGIMES,
  IP_TIER_MODES,
  IP_TIMELINE_TYPES,
  IP_TYPES,
  IP_WITHHOLDING_REGIMES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'intellectualProperty.agreementStatus',
  'intellectualProperty.annuityStatus',
  'intellectualProperty.awardRegime',
  'intellectualProperty.awardStatus',
  'intellectualProperty.basis',
  'intellectualProperty.category',
  'intellectualProperty.coverage',
  'intellectualProperty.direction',
  'intellectualProperty.dossierStatus',
  'intellectualProperty.error',
  'intellectualProperty.exclusivity',
  'intellectualProperty.feeType',
  'intellectualProperty.frequency',
  'intellectualProperty.guaranteePeriod',
  'intellectualProperty.ipType',
  'intellectualProperty.kpi.window',
  'intellectualProperty.markType',
  'intellectualProperty.nice',
  'intellectualProperty.office',
  'intellectualProperty.opposition',
  'intellectualProperty.patentBox.bucket',
  'intellectualProperty.recapture',
  'intellectualProperty.region',
  'intellectualProperty.royalty.figure',
  'intellectualProperty.royalty.override',
  'intellectualProperty.statementStatus',
  'intellectualProperty.status',
  'intellectualProperty.taxRegime',
  'intellectualProperty.tierMode',
  'intellectualProperty.timeline',
  'intellectualProperty.withholding',
];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (
      (!file.endsWith('.ts') && !file.endsWith('.html')) ||
      file.endsWith('.spec.ts') ||
      file.endsWith('.testing.ts')
    ) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/intellectualProperty\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.INTELLECTUAL_PROPERTY[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value, the menu entries and the page titles of the routes. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly (string | number)[]) =>
    list.map((value) => `intellectualProperty.${group}.${value}`);

  return [
    ...values('ipType', IP_TYPES),
    ...values('status', IP_STATUSES),
    ...values('office', IP_OFFICES),
    ...values('opposition', IP_OPPOSITION_STATUSES),
    ...values('markType', IP_MARK_TYPES),
    ...values('feeType', IP_FEE_TYPES),
    ...values('annuityStatus', IP_ANNUITY_STATUSES),
    ...values('awardRegime', IP_AWARD_REGIMES),
    ...values('category', IP_INVENTION_CATEGORIES),
    ...values('awardStatus', IP_AWARD_STATUSES),
    ...values('direction', IP_DIRECTIONS),
    ...values('exclusivity', IP_EXCLUSIVITIES),
    ...values('basis', IP_ROYALTY_BASES),
    ...values('tierMode', IP_TIER_MODES),
    ...values('frequency', IP_BILLING_FREQUENCIES),
    ...values('guaranteePeriod', IP_GUARANTEE_PERIODS),
    ...values('withholding', IP_WITHHOLDING_REGIMES),
    ...values('agreementStatus', IP_AGREEMENT_STATUSES),
    ...values('statementStatus', IP_STATEMENT_STATUSES),
    ...values('taxRegime', IP_TAX_REGIMES),
    ...values('dossierStatus', IP_DOSSIER_STATUSES),
    ...values('coverage', IP_COVERAGE_STATES),
    ...values('timeline', IP_TIMELINE_TYPES),
    ...values('recapture', IP_RECAPTURE_STATUSES),
    ...values('error', [...IP_ERROR_CODES, 'generic']),
    ...values('nice', IP_NICE_CLASSES),
    ...values('region', ['CH', 'IT', 'EP', 'EM', 'WO', 'US', 'CN', 'DE', 'FR', 'GB', 'JP']),
    ...values('kpi.window', ['d90', 'd60', 'd30', 'grace']),
    ...values('patentBox.bucket', ['a', 'b', 'c', 'd']),
    ...values('royalty.figure', ['gross', 'returns', 'discounts', 'freight', 'units']),
    ...values('royalty.override', [
      'gross_sales_amount',
      'returns',
      'unconditional_discounts',
      'freight',
      'units_sold',
    ]),
    'NAV.INTELLECTUAL_PROPERTY',
    'NAV.INTELLECTUAL_PROPERTY_DASHBOARD',
    'NAV.INTELLECTUAL_PROPERTY_FAMILIES',
    'NAV.INTELLECTUAL_PROPERTY_LICENSING',
    'NAV.INTELLECTUAL_PROPERTY_ROYALTIES',
    'NAV.INTELLECTUAL_PROPERTY_PATENT_BOX',
    'PAGE_TITLE.INTELLECTUAL_PROPERTY_DASHBOARD',
    'PAGE_TITLE.INTELLECTUAL_PROPERTY_FAMILIES',
    'PAGE_TITLE.INTELLECTUAL_PROPERTY_LICENSING',
    'PAGE_TITLE.INTELLECTUAL_PROPERTY_ROYALTIES',
    'PAGE_TITLE.INTELLECTUAL_PROPERTY_PATENT_BOX',
  ];
}

describe('intellectual property translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('intellectualProperty.field.fiscalYear');
    expect(literalKeys()).toContain('intellectualProperty.patentBox.nexus');
    expect(literalKeys()).toContain('PAGE_TITLE.INTELLECTUAL_PROPERTY_PATENT_BOX');
    expect(literalKeys().length).toBeGreaterThan(150);
  });

  it('covers the 45 Nice classes', () => {
    expect(IP_NICE_CLASSES).toHaveLength(45);
    expect(derivedKeys()).toContain('intellectualProperty.nice.45');
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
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

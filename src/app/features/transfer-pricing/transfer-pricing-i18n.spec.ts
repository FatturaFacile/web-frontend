import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  TP_AGREEMENT_STATUSES,
  TP_AXES,
  TP_BENEFIT_CHECKS,
  TP_CORRIDOR_STATUSES,
  TP_COST_CLASSIFICATIONS,
  TP_DOSSIER_SCOPES,
  TP_DOSSIER_STATUSES,
  TP_DRIVERS,
  TP_ERROR_CODES,
  TP_EXPORT_FORMATS,
  TP_INDICATORS,
  TP_INVOICE_STATUSES,
  TP_METHODS,
  TP_PERIOD_KINDS,
  TP_RUN_STATUSES,
  TP_RUN_TYPES,
  TP_SERVICE_CATEGORIES,
  TP_WATERFALL_KEYS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'tp.check',
  'tp.dossiers.reason',
  'tp.dossiers.role',
  'tp.enum.AgreementStatus',
  'tp.enum.AllocationDriver',
  'tp.enum.CorridorStatus',
  'tp.enum.CostClassification',
  'tp.enum.DossierScope',
  'tp.enum.DossierStatus',
  'tp.enum.InvoiceStatus',
  'tp.enum.JurisdictionAxis',
  'tp.enum.PeriodKind',
  'tp.enum.ProfitLevelIndicator',
  'tp.enum.RunStatus',
  'tp.enum.RunType',
  'tp.enum.ServiceCategory',
  'tp.enum.TpMethod',
  'tp.error',
  'tp.export',
  'tp.invoiceItem',
  'tp.monitor',
  'tp.nature',
  'tp.rule',
  'tp.waterfall',
  'tp.waterfall.hint',
];

function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
  );
}

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/(?<![A-Za-z0-9_])tp\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.TP_[A-Z_]+/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `${group}.${value}`);

  return [
    ...values('tp.check', TP_BENEFIT_CHECKS),
    ...values('tp.enum.AgreementStatus', TP_AGREEMENT_STATUSES),
    ...values('tp.enum.AllocationDriver', TP_DRIVERS),
    ...values('tp.enum.CorridorStatus', TP_CORRIDOR_STATUSES),
    ...values('tp.enum.CostClassification', TP_COST_CLASSIFICATIONS),
    ...values('tp.enum.DossierScope', TP_DOSSIER_SCOPES),
    ...values('tp.enum.DossierStatus', TP_DOSSIER_STATUSES),
    ...values('tp.enum.InvoiceStatus', TP_INVOICE_STATUSES),
    ...values('tp.enum.JurisdictionAxis', TP_AXES),
    ...values('tp.enum.PeriodKind', TP_PERIOD_KINDS),
    ...values('tp.enum.ProfitLevelIndicator', TP_INDICATORS),
    ...values('tp.enum.RunStatus', TP_RUN_STATUSES),
    ...values('tp.enum.RunType', TP_RUN_TYPES),
    ...values('tp.enum.ServiceCategory', TP_SERVICE_CATEGORIES),
    ...values('tp.enum.TpMethod', TP_METHODS),
    ...values('tp.error', TP_ERROR_CODES),
    ...values('tp.export', TP_EXPORT_FORMATS),
    ...values('tp.waterfall', TP_WATERFALL_KEYS),
    ...values('tp.waterfall.hint', TP_WATERFALL_KEYS),
    ...values('tp.monitor', ['TRUE_UP', 'TRUE_DOWN', 'NONE']),
    ...values('tp.invoiceItem', ['eligible', 'passthrough', 'markup']),
    ...values('tp.dossiers.role', ['provider', 'recipient']),
    ...values('tp.rule', [
      'cost_center_id',
      'nature_type',
      'source_type',
      'account_code',
      'keyword',
    ]),
    ...values('tp.nature', [
      'direct_material',
      'direct_labor',
      'variable_overhead',
      'fixed_overhead',
      'opex',
    ]),
    'tp.error.generic',
  ];
}

describe('transfer pricing translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(100);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of sources()) {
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

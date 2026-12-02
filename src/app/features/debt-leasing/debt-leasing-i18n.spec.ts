import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DL_ALERT_TYPES,
  DL_AMORTIZATION_METHODS,
  DL_AMORTIZATION_MODES,
  DL_BENCHMARKS,
  DL_BUCKETS,
  DL_DAY_COUNT_CONVENTIONS,
  DL_ERROR_CODES,
  DL_FINDING_CODES,
  DL_GUARANTEE_PURPOSES,
  DL_GUARANTEE_STATUSES,
  DL_INSTALLMENT_FREQUENCIES,
  DL_INSTALLMENT_STATUSES,
  DL_INTEREST_TYPES,
  DL_LEASING_METHODS,
  DL_LEASING_STATUSES,
  DL_LOAN_STATUSES,
  DL_LOAN_TYPES,
  DL_MORTGAGE_RANKS,
  DL_NOTA_COLUMNS,
  DL_VIOLATION_CODES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, a code the API reports): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'debtLeasing.alert',
  'debtLeasing.enum.amortizationMethod',
  'debtLeasing.enum.amortizationMode',
  'debtLeasing.enum.benchmark',
  'debtLeasing.enum.bucket',
  'debtLeasing.enum.composition',
  'debtLeasing.enum.dayCount',
  'debtLeasing.enum.frequency',
  'debtLeasing.enum.guaranteeStatus',
  'debtLeasing.enum.installmentStatus',
  'debtLeasing.enum.interestType',
  'debtLeasing.enum.leasingMethod',
  'debtLeasing.enum.leasingStatus',
  'debtLeasing.enum.loanStatus',
  'debtLeasing.enum.loanType',
  'debtLeasing.enum.mortgageRank',
  'debtLeasing.enum.purpose',
  'debtLeasing.enum.rateCategory',
  'debtLeasing.error',
  'debtLeasing.finding',
  'debtLeasing.nota.col',
  'debtLeasing.violation',
];

const RATE_CATEGORIES = ['loan', 'mortgage'];
const COMPOSITION = ['loans', 'mortgages', 'leasing'];

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/debtLeasing\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.DEBT_LEASING[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value, the menu entries and the page titles of the routes. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `debtLeasing.${group}.${value}`);

  return [
    ...values('alert', DL_ALERT_TYPES),
    ...values('enum.amortizationMethod', DL_AMORTIZATION_METHODS),
    ...values('enum.amortizationMode', DL_AMORTIZATION_MODES),
    ...values('enum.benchmark', DL_BENCHMARKS),
    ...values('enum.bucket', DL_BUCKETS),
    ...values('enum.composition', COMPOSITION),
    ...values('enum.dayCount', DL_DAY_COUNT_CONVENTIONS),
    ...values('enum.frequency', DL_INSTALLMENT_FREQUENCIES),
    ...values('enum.guaranteeStatus', DL_GUARANTEE_STATUSES),
    ...values('enum.installmentStatus', DL_INSTALLMENT_STATUSES),
    ...values('enum.interestType', DL_INTEREST_TYPES),
    ...values('enum.leasingMethod', DL_LEASING_METHODS),
    ...values('enum.leasingStatus', DL_LEASING_STATUSES),
    ...values('enum.loanStatus', DL_LOAN_STATUSES),
    ...values('enum.loanType', DL_LOAN_TYPES),
    ...values('enum.mortgageRank', DL_MORTGAGE_RANKS),
    ...values('enum.purpose', DL_GUARANTEE_PURPOSES),
    ...values('enum.rateCategory', RATE_CATEGORIES),
    ...values('error', ['generic', ...DL_ERROR_CODES]),
    ...values('finding', DL_FINDING_CODES),
    ...values('nota.col', DL_NOTA_COLUMNS),
    ...values('violation', DL_VIOLATION_CODES),
    'NAV.DEBT_LEASING',
    'NAV.DEBT_LEASING_PFN',
    'NAV.DEBT_LEASING_LOANS',
    'NAV.DEBT_LEASING_LEASING',
    'NAV.DEBT_LEASING_GUARANTEES',
    'NAV.DEBT_LEASING_RATES',
    'PAGE_TITLE.DEBT_LEASING_PFN',
    'PAGE_TITLE.DEBT_LEASING_LOANS',
    'PAGE_TITLE.DEBT_LEASING_LEASING',
    'PAGE_TITLE.DEBT_LEASING_GUARANTEES',
    'PAGE_TITLE.DEBT_LEASING_RATES',
  ];
}

describe('debt and leasing translations', () => {
  it('finds the keys of the feature', () => {
    const keys = literalKeys();

    expect(keys.length).toBeGreaterThan(150);
    expect(keys).toContain('debtLeasing.pfn.netPosition');
    expect(keys).toContain('debtLeasing.simulator.breakEven');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('lists a code of every error, violation, finding and alert the API reports', () => {
    expect(DL_ERROR_CODES).toHaveLength(34);
    expect(DL_VIOLATION_CODES).toHaveLength(12);
    expect(DL_FINDING_CODES).toHaveLength(6);
    expect(DL_ALERT_TYPES).toHaveLength(6);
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
      const missing = [...literalKeys(), ...derivedKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

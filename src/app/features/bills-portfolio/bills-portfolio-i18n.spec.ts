import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BP_ACCOUNT_ROLES,
  BP_DIRECTIONS,
  BP_DOSSIER_KINDS,
  BP_EFFECT_TYPES,
  BP_ERROR_CODES,
  BP_LIST_STATUSES,
  BP_LIST_TYPES,
  BP_RECOVERY_STATUSES,
  BP_SCAN_SIDES,
  BP_STAMP_STATUSES,
  BP_STATUSES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'portfolio.accountType',
  'portfolio.action',
  'portfolio.allocation',
  'portfolio.direction',
  'portfolio.dossierKind',
  'portfolio.effectType',
  'portfolio.error',
  'portfolio.event',
  'portfolio.itemStatus',
  'portfolio.kind',
  'portfolio.kpi',
  'portfolio.listStatus',
  'portfolio.listType',
  'portfolio.normalBalance',
  'portfolio.recovery',
  'portfolio.role',
  'portfolio.settle.hint',
  'portfolio.side',
  'portfolio.stamp',
  'portfolio.status',
];

const KEY_PATTERN =
  /(?<=['"`])(?:portfolio\.|NAV\.BILLS_PORTFOLIO|PAGE_TITLE\.BILLS_PORTFOLIO)[A-Za-z0-9_.]*[A-Za-z0-9_]/g;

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
    for (const match of source.matchAll(KEY_PATTERN)) {
      keys.add(match[0]);
    }
  }

  // The menu lives in the layout, outside the feature folder.
  const menu = readFileSync(
    join(__dirname, '..', '..', 'layout', 'sidebar', 'menu-sections.ts'),
    'utf8',
  );
  for (const match of menu.matchAll(/NAV\.BILLS_PORTFOLIO[A-Z_]*/g)) {
    keys.add(match[0]);
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `portfolio.${group}.${value}`);

  return [
    ...values('accountType', ['asset', 'liability', 'expense', 'revenue']),
    ...values('action', ['details', 'scans', 'print', 'return', 'settle', 'endorse', 'renew']),
    ...values('allocation', ['COVERS_RECEIVABLE', 'COVERS_PAYABLE', 'ENDORSEMENT_OFFSET']),
    ...values('direction', BP_DIRECTIONS),
    ...values('dossierKind', BP_DOSSIER_KINDS),
    ...values('effectType', BP_EFFECT_TYPES),
    ...values('error', BP_ERROR_CODES),
    ...values('event', [
      'REGISTERED',
      'ENDORSED',
      'PRESENTED',
      'BANK_CREDIT',
      'COLLECTED',
      'PAID',
      'RENEWED',
      'RECALLED',
      'UNPAID',
      'PROTESTED',
    ]),
    ...values('itemStatus', ['OPEN', 'SETTLED', 'RETURNED']),
    ...values('kind', BP_DOSSIER_KINDS),
    ...values('kpi', [
      'inVault',
      'endorsed',
      'presented',
      'deposited',
      'maturing',
      'dishonored',
      'payable',
    ]),
    ...values('listStatus', BP_LIST_STATUSES),
    ...values('listType', BP_LIST_TYPES),
    ...values('normalBalance', ['debit', 'credit']),
    ...values('recovery', BP_RECOVERY_STATUSES),
    ...values('role', BP_ACCOUNT_ROLES),
    ...values('settle.hint', BP_STATUSES),
    ...values('side', BP_SCAN_SIDES),
    ...values('stamp', BP_STAMP_STATUSES),
    ...values('status', BP_STATUSES),
  ];
}

describe('bills portfolio translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(150);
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

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../../testing/seeded-dictionaries';
import { CERTIFICATE_KEYS } from '../../hse/hse.utils';
import {
  closingStatusKey,
  contractTypeKey,
  employmentTypeKey,
  permitStatusKey,
} from './hcm-dashboard.utils';
import { ANOMALY_CODES } from '../payroll-reconciliation/payroll-reconciliation.models';
import {
  anomalyKey,
  DETAIL_KEYS,
  EXPORT_FORMATS,
  exportFormatKey,
  HOURS_COLUMNS,
  jurisdictionKey,
  severityKey,
} from '../payroll-reconciliation/payroll-reconciliation.utils';

const HR_DIR = join(__dirname, '..');
const FEATURE_DIRS = [__dirname, join(HR_DIR, 'payroll-reconciliation')];

const KEY_PATTERN =
  /\b(?:HCM_DASH|HCM_RECON|HCM_WIZ)\.[A-Z0-9_]+|\b(?:NAV|PAGE_TITLE)\.HR_(?:DASHBOARD|PAYROLL_RECONCILIATION)\b|\bhrmCommon\.[a-zA-Z]+/g;

/** Keys written in full in the sources of the two pages (templates and code, not the specs or fixtures). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const files = [
    ...FEATURE_DIRS.flatMap((dir) =>
      readdirSync(dir)
        .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.fixtures.ts'))
        .map((file) => join(dir, file)),
    ),
    join(HR_DIR, 'hr.routes.ts'),
    join(HR_DIR, '..', '..', 'layout', 'sidebar', 'menu-sections.ts'),
  ];

  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(KEY_PATTERN)) {
      keys.add(match[0]);
    }
  }

  // `HCM_RECON.ANOMALY_` and `HCM_WIZ.DETAIL_` are prefixes the code completes; derivedKeys() checks the full keys.
  return [...keys].filter((key) => !key.endsWith('_'));
}

/** Keys the code builds from a value or reads from a table. */
function derivedKeys(): string[] {
  return [
    ...ANOMALY_CODES.map((code) => anomalyKey(code)),
    ...DETAIL_KEYS.map((key) => `HCM_WIZ.DETAIL_${key.toUpperCase()}`),
    ...HOURS_COLUMNS.map((column) => column.titleKey),
    ...EXPORT_FORMATS.map((format) => exportFormatKey(format)),
    jurisdictionKey('all') as string,
    severityKey('blocking'),
    severityKey('warning'),
    ...(['open', 'closed', 'reopened'] as const).map((status) => closingStatusKey(status)),
    ...(['expired', 'expiring', 'validity_missing'] as const).map((status) => permitStatusKey(status)),
    ...['full_time', 'part_time', 'contractor', 'apprentice', 'seasonal', 'other'].map((type) => employmentTypeKey(type)),
    ...['permanent', 'fixed_term', 'apprenticeship', 'contractor', 'internship', 'other'].map((type) => contractTypeKey(type)),
    ...Object.values(CERTIFICATE_KEYS),
  ];
}

describe('HCM dashboard and payroll reconciliation translations', () => {
  it('finds the keys of the two pages, the routes and the menu', () => {
    const keys = literalKeys();

    expect(keys).toContain('HCM_DASH.TITLE');
    expect(keys).toContain('HCM_RECON.LOCK');
    expect(keys).toContain('HCM_WIZ.STEP_PERIOD');
    expect(keys).toContain('NAV.HR_DASHBOARD');
    expect(keys).toContain('PAGE_TITLE.HR_DASHBOARD');
    expect(keys).toContain('NAV.HR_PAYROLL_RECONCILIATION');
    expect(keys).toContain('PAGE_TITLE.HR_PAYROLL_RECONCILIATION');
    expect(keys.length).toBeGreaterThan(60);
  });

  it.skipIf(!hasSeededDictionaries)('has every key in it, en, de and fr with a non-empty text', () => {
    const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const key of [...new Set([...literalKeys(), ...derivedKeys()])]) {
      const variants = new Set(SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')));

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { LEAVE_TYPE_OPTIONS } from './leave-management.util';

const FEATURE_DIR = __dirname;
const HR_TEMPLATE = join(FEATURE_DIR, '..', 'hr', 'hr.component.html');

function sourcesOf(dir: string): string[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(dir, file), 'utf8'));
}

/** Keys written in full in the sources of the feature; `leaveMgmt.type.` style prefixes are completed by derivedKeys(). */
function literalKeys(sources: string[], pattern: RegExp): string[] {
  const keys = new Set<string>();

  for (const source of sources) {
    for (const match of source.matchAll(pattern)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !key.endsWith('.'));
}

const LEAVE_PATTERN = /leaveMgmt\.[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*\.?/g;

/** Keys the components build from a value (leave type, status, unit, accrual frequency, comporto status). */
function derivedKeys(): string[] {
  return [
    ...LEAVE_TYPE_OPTIONS.map((type) => `leaveMgmt.type.${type}`),
    ...['draft', 'pending_approval', 'approved', 'rejected', 'cancelled'].map((s) => `leaveMgmt.status.${s}`),
    ...['days', 'hours'].map((unit) => `leaveMgmt.unit.${unit}`),
    ...['monthly', 'yearly', 'none'].map((freq) => `leaveMgmt.accrualFrequency.${freq}`),
    ...['ok', 'warning_75', 'critical_90', 'exceeded'].map((s) => `leaveMgmt.comporto.status.${s}`),
  ];
}

function placeholders(text: string): string {
  return [...text.matchAll(/\{(\w+)\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');
}

describe('Leave management translations', () => {
  const keys = (): string[] => [...new Set([...literalKeys(sourcesOf(FEATURE_DIR), LEAVE_PATTERN), ...derivedKeys()])];

  it('finds the keys of the feature', () => {
    expect(keys()).toContain('leaveMgmt.nav.ariaLabel');
    expect(keys()).toContain('leaveMgmt.placeholder.province');
    expect(keys().length).toBeGreaterThan(60);
  });

  it('keeps no hardcoded English text in the templates', () => {
    const offenders = sourcesOf(FEATURE_DIR)
      .flatMap((source) => source.split('\n'))
      .filter((line) => /(placeholder|nzLabel|nzTitle|nzPopconfirmTitle|nzErrorTip)="[A-Za-z][^"{]*"/.test(line));

    expect(offenders).toEqual([]);
  });

  it.skipIf(!hasSeededDictionaries)('has every key in it, en, de and fr with a non-empty text', () => {
    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = keys().filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    for (const key of keys()) {
      const variants = new Set(SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')));

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });

  it.skipIf(!hasSeededDictionaries)('translates the HCM hub texts that used to be hardcoded', () => {
    const hubKeys = literalKeys([readFileSync(HR_TEMPLATE, 'utf8')], /hcmQuality\.[A-Za-z0-9_.]+/g);

    expect(hubKeys.length).toBeGreaterThanOrEqual(8);

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = hubKeys.filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });
});

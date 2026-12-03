import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RC_CENTER_TYPES, RC_ERROR_CODES, RC_PRICING_RULES } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = ['rc.enum.CenterType', 'rc.enum.PricingRule', 'rc.error'];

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
    for (const match of source.matchAll(/(?<![A-Za-z0-9_])rc\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.RC_[A-Z_]+/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `${group}.${value}`);

  return [
    ...values('rc.enum.CenterType', RC_CENTER_TYPES),
    ...values('rc.enum.PricingRule', RC_PRICING_RULES),
    ...values('rc.error', RC_ERROR_CODES),
    'rc.error.generic',
  ];
}

describe('responsibility centers translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(50);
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
});

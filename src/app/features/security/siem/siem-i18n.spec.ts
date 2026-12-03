import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SIEM_ANOMALIES,
  SIEM_COMPONENTS,
  SIEM_EVENT_TYPES,
  SIEM_JURISDICTIONS,
  SIEM_PLATFORMS,
  SIEM_SEVERITIES,
} from '../../../core/models/siem.model';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../../testing/seeded-dictionaries';
import { snakeUpper } from './siem.util';

/** Prefixes the code completes with a value (an event, a platform, a status ...): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'SIEM.EVENT',
  'SIEM.PLATFORM',
  'SIEM.ANOMALY',
  'SIEM.COMPONENT',
  'SIEM.SEVERITY',
  'SIEM.JOURNAL_ACTION',
  'SIEM.CHAIN',
  'SIEM.STATUS',
];

const sources = (): string[] =>
  readdirSync(__dirname).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'));

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/SIEM\.[A-Z0-9_.]*[A-Z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/PAGE_TITLE\.SIEM[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  // `SIEM.COMPLIANCE.JURISDICTION_` and the like are prefixes completed at run time.
  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key) && !key.endsWith('_'));
}

/** Keys the code builds from a value, the menu entries and the page titles. */
function derivedKeys(): string[] {
  const group = (name: string, values: readonly string[]) =>
    values.map((value) => `SIEM.${name}.${snakeUpper(value)}`);

  return [
    ...group('EVENT', SIEM_EVENT_TYPES),
    ...group('PLATFORM', SIEM_PLATFORMS),
    ...group('ANOMALY', SIEM_ANOMALIES),
    ...group('COMPONENT', SIEM_COMPONENTS),
    ...group('SEVERITY', SIEM_SEVERITIES),
    ...group('JOURNAL_ACTION', ['Read', 'Update', 'Delete', 'Export']),
    ...group('CHAIN', ['valid', 'broken', 'empty']),
    ...group('STATUS', ['active', 'revoked', 'expired', 'all']),
    ...SIEM_JURISDICTIONS.flatMap((code) => [
      `SIEM.COMPLIANCE.JURISDICTION_${code}`,
      `SIEM.COMPLIANCE.REGULATION_${code}`,
    ]),
    'SIEM.NAV.CONSOLE',
    'SIEM.NAV.MY_SESSIONS',
    'PAGE_TITLE.SIEM',
    'PAGE_TITLE.SIEM_MY_SESSIONS',
  ];
}

describe('SIEM translations', () => {
  it('finds the keys of the feature', () => {
    const keys = literalKeys();

    expect(keys.length).toBeGreaterThan(80);
    expect(keys).toContain('SIEM.SESSIONS.REVOKE_ALL');
    expect(keys).toContain('SIEM.COMPLIANCE.VERIFY');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const file of sources()) {
      const source = readFileSync(join(__dirname, file), 'utf8');

      expect(source, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('the templates hold no bare user-facing word in a table heading or a button', () => {
    for (const file of sources().filter((name) => name.endsWith('.component.ts'))) {
      const source = readFileSync(join(__dirname, file), 'utf8');

      expect(source, file).not.toMatch(/<th[^>]*>\s*[A-Za-z]/);
      expect(source, file).not.toMatch(/<button[^>]*>\s*[A-Za-z]/);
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

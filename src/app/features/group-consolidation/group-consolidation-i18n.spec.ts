import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { CONS_WORKSPACE_TABS } from './cons-workspace.component';
import { CONS_GENERIC_ERROR_KEY, CONS_WIZARD_STEPS } from './group-consolidation.util';

/** Keys the code completes with a value; derivedKeys() lists the full keys. */
const DERIVED = {
  'CONS.UI.STEP_': CONS_WIZARD_STEPS.map((step) => step.toUpperCase()),
  'CONS.UI.PACKAGE_SOURCE_': ['INTERNAL', 'CSV', 'XLSX', 'JSON'],
  'CONS.UI.LOT_SOURCE_': ['MANUAL', 'WMS', 'INTERCOMPANY', 'IMPORT'],
  'CONS.UI.GOODWILL_KIND_': ['GOODWILL', 'BADWILL', 'NONE'],
  'CONS.UI.EXPORT_': ['XLSX', 'XBRL'],
  'CONS.UI.AUDIT_': [
    'PERIMETER_CREATED',
    'PERIMETER_UPDATED',
    'PERIMETER_DELETED',
    'EXECUTED',
    'FINALIZED',
    'REOPENED',
    'NODE_CREATED',
    'NODE_UPDATED',
    'NODE_DELETED',
    'PACKAGE_IMPORTED',
    'PACKAGE_EXTRACTED',
    'PACKAGE_DELETED',
    'JOURNAL_POSTED',
    'JOURNAL_DELETED',
    'IMPAIRMENT_RECORDED',
    'LOT_SAVED',
    'LOT_DELETED',
    'RATES_SAVED',
    'MAPPINGS_SAVED',
  ],
} as const;

function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
  );
}

function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    for (const match of readFileSync(join(__dirname, file), 'utf8').matchAll(
      /\b(?:CONS\.UI|NAV\.CONS|PAGE_TITLE\.CONS)[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
    )) {
      keys.add(match[0]);
    }
  }

  // A prefix ending with an underscore is completed by derivedKeys().
  return [...keys].filter((key) => !key.endsWith('_')).sort();
}

function derivedKeys(): string[] {
  return Object.entries(DERIVED).flatMap(([prefix, values]) =>
    values.map((value) => `${prefix}${value}`),
  );
}

describe('group consolidation translations', () => {
  it('uses the keys the router and the workspace tabs name', () => {
    const keys = literalKeys();

    for (const tab of CONS_WORKSPACE_TABS) {
      expect(tab.labelKey.startsWith('NAV.CONS_')).toBe(true);
    }

    expect(keys).toContain('NAV.CONS_PERIMETERS');
    expect(keys).toContain('CONS.UI.GENERIC_ERROR');
    expect(CONS_GENERIC_ERROR_KEY).toBe('CONS.UI.GENERIC_ERROR');
  });

  it('has no text of its own: the sources hold keys only and no frontend dictionary is touched', () => {
    for (const file of sources().filter((name) => name.endsWith('.component.ts'))) {
      const text = readFileSync(join(__dirname, file), 'utf8');
      const template = /template: `([\s\S]*?)`,/.exec(text)?.[1] ?? '';
      const visible = template
        .replace(/\{\{[\s\S]*?\}\}/g, '')
        .replace(/<[^>]*>/g, '\n')
        .replace(/@(?:if|else|for|empty|switch|case|default)\b[^{]*\{?/g, '')
        .split('\n')
        .map((line) => line.replace(/[{}▾▸·–→%()]/g, '').trim())
        .filter((line) => /[A-Za-zÀ-ÿ]{2,}/.test(line));

      expect(visible, file).toEqual([]);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`seeds every key the pages use in ${language}`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...literalKeys(), ...derivedKeys()].filter(
        (key) => typeof dictionary[key] !== 'string' || dictionary[key] === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

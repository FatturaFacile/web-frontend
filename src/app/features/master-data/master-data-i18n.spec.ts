import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MDM_CANDIDATE_SOURCES,
  MDM_LEGAL_FORMS,
  MDM_MATCH_REASONS,
  MDM_REGISTRY_SCOPES,
  MDM_REGISTRY_SOURCES,
  MDM_RESOLUTION_ACTIONS,
  MDM_VAT_STATUSES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { MDM_WIZARD_FIELDS } from './master-data.util';

/** Sources that carry keys of the feature (the specs carry none of their own). */
function sources(): string[] {
  const own = readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(__dirname, file), 'utf8'));
  const outside = [
    '../crm/clients/client-form-drawer.component.ts',
    '../crm/clients/client-form-drawer.component.html',
    '../crm/clients/clients.component.html',
    '../../layout/sidebar/menu-sections.ts',
    '../../app.routes.ts',
  ].map((path) => readFileSync(resolve(__dirname, path), 'utf8'));

  return [...own, ...outside];
}

/** Keys written in full; a key ending with a dot only starts a family completed by a value at runtime. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const text of sources()) {
    for (const match of text.matchAll(/MDM\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.MDM[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

const FAMILIES: Record<string, readonly string[]> = {
  'MDM.UI.registry.scope': MDM_REGISTRY_SCOPES,
  'MDM.UI.registry.source': MDM_REGISTRY_SOURCES,
  'MDM.UI.legalForm': MDM_LEGAL_FORMS,
  'MDM.UI.vatStatus': MDM_VAT_STATUSES,
  'MDM.UI.duplicates.reason': MDM_MATCH_REASONS,
  'MDM.UI.center.state': MDM_RESOLUTION_ACTIONS,
  'MDM.UI.center.source': MDM_CANDIDATE_SOURCES,
  'MDM.UI.center.audit.winner': ['survivor', 'absorbed', 'filled'],
  'MDM.UI.field': MDM_WIZARD_FIELDS,
};

function requiredKeys(): string[] {
  const families = Object.keys(FAMILIES);
  const derived = Object.entries(FAMILIES).flatMap(([prefix, values]) => values.map((value) => `${prefix}.${value}`));
  const literal = literalKeys().filter((key) => !families.includes(key));

  return [...new Set([...literal, ...derived])];
}

describe('master data translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.MDM_DEDUP');
    expect(requiredKeys()).toContain('MDM.UI.field.company_name');
  });

  it.skipIf(!hasSeededDictionaries)('seeds every key in the four languages', () => {
    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter((key) => !(key in dictionary));
      expect(missing, `missing in ${language}`).toEqual([]);
    }
  });
});

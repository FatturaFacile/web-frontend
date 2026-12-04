import { ResourceAction, ResourceField, ResourcePageConfig } from '@shared';
import { describe, expect, it } from 'vitest';
import { hasSeededDictionaries, seededDictionaries } from '../../../../testing/seeded-dictionaries';
import { NONPROFIT_PAGES } from './nonprofit.pages';

/** The non-profit endpoints of the associations API that the declarative pages must reach. */
const EXPECTED_ENDPOINTS = [
  'GET /associations/nonprofit/member-directory',
  'PUT /associations/nonprofit/members/{id}/household',
  'POST /associations/nonprofit/defaults',
  'GET /associations/nonprofit/funds',
  'POST /associations/nonprofit/funds',
  'PUT /associations/nonprofit/funds/{id}',
  'POST /associations/nonprofit/funds/{id}/movements',
  'GET /associations/nonprofit/fund-balances',
  'GET /associations/nonprofit/funds/{fund_id}/movements',
  'GET /associations/nonprofit/certificates/preview',
  'POST /associations/nonprofit/certificates',
  'GET /associations/nonprofit/certificates',
  'GET /associations/nonprofit/certificates/{id}/pdf',
  'POST /associations/nonprofit/certificates/{id}/cancel',
  'GET /associations/nonprofit/ade-donations/{year}',
  'GET /associations/nonprofit/statements/{year}/fer21',
  'GET /associations/nonprofit/statements/{year}/fer21/csv',
  'GET /associations/nonprofit/statements/{year}/fer21/pdf',
  'GET /associations/statements/filings',
  'POST /associations/statements/{year}/filings',
] as const;

function* fieldsOf(fields: readonly ResourceField[] | undefined): Generator<ResourceField> {
  for (const field of fields ?? []) {
    yield field;
    yield* fieldsOf(field.fields);
  }
}

function* actionsOf(page: ResourcePageConfig): Generator<ResourceAction> {
  for (const tab of page.tabs) {
    if (tab.create) yield tab.create;
    yield* tab.rowActions ?? [];
    yield* tab.toolbar ?? [];
  }
}

function endpointsOf(page: ResourcePageConfig): string[] {
  const calls: string[] = [];
  for (const tab of page.tabs) {
    if (tab.list.path) calls.push(`GET ${tab.list.path}`);
  }
  for (const action of actionsOf(page)) {
    calls.push(`${action.method} ${action.path}`);
  }
  return calls;
}

function keysOf(page: ResourcePageConfig): string[] {
  const keys = new Set<string>([page.titleKey]);
  const addField = (field: ResourceField) => {
    keys.add(field.labelKey ?? `RES.F.${field.key}`);
    (field.options ?? [])
      .filter((value) => !/^\d+$/.test(value))
      .forEach((value) => keys.add(`RES.V.${value}`));
  };
  for (const tab of page.tabs) {
    keys.add(tab.titleKey);
    tab.list.columns.forEach((column) => keys.add(column.labelKey ?? `RES.F.${column.key}`));
    if (tab.rowLink) keys.add(tab.rowLink.labelKey);
    [...(tab.list.filters ?? []), ...(tab.list.scope ? [tab.list.scope] : [])].forEach(addField);
  }
  for (const action of actionsOf(page)) {
    keys.add(action.labelKey);
    if (action.confirmKey) keys.add(action.confirmKey);
    for (const field of fieldsOf(action.fields)) addField(field);
  }
  return [...keys];
}

describe('non-profit page configs', () => {
  it('reaches every endpoint of the non-profit area', () => {
    const reached = new Set(Object.values(NONPROFIT_PAGES).flatMap((page) => endpointsOf(page)));
    expect(EXPECTED_ENDPOINTS.filter((endpoint) => !reached.has(endpoint))).toEqual([]);
  });

  for (const [name, page] of Object.entries(NONPROFIT_PAGES)) {
    describe(name, () => {
      it('has unique tab ids and the associations module on every panel', () => {
        const ids = page.tabs.map((tab) => tab.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(page.tabs.every((tab) => tab.module === 'associations')).toBe(true);
      });

      it('uses API-relative paths of the associations API', () => {
        for (const action of actionsOf(page)) {
          expect(action.path.startsWith('/associations/')).toBe(true);
          expect(action.path.includes('/v1/')).toBe(false);
        }
        for (const tab of page.tabs) {
          expect(tab.list.path.startsWith('/associations/')).toBe(true);
        }
      });

      it.skipIf(!hasSeededDictionaries)('has every label translated in it, en, de and fr', () => {
        const missing: string[] = [];
        for (const key of keysOf(page)) {
          for (const [lang, dictionary] of Object.entries(seededDictionaries)) {
            if (typeof dictionary[key] !== 'string') missing.push(`${lang}:${key}`);
          }
        }
        expect(missing).toEqual([]);
      });
    });
  }

  it('asks for the year before a statement or an Agenzia export is read', () => {
    const statements = NONPROFIT_PAGES['NONPROFIT_STATEMENTS_PAGE'];
    const fer = statements.tabs.find((tab) => tab.id === 'nonprofit-fer21');
    expect(fer?.list.scope?.key).toBe('year');
    expect(fer?.toolbar?.every((action) => action.download === true)).toBe(true);
  });

  it('only lets a certificate be cancelled while it is valid', () => {
    const certificates = NONPROFIT_PAGES['NONPROFIT_CERTIFICATES_PAGE'].tabs.find(
      (tab) => tab.id === 'nonprofit-certificates',
    );
    const cancel = certificates?.rowActions?.find((action) => action.path.endsWith('/cancel'));
    expect(cancel?.danger).toBe(true);
    expect(cancel?.visible?.({ cancelled_at: null })).toBe(true);
    expect(cancel?.visible?.({ cancelled_at: '2027-01-02T10:00:00Z' })).toBe(false);
  });
});

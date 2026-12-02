import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/**
 * The public administration screens ship no text: every label is a key of the translation store of the API
 * (`PA.*`, `NAV.PA_NSO_ORDERS`, `PAGE_TITLE.PA_NSO_ORDERS`) and every message arrives localised in the API answers.
 */

interface Source {
  file: string;
  text: string;
}

/** Sources of the feature (the specs carry no text of the interface). */
function sources(): Source[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Other files that carry PA keys: the menu, the routes and the forms of the customer and the invoice. */
function outsideSources(): Source[] {
  const root = resolve(__dirname, '..', '..');
  return [
    'layout/sidebar/menu-sections.ts',
    'app.routes.ts',
    'features/sales/components/invoices/invoice-form-drawer.component.html',
    'features/sales/components/invoices/invoice-form-drawer.component.ts',
    'features/sales/components/invoices/invoices.component.html',
    'features/crm/clients/client-form-drawer.component.html',
  ].map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));
}

/** Templates of a component: its inline `template` or the text of its HTML file. */
function templates(): Source[] {
  return sources().flatMap(({ file, text }) => {
    const inline = /template:\s*`([\s\S]*?)`,?\s*\}\)/.exec(text);
    return inline ? [{ file, text: inline[1] }] : [];
  });
}

/** Text nodes of a template: bindings and control flow removed. */
function textNodes(template: string): string[] {
  const withoutBindings = template
    .replace(/\{\{[\s\S]*?\}\}/g, ' ')
    .replace(/@(?:if|else if|for|switch|case|default|else|empty)\b[^{]*\{/g, ' ')
    .replace(/\}/g, ' ');
  return [...withoutBindings.matchAll(/>([^<>]+)</g)]
    .map((match) => match[1].trim())
    .filter((text) => text !== '');
}

/** Text of a template that is only punctuation joins values (`12 - 34`, `(Rome)`). */
const PUNCTUATION_ONLY = /^[\s\-–—:;,.()/|#]*$/;

describe('public administration screens carry no text of their own', () => {
  it('has no literal text between the tags of its templates', () => {
    const offenders = templates().flatMap(({ file, text }) =>
      textNodes(text)
        .filter((node) => !PUNCTUATION_ONLY.test(node))
        .map((node) => `${file}: "${node}"`),
    );

    expect(offenders).toEqual([]);
  });

  it('has no literal label in the attributes of its templates', () => {
    const attribute =
      /\s(?:placeholder|title|aria-label|alt|nzPlaceHolder|nzTitle|nzOkText|nzCancelText|nzMessage|nzDescription)="([^"]+)"/g;
    const offenders = templates().flatMap(({ file, text }) =>
      [...text.matchAll(attribute)].map((match) => `${file}: "${match[1]}"`),
    );

    expect(offenders).toEqual([]);
  });

  it('never passes a literal text to a message or a modal', () => {
    const literal =
      /(?:message\.(?:success|error|info|warning)|nzTitle:|nzContent:|nzOkText:|nzCancelText:)\s*\(?\s*['"`][^'"`]/;
    const offenders = sources()
      .filter(({ text }) => literal.test(text))
      .map(({ file }) => file);

    expect(offenders).toEqual([]);
  });

  it('only labels the codes of the standards with acronyms', () => {
    const acronyms = sources().flatMap(({ file, text }) =>
      [...text.matchAll(/abbreviation:\s*'([^']+)'/g)].map((match) => `${file}:${match[1]}`),
    );

    expect(acronyms.map((entry) => entry.split(':')[1]).sort()).toEqual([
      'AIC',
      'CPV',
      'DM',
      'GTIN',
    ]);
  });
});

/** Keys written in full in the code. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const { text } of [...sources(), ...outsideSources()]) {
    for (const match of text.matchAll(
      /'((?:PA(?:\.[A-Za-z0-9_]+)+|NAV\.PA_NSO_ORDERS|PAGE_TITLE\.PA_NSO_ORDERS))'/g,
    )) {
      keys.add(match[1]);
    }
    for (const match of text.matchAll(
      /"((?:PA(?:\.[A-Za-z0-9_]+)+|NAV\.PA_NSO_ORDERS|PAGE_TITLE\.PA_NSO_ORDERS))"/g,
    )) {
      keys.add(match[1]);
    }
  }
  return [...keys];
}

/** Families the code completes with a value at runtime (`'PA.NSO.STATUS.' + status`). */
function familyPrefixes(): string[] {
  const prefixes = new Set<string>();
  for (const { text } of [...sources(), ...outsideSources()]) {
    for (const match of text.matchAll(/'(PA(?:\.[A-Za-z0-9_]+)*\.)'/g)) {
      prefixes.add(match[1]);
    }
  }
  return [...prefixes];
}

describe('public administration dictionary keys', () => {
  it('uses keys of the PA group only', () => {
    expect(literalKeys().length).toBeGreaterThan(40);
    expect(literalKeys().every((key) => /^(PA\.|NAV\.PA_|PAGE_TITLE\.PA_)/.test(key))).toBe(true);
  });

  it.skipIf(!hasSeededDictionaries)(
    'finds every key it uses in the seeded dictionaries of the four languages',
    () => {
      const missing: string[] = [];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        for (const key of literalKeys()) {
          if (!(key in dictionary)) {
            missing.push(`${language}:${key}`);
          }
        }
        for (const prefix of familyPrefixes()) {
          if (!Object.keys(dictionary).some((key) => key.startsWith(prefix))) {
            missing.push(`${language}:${prefix}*`);
          }
        }
      }

      expect(missing).toEqual([]);
    },
  );
});

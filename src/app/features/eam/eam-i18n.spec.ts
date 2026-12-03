import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EAM_CALENDAR_KINDS } from './eam.models';

/**
 * The texts of the EAM screens live only in the API: `EAM.UI.*`, `NAV.EAM*` and `PAGE_TITLE.EAM*` are seeded from
 * `EamUiTranslations` (web-api) and served by `GET /eam/dictionary` (the menu keys by the platform dictionary). The enumeration
 * labels, ISO 14224 codes and checklist templates come from `GET /eam/catalogs`. This spec checks every key written in the
 * sources against that file; without the sibling web-api project (or the API_ROOT folder) the checks on it are skipped.
 */
const API_ROOT = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
const TRANSLATIONS = join(API_ROOT, 'database', 'seeders', 'Translations', 'EamUiTranslations.php');
const hasTranslations = existsSync(TRANSLATIONS);

const LANGUAGES = ['it', 'en', 'de', 'fr'] as const;

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'EAM.UI.cal_kind_',
  'EAM.UI.finding_',
  'EAM.UI.juris_note_',
  'EAM.UI.juris_title_',
  'EAM.UI.reorder_',
  'EAM.UI.schedule_',
  'EAM.UI.via_',
];

function sources(): string[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => readFileSync(join(__dirname, file), 'utf8'));
}

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const source of sources()) {
    for (const match of source.matchAll(/EAM\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.EAM[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const values = (prefix: string, list: readonly string[]): string[] =>
    list.map((value) => `${prefix}${value}`);

  return [
    ...values('EAM.UI.cal_kind_', EAM_CALENDAR_KINDS),
    ...values('EAM.UI.via_', ['qr', 'terminal', 'api', 'manual', 'plan']),
    ...values('EAM.UI.juris_note_', ['CH_SUVA', 'IT_DLGS81']),
    ...values('EAM.UI.juris_title_', ['CH_SUVA', 'IT_DLGS81']),
    ...values('EAM.UI.reorder_', ['reorder_needed', 'ordered']),
    ...values('EAM.UI.schedule_', ['overdue', 'due_soon', 'ok']),
    'EAM.UI.finding_missing_appraisal',
    'NAV.EAM',
    'NAV.EAM_DASHBOARD',
    'NAV.EAM_ASSETS',
    'NAV.EAM_PLANS',
    'NAV.EAM_WORK_ORDERS',
    'NAV.EAM_CALENDAR',
    'NAV.EAM_SPARES',
    'NAV.EAM_SAFETY_REGISTER',
    'PAGE_TITLE.EAM_DASHBOARD',
    'PAGE_TITLE.EAM_ASSETS',
    'PAGE_TITLE.EAM_PLANS',
    'PAGE_TITLE.EAM_WORK_ORDERS',
    'PAGE_TITLE.EAM_CALENDAR',
    'PAGE_TITLE.EAM_SPARES',
    'PAGE_TITLE.EAM_SAFETY_REGISTER',
  ];
}

type Definitions = Record<string, string[]>;

/** The `'KEY' => ['it', 'en', 'de', 'fr']` lines of the PHP file (single quoted strings, `\'` escaped). */
function definitions(): Definitions {
  const text = readFileSync(TRANSLATIONS, 'utf8');
  const string = "'((?:[^'\\\\]|\\\\.)*)'";
  const entry = new RegExp(
    `'([A-Za-z0-9_.]+)'\\s*=>\\s*\\[\\s*${string}\\s*,\\s*${string}\\s*,\\s*${string}\\s*,\\s*${string}\\s*,?\\s*\\]`,
    'g',
  );
  const result: Definitions = {};

  for (const match of text.matchAll(entry)) {
    result[match[1] as string] = match.slice(2, 6).map((value) => value.replace(/\\'/g, "'"));
  }

  return result;
}

describe('eam translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('EAM.UI.report_breakdown');
    expect(literalKeys()).toContain('PAGE_TITLE.EAM_SAFETY_REGISTER');
    expect(literalKeys().length).toBeGreaterThan(150);
  });

  it('never falls back to a text written in the sources', () => {
    for (const source of sources()) {
      expect(source).not.toMatch(/translateOr\(/);
    }
  });

  it('does not use the keys the API owns (errors, messages, enumerations, ISO 14224 codes, templates, registers)', () => {
    for (const source of sources()) {
      expect(source).not.toMatch(/'EAM\.(ERR|MSG|ENUM|FC|TPL|REG|NOTIFY)\./);
    }
  });

  it.skipIf(!hasTranslations)(
    'defines every key of the sources in it, en, de and fr with a non-empty text',
    () => {
      const defined = definitions();
      const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

      expect(Object.keys(defined).length).toBeGreaterThan(150);

      for (const [index, language] of LANGUAGES.entries()) {
        const missing = keys.filter((key) => (defined[key]?.[index] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );

  it.skipIf(!hasTranslations)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const [key, texts] of Object.entries(definitions())) {
      const variants = new Set(texts.map(placeholders));

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });

  it.skipIf(!hasTranslations)(
    'keeps to its own namespaces and leaves the API-owned keys alone',
    () => {
      for (const key of Object.keys(definitions())) {
        expect(key, key).toMatch(/^(EAM\.UI\.|NAV\.EAM|PAGE_TITLE\.EAM)/);
      }
    },
  );

  it.skipIf(!hasTranslations)('has no key that nothing uses', () => {
    const used = new Set([...literalKeys(), ...derivedKeys()]);
    const unused = Object.keys(definitions()).filter((key) => !used.has(key));

    expect(unused, `unused: ${unused.join(', ')}`).toEqual([]);
  });

  it.skipIf(!hasTranslations)(
    'translates the Italian wording of the breakdown quick action',
    () => {
      expect(definitions()['EAM.UI.report_breakdown']?.[0]).toBe('Segnala Guasto Bordo Linea');
    },
  );
});

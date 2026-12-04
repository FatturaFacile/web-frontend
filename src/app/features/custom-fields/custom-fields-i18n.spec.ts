import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CF_ENTITIES, CF_FIELD_TYPES, CF_OPERATORS } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Keys the code completes with a value: the full keys are listed by derivedKeys(). */
const DYNAMIC_SUFFIX = /_$|\.$/;

const BLOCKS = [
  'company_header',
  'customer_details',
  'document_meta',
  'line_items',
  'totals',
  'vat_summary',
  'pension_withholding',
  'bank_details',
  'swiss_qr_bill',
  'rich_text',
  'custom_html',
  'divider',
  'spacer',
  'footer',
];
const FORMULA_ERRORS = [
  'empty',
  'too_long',
  'bad_number',
  'unterminated_string',
  'unexpected_character',
  'unexpected_token',
  'unexpected_end',
  'unknown_function',
  'missing_parenthesis',
  'too_deep',
  'bad_arguments',
  'bad_node',
  'bad_operator',
  'self_reference',
  'unknown_variable',
  'cycle',
];
const META = ['number', 'date', 'due_date', 'valid_until', 'reference'];
const COLUMNS = [
  'description',
  'quantity',
  'unit_price',
  'discount_percentage',
  'tax_rate',
  'line_total',
];
const TOTALS = [
  'net',
  'fund',
  'tax',
  'gross',
  'rounding',
  'stamp_duty',
  'withholding_tax',
  'enasarco',
  'split_payment',
  'due',
  'paid',
  'balance',
];

const FEATURE_FILES = [
  join(__dirname),
  join(__dirname, '..', 'crm', 'clients'),
  join(__dirname, '..', 'sales'),
];

function sources(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sources(path));
    } else if (/\.(ts|html)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) {
      files.push(path);
    }
  }
  return files;
}

/** Keys written in full in the sources of the feature and of the screens that embed it. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const directory of FEATURE_FILES) {
    for (const file of sources(directory)) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/CUSTOM_FIELDS\.[A-Z]+\.[A-Za-z0-9_.]*[A-Za-z0-9_.]/g)) {
        keys.add(match[0]);
      }
      for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.CUSTOM_FIELDS[A-Z_]*/g)) {
        keys.add(match[0]);
      }
    }
  }
  return [...keys].filter((key) => !DYNAMIC_SUFFIX.test(key));
}

function derivedKeys(): string[] {
  const group = (name: string, values: readonly string[]): string[] =>
    values.map((value) => `CUSTOM_FIELDS.${name}.${value}`);
  return [
    ...group('ENTITY', [...CF_ENTITIES, 'user']),
    ...group('TYPE', CF_FIELD_TYPES),
    ...group('OP', [...CF_OPERATORS, 'like']),
    ...group('DOC', ['invoice', 'quote', 'delivery_note']),
    ...group('BLOCK', BLOCKS),
    ...group('COMBINATOR', ['and', 'or']),
    ...group(
      'ERR',
      FORMULA_ERRORS.map((code) => `formula_${code}`),
    ),
    ...group(
      'LBL',
      META.map((field) => `meta_${field}`),
    ),
    ...group(
      'LBL',
      COLUMNS.map((column) => `col_${column}`),
    ),
    ...group(
      'LBL',
      TOTALS.map((row) => `total_${row}`),
    ),
    ...group('UI', [
      'import_created',
      'import_skipped',
      'import_replaced',
      'default_tab',
      'default_section',
    ]),
    'NAV.CUSTOM_FIELDS',
    'NAV.CUSTOM_FIELDS_BUILDER',
    'NAV.CUSTOM_FIELDS_TEMPLATES',
    'NAV.CUSTOM_FIELDS_DESIGNER',
    'PAGE_TITLE.CUSTOM_FIELDS_BUILDER',
    'PAGE_TITLE.CUSTOM_FIELDS_TEMPLATES',
    'PAGE_TITLE.CUSTOM_FIELDS_DESIGNER',
  ];
}

describe('custom fields translations', () => {
  it('finds the keys of the feature', () => {
    const keys = literalKeys();

    expect(keys).toContain('CUSTOM_FIELDS.UI.builder_title');
    expect(keys).toContain('CUSTOM_FIELDS.UI.record_tab_title');
    expect(keys).toContain('PAGE_TITLE.CUSTOM_FIELDS_DESIGNER');
    expect(keys.length).toBeGreaterThan(100);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of sources(__dirname)) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/translateOr\(/);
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

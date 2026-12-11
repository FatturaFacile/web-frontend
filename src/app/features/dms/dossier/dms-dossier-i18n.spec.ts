import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasSeededDictionaries, SEEDED_LANGUAGES, seededDictionaries } from '../../../../testing/seeded-dictionaries';
import {
  DMS_DOCUMENT_CATEGORIES,
  DMS_DOSSIER_ENTITY_TYPES,
  DMS_OCR_STATUSES,
  DMS_SIGNATURE_STATES,
  DMS_SOURCES,
  DMS_UPLOAD_STATUSES,
} from './dms-dossier.util';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'dmsDossier.category',
  'dmsDossier.entity',
  'dmsDossier.field',
  'dmsDossier.ocr',
  'dmsDossier.signature',
  'dmsDossier.snippet',
  'dmsDossier.source',
  'dmsDossier.upload.status',
];

/** The columns of a version comparison, translated as `dmsDossier.field.<name>`. */
const COMPARED_FIELDS = ['original_name', 'mime_type', 'size', 'sha256', 'uploaded_by'];

/** Keys written in full in the sources of the dossier feature (components and utilities, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/dmsDossier\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) => list.map((value) => `dmsDossier.${group}.${value}`);

  return [
    ...values('category', DMS_DOCUMENT_CATEGORIES),
    ...values('entity', DMS_DOSSIER_ENTITY_TYPES),
    ...values('field', COMPARED_FIELDS),
    ...values('ocr', DMS_OCR_STATUSES),
    ...values('signature', DMS_SIGNATURE_STATES),
    ...values('source', DMS_SOURCES),
    ...values('upload.status', [...DMS_UPLOAD_STATUSES, 'queued']),
    ...values('snippet', ['ocr', 'title', 'description', 'metadata']),
    'NAV.DMS_EXPLORER',
    'PAGE_TITLE.DMS_EXPLORER',
  ];
}

describe('digital dossier translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(50);
    expect(derivedKeys().length).toBeGreaterThan(60);
  });

  it('keeps every text in the API: the feature ships no copy of its own', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts')) {
        continue;
      }
      const source = readFileSync(join(__dirname, file), 'utf8');
      // No literal sentence inside a template: every text goes through the translate pipe or the I18nService.
      const templateText = [...source.matchAll(/>\s*([A-Z][a-z]+(?: [a-z]+){2,})\s*</g)].map((match) => match[1]);
      expect(templateText, file).toEqual([]);
    }
  });

  it.skipIf(!hasSeededDictionaries).each(SEEDED_LANGUAGES)('has every key of the feature seeded in %s', (language) => {
    const dictionary = seededDictionaries[language] ?? {};
    const missing = [...new Set([...literalKeys(), ...derivedKeys()])].filter((key) => !(key in dictionary));

    expect(missing).toEqual([]);
  });

  it.skipIf(!hasSeededDictionaries).each(SEEDED_LANGUAGES)('seeds a non-empty text for each key in %s', (language) => {
    const dictionary = seededDictionaries[language] ?? {};
    const empty = [...new Set([...literalKeys(), ...derivedKeys()])].filter((key) => (dictionary[key] ?? '').trim() === '');

    expect(empty).toEqual([]);
  });
});

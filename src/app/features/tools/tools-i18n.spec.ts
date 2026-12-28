import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEEDED_LANGUAGES, seededTuple } from '../../../testing/seeded-dictionaries';

/** The files of the shared foundation of the tools: every key they spell out must be seeded by the API. */
const SOURCES = [
  '../../shared/components/export-buttons/export-buttons.component.ts',
  '../../shared/components/file-dropzone/file-dropzone.component.ts',
  '../../shared/components/pdf-preview/pdf-preview.component.ts',
  '../../shared/components/qr-code/qr-code.component.ts',
  './drafts/tool-drafts.store.ts',
  './tools.routes.ts',
];

const keys = [
  ...new Set(
    SOURCES.flatMap((source) =>
      [
        ...readFileSync(resolve(__dirname, source), 'utf8').matchAll(
          /'((?:TOOLS\.COMMON|NAV\.TOOL)[A-Z_.]*)'/g,
        ),
      ].map((match) => match[1]),
    ),
  ),
];

describe('tools translations', () => {
  it('finds the keys of the foundation', () => {
    expect(keys).toContain('TOOLS.COMMON.DRAFT_CONFLICT');
    expect(keys).toContain('NAV.TOOL_TELEWORK');
    expect(keys.length).toBeGreaterThan(40);
  });

  it.each(keys)('%s is seeded in every language', (key) => {
    const texts = seededTuple(key);

    expect(texts).toHaveLength(SEEDED_LANGUAGES.length);
    expect(texts.filter((text) => text.trim() === '')).toEqual([]);
  });
});

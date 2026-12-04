import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADR_CHANNELS,
  ADR_DELIVERY_STATUSES,
  ADR_GHS_PICTOGRAMS,
  ADR_LANGUAGES,
  ADR_SDS_STATUSES,
  ADR_SDS_TRIGGERS,
  ADR_SIGNAL_WORDS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (specs and test builders carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys the code builds from a value of an enumeration. */
function derivedKeys(): string[] {
  return [
    ...ADR_CHANNELS.map((value) => `ADR.V.CHANNEL.${value}`),
    ...ADR_DELIVERY_STATUSES.map((value) => `ADR.V.DELIVERY_STATUS.${value}`),
    ...ADR_LANGUAGES.map((value) => `ADR.V.LANGUAGE.${value}`),
    ...ADR_LANGUAGES.map((value) => `ADR.UI.f_name_${value}`),
    ...ADR_LANGUAGES.map((value) => `ADR.UI.tech_name_${value}`),
    ...ADR_SDS_STATUSES.map((value) => `ADR.V.SDS_STATUS.${value}`),
    ...ADR_SDS_TRIGGERS.map((value) => `ADR.V.TRIGGER.${value}`),
    ...ADR_SIGNAL_WORDS.map((value) => `ADR.V.SIGNAL_WORD.${value}`),
    ...ADR_GHS_PICTOGRAMS.map((value) => `ADR.GHS.${value}`),
  ];
}

/** Keys written in full; a key followed by `_`, `.` or `' +` starts a family and is skipped. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const { text } of sources()) {
    for (const match of text.matchAll(/ADR\.[A-Za-z0-9_.]*[A-Za-z0-9](?![A-Za-z0-9_.]|'\s*\+)/g)) {
      keys.add(match[0]);
    }
  }
  return [...keys].filter((key) => !key.startsWith('ADR.H.') && !key.startsWith('ADR.P.'));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('dangerous goods translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(80);
    expect(requiredKeys()).toContain('ADR.UI.catalog_title');
    expect(requiredKeys()).toContain('ADR.V.LANGUAGE.de');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

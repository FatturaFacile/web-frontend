import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const SEEDED_LANGUAGES = ['it', 'en', 'de', 'fr'] as const;
export type SeededLanguage = (typeof SEEDED_LANGUAGES)[number];
export type SeededDictionary = Record<string, string>;

/**
 * The folder with the dictionaries exported by the API (`web-api/docs/i18n/{it,en,de,fr}.json`, flat key -> text, sorted keys).
 * The sibling `web-api` project is used unless the I18N_DICTIONARIES_DIR environment variable names another folder.
 */
export const DICTIONARIES_DIR =
  process.env['I18N_DICTIONARIES_DIR'] ?? resolve(process.cwd(), '..', 'web-api', 'docs', 'i18n');

function readDictionary(language: SeededLanguage): SeededDictionary {
  const file = resolve(DICTIONARIES_DIR, `${language}.json`);
  if (!existsSync(file)) {
    throw new Error(
      `The "${language}" dictionary is missing: ${file} does not exist. The UI strings are owned by the .NET API and exported to ` +
        `web-api/docs/i18n/{it,en,de,fr}.json (Release build of FatturaFacile.Api). Check out web-api next to this project or ` +
        'point I18N_DICTIONARIES_DIR at a folder holding the four files.',
    );
  }

  return JSON.parse(readFileSync(file, 'utf8')) as SeededDictionary;
}

/**
 * The UI strings live only in the API (the dictionaries seeded by .NET); the frontend ships no copy. The specs that check keys
 * against them read the exported files. A missing file fails the spec loudly: nothing is skipped.
 */
export const seededDictionaries: Record<SeededLanguage, SeededDictionary> = {
  it: readDictionary('it'),
  en: readDictionary('en'),
  de: readDictionary('de'),
  fr: readDictionary('fr'),
};

/** One key in the four languages, in the order of {@link SEEDED_LANGUAGES}: it, en, de, fr (a missing key reads as an empty text). */
export type SeededTuple = readonly [string, string, string, string];

/** The texts of a key in it, en, de and fr; `''` where the language has no text for it. */
export function seededTuple(key: string): SeededTuple {
  return [
    seededDictionaries.it[key] ?? '',
    seededDictionaries.en[key] ?? '',
    seededDictionaries.de[key] ?? '',
    seededDictionaries.fr[key] ?? '',
  ];
}

/**
 * Every key that starts with a prefix (for example `ATTENDANCE.`), with its texts in it, en, de and fr. The keys come from the
 * union of the four dictionaries, so a key present in one language only shows up with empty texts in the others.
 */
export function seededEntries(prefix: string): Map<string, SeededTuple> {
  const keys = new Set<string>();
  for (const language of SEEDED_LANGUAGES) {
    for (const key of Object.keys(seededDictionaries[language])) {
      if (key.startsWith(prefix)) {
        keys.add(key);
      }
    }
  }

  return new Map([...keys].sort().map((key) => [key, seededTuple(key)] as const));
}

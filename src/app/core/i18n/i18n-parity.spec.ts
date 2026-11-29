import { describe, expect, it } from 'vitest';
import { hasSeededDictionaries, seededDictionaries } from '../../../testing/seeded-dictionaries';

type Language = 'it' | 'en' | 'de' | 'fr';

/** The dictionaries live in the API seeders; the specs below are skipped when the API project is not available. */
const dictionaries = seededDictionaries as Record<Language, Record<string, string>>;

/** Words that are spelled the same in English and French (loan words and cognates). */
const SAME_IN_FRENCH = new Set(['NAV.DOCS']);

/**
 * Placeholders such as `{number}` must survive the translation. For an ICU argument such as
 * `{days, plural, one {# day} other {# days}}` only the argument name counts: the branch texts are translated.
 */
const placeholders = (text: string): string[] => {
  const names: string[] = [];
  let depth = 0;
  let start = -1;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '{') {
      if (depth === 0) {
        start = index + 1;
      }
      depth++;
    } else if (text[index] === '}' && depth > 0) {
      depth--;
      if (depth === 0) {
        const name = /^\w+/.exec(text.slice(start, index));
        if (name) {
          names.push(`{${name[0]}}`);
        }
      }
    }
  }
  return names.sort();
};

describe.skipIf(!hasSeededDictionaries)('translation dictionaries', () => {
  it('Italian and English carry the same keys', () => {
    const it = Object.keys(dictionaries.it);
    const en = Object.keys(dictionaries.en);
    expect(it.filter((key) => !(key in dictionaries.en))).toEqual([]);
    expect(en.filter((key) => !(key in dictionaries.it))).toEqual([]);
  });

  for (const lang of ['de', 'fr'] as const) {
    it(`${lang} lacks no key that Italian or English have`, () => {
      const reference = new Set([...Object.keys(dictionaries.it), ...Object.keys(dictionaries.en)]);
      const missing = [...reference].filter((key) => !(key in dictionaries[lang]));
      expect(missing).toEqual([]);
    });

    it(`${lang} has no key that Italian and English lack`, () => {
      const extra = Object.keys(dictionaries[lang]).filter(
        (key) => !(key in dictionaries.it) && !(key in dictionaries.en),
      );
      expect(extra).toEqual([]);
    });

    it(`${lang} keeps the placeholders of the English text`, () => {
      const broken = Object.keys(dictionaries.en).filter(
        (key) =>
          key in dictionaries[lang] &&
          placeholders(dictionaries.en[key]).join() !== placeholders(dictionaries[lang][key]).join(),
      );
      expect(broken).toEqual([]);
    });

    it(`${lang} is translated, not copied from English, for the keys added by the ERP pages`, () => {
      const untouched = Object.keys(dictionaries.en).filter(
        (key) =>
          /^(NAV\.(SECTION_EXTENSIONS|TOOLS|MODULES|SECTORS|ADVANCED|DOCS|TOOL_|MOD_|SECTOR_|ADV_|DOC_)|PLACEHOLDER\.|TOOLS\.)/.test(key) &&
          dictionaries[lang][key] === dictionaries.en[key] &&
          !(lang === 'fr' && SAME_IN_FRENCH.has(key)) &&
          dictionaries.en[key].length > 12,
      );
      expect(untouched).toEqual([]);
    });
  }
});

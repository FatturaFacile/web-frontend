import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join(
  'database',
  'seeders',
  'Translations',
  'PackagingComplianceUiFrontendTranslations.php',
);

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys the code completes with a value at runtime (`PKG.UI.export_` + format). */
const FAMILY_PREFIXES = ['PKG.UI.export_'];
const EXPORT_KEYS = ['csv', 'pdf', 'xml'].map((format) => `PKG.UI.export_${format}`);

/** Interface keys written in full in the sources and the menu. */
function interfaceKeys(): string[] {
  const keys = new Set<string>(EXPORT_KEYS);
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../crm/clients/customer-360.component.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../product-catalog/product-editor.component.ts'), 'utf8'),
    readFileSync(
      resolve(__dirname, '../sales/components/invoices/invoice-detail-modal.component.ts'),
      'utf8',
    ),
  ];
  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/PKG\.UI\.[A-Za-z_0-9]+/g)) {
      if (!FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.PACKAGING[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }
  return [...keys];
}

describe('packaging translations', () => {
  it('finds the keys of the feature', () => {
    const keys = interfaceKeys();
    expect(keys.length).toBeGreaterThan(100);
    expect(keys).toContain('NAV.PACKAGING');
    expect(keys).toContain('PAGE_TITLE.PACKAGING_DECLARATIONS');
    expect(keys).toContain('PKG.UI.reconcile_all');
    expect(keys).toContain('PKG.UI.export_pdf');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('builds the enumeration labels from the values of the API under PKG.V and never spells one out', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/'PKG\.V\.[A-Z_]+\.[A-Z0-9_]+'/);
      expect(text, file).not.toMatch(/'PKG\.(MSG|ERR)\./);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = interfaceKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the seeder file',
    () => {
      const entries = new Map<string, string[]>();
      const text = readFileSync(seederPath, 'utf8');
      for (const match of text.matchAll(/^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/gm)) {
        entries.set(
          match[1],
          [...match[2].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((part) => part[1]),
        );
      }

      const incomplete = [...entries.entries()].filter(
        ([, texts]) => texts.length !== 4 || texts.some((value) => value.trim() === ''),
      );
      expect(incomplete.map(([key]) => key)).toEqual([]);
      const missing = interfaceKeys().filter(
        (key) => !entries.has(key) && !text.includes(`'${key}' =>`),
      );
      expect(missing).toEqual([]);
    },
  );
});

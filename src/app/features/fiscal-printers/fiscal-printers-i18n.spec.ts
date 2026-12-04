import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FP_CLOSURE_STATUSES,
  FP_COUNTRIES,
  FP_DEVICE_STATUSES,
  FP_DOCUMENT_TYPES,
  FP_DRIVER_PROTOCOLS,
  FP_TERMINAL_PROVIDERS,
  FP_TERMINAL_STATUSES,
  FP_TRANSMISSION_STATUSES,
  FP_VAT_DEPARTMENT_KEYS,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join(
  'database',
  'seeders',
  'Translations',
  'FiscalPrintersUiFrontendTranslations.php',
);

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = ['FISCAL_PRINTERS.V', 'FISCAL_PRINTERS.V.format_', 'FISCAL_PRINTERS.VAT'];

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/FISCAL_PRINTERS(?:\.[A-Za-z0-9_]+)+/g)) {
      if (!FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.FISCAL_PRINTERS[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value: enumerations, transports, payload formats and VAT departments. */
function derivedKeys(): string[] {
  const values: readonly string[] = [
    ...FP_COUNTRIES,
    ...FP_DRIVER_PROTOCOLS,
    ...FP_DEVICE_STATUSES,
    ...FP_DOCUMENT_TYPES,
    ...FP_TRANSMISSION_STATUSES,
    ...FP_CLOSURE_STATUSES,
    ...FP_TERMINAL_PROVIDERS,
    ...FP_TERMINAL_STATUSES,
    'network',
    'bridge',
    'simulated',
  ];

  return [
    ...[...new Set(values)].map((value) => `FISCAL_PRINTERS.V.${value}`),
    ...['xml', 'json', 'escpos_base64'].map((format) => `FISCAL_PRINTERS.V.format_${format}`),
    ...FP_VAT_DEPARTMENT_KEYS.map((key) => `FISCAL_PRINTERS.VAT.${key}`),
  ];
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('fiscal printers translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(150);
    expect(interfaceKeys()).toContain('NAV.FISCAL_PRINTERS');
    expect(interfaceKeys()).toContain('PAGE_TITLE.FISCAL_PRINTERS_CLOSURES');
    expect(interfaceKeys()).toContain('FISCAL_PRINTERS.ERR.uid_invalid');
    expect(interfaceKeys()).toContain('FISCAL_PRINTERS.V.AwaitingCustomer');
    expect(interfaceKeys()).toContain('FISCAL_PRINTERS.VAT.N6');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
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
    'has all four locales for every key in the fiscal printers seeder file',
    () => {
      const entries = new Map<string, string[]>();
      for (const line of readFileSync(seederPath, 'utf8').split(/\r?\n/)) {
        const match = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(line);
        if (match) {
          entries.set(
            match[1],
            match[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
          );
        }
      }

      const incomplete = [...entries]
        .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
        .map(([key]) => key);
      const missing = interfaceKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MSP_ENUMS, MSP_ERROR_CODES } from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'MspUiFrontendTranslations.php');
const APP = resolve(__dirname, '..', '..');

/** Files of the feature, the portal pages and the shell that carry dictionary keys (the specs and the testing helper do not). */
function sources(): { file: string; text: string }[] {
  const folders = [__dirname, join(__dirname, 'components')];
  const files = folders.flatMap((folder) =>
    readdirSync(folder)
      .filter(
        (file) =>
          file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
      )
      .map((file) => join(folder, file)),
  );
  const portal = join(APP, 'features', 'portal', 'area');
  files.push(
    ...readdirSync(portal)
      .filter((file) => /^portal-msp-.*\.ts$/.test(file) && !file.endsWith('.spec.ts'))
      .map((file) => join(portal, file)),
    join(portal, 'portal-shell.component.ts'),
    join(APP, 'layout', 'sidebar', 'menu-sections.ts'),
    join(APP, 'app.routes.ts'),
  );

  return files.map((file) => ({ file, text: readFileSync(file, 'utf8') }));
}

/** Keys written in full in the sources (a key that is the start of a family is completed by a value at runtime). */
function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const { text } of sources()) {
    for (const match of text.matchAll(/MSP\.(?:UI|PORTAL)\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.MSP[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys that only start a family: they are completed by a value at runtime and are not entries of the dictionary. */
const FAMILY_PREFIXES = [
  'MSP.UI.weekday',
  'MSP.UI.simulator.step',
  'MSP.UI.sla.pause',
  'MSP.UI.reconciliation.fix',
];

/** Keys the code builds from a value of the feature. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `MSP.UI.${group}.${value}`);
  const enums = Object.entries(MSP_ENUMS).flatMap(([name, list]) =>
    list.map((value) => `MSP.V.${name}.${value}`),
  );

  return [
    ...values('weekday', ['1', '2', '3', '4', '5', '6', '7']),
    ...values('simulator.step', ['raw', 'rounded', 'multiplier', 'deducted', 'balance']),
    ...values('sla.pause', ['pending_customer', 'waiting_third_party', 'on_hold']),
    ...values('reconciliation.fix', ['add_seats', 'create_subscription', 'dismiss']),
    ...enums,
    ...MSP_ERROR_CODES.map((code) => `MSP.ERR.${code}`),
  ];
}

function requiredKeys(): string[] {
  return [
    ...new Set([
      ...literalKeys().filter((key) => !FAMILY_PREFIXES.includes(key)),
      ...derivedKeys(),
    ]),
  ];
}

describe('msp translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(450);
    expect(requiredKeys()).toContain('NAV.MSP');
    expect(requiredKeys()).toContain('PAGE_TITLE.MSP_RECONCILIATION');
    expect(requiredKeys()).toContain('MSP.V.finding_flag.unbilled_seats');
    expect(requiredKeys()).toContain('MSP.ERR.balance_insufficient');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('only builds enumeration keys from the enumerations of the API', () => {
    for (const { file, text } of sources()) {
      for (const match of text.matchAll(/MSP\.V\.([a-z_]+)\./g)) {
        expect(Object.keys(MSP_ENUMS), `${file}: ${match[0]}`).toContain(match[1]);
      }
    }
  });

  it('only uses the namespaces the feature owns', () => {
    for (const key of requiredKeys()) {
      expect(key, key).toMatch(/^(MSP\.(UI|PORTAL|V|ERR)\.|NAV\.MSP|PAGE_TITLE\.MSP)/);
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

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the msp seeder file',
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
      const missing = requiredKeys().filter((key) => !entries.has(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
    },
  );
});

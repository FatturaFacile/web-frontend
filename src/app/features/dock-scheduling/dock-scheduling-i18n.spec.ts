import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOCK_APPOINTMENT_STATUSES,
  DOCK_CALL_CHANNELS,
  DOCK_DIRECTIONS,
  DOCK_DRIVER_LANGUAGES,
  DOCK_EQUIPMENT,
  DOCK_LIABILITIES,
  DOCK_MILESTONES,
  DOCK_REFERENCE_TYPES,
  DOCK_SEVERITIES,
  DOCK_TYPES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { KIOSK_ERROR_CODES, PPE_ITEMS, SAFETY_RULE_KEYS } from './public/dock-kiosk.logic';
import { WEEKDAY_KEYS } from './dock-scheduling.util';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'DOCK_SCHEDULING.UI.',
  'DOCK_SCHEDULING.UI.CHANNEL.',
  'DOCK_SCHEDULING.UI.DIRECTION.',
  'DOCK_SCHEDULING.UI.DOCK_TYPE.',
  'DOCK_SCHEDULING.UI.EQUIPMENT.',
  'DOCK_SCHEDULING.UI.LANGUAGE.',
  'DOCK_SCHEDULING.UI.LIABILITY.',
  'DOCK_SCHEDULING.UI.MILESTONE.',
  'DOCK_SCHEDULING.UI.REFERENCE_TYPE.',
  'DOCK_SCHEDULING.UI.SEVERITY.',
  'DOCK_SCHEDULING.UI.STATUS.',
  'DOCK_SCHEDULING.UI.WEEKDAY.',
  'DOCK_SCHEDULING.PORTAL.ERR.',
  'DOCK_SCHEDULING.PORTAL.LANG.',
  'DOCK_SCHEDULING.KIOSK.ERR.',
  'DOCK_SCHEDULING.KIOSK.LANG.',
  'DOCK_SCHEDULING.KIOSK.SAFETY_RULE_',
];

const PUBLIC_LANGUAGES = ['it', 'en', 'de', 'fr', 'pl', 'ro'] as const;

/** Every source file of the feature (code and templates, not the specs or the testing helpers). */
function sources(dir = __dirname): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sources(path);
    }
    const isSource = entry.endsWith('.ts') || entry.endsWith('.html');
    return isSource && !entry.endsWith('.spec.ts') && !entry.endsWith('.testing.ts') ? [path] : [];
  });
}

/** Keys written in full in the sources, plus the navigation and page title keys of the module in the app routes and menu. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const files = [
    ...sources(),
    resolve(__dirname, '..', '..', 'app.routes.ts'),
    resolve(__dirname, '..', '..', 'layout', 'sidebar', 'menu-sections.ts'),
  ];
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(
      /DOCK_SCHEDULING\.(?:UI|PORTAL|KIOSK)\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
    )) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.DOCK_[A-Z_]*[A-Z]/g)) {
      keys.add(match[0]);
    }
  }
  return [...keys].filter(
    (key) => !DYNAMIC_PREFIXES.some((prefix) => prefix.replace(/\.$/, '') === key),
  );
}

function values(group: string, list: readonly string[]): string[] {
  return list.map((value) => `${group}.${value}`);
}

/** Keys of the authenticated screens that the code builds from a value. */
function derivedUiKeys(): string[] {
  const ui = 'DOCK_SCHEDULING.UI';
  return [
    ...values(`${ui}.DOCK_TYPE`, DOCK_TYPES),
    ...values(`${ui}.EQUIPMENT`, DOCK_EQUIPMENT),
    ...values(`${ui}.DIRECTION`, DOCK_DIRECTIONS),
    ...values(`${ui}.STATUS`, DOCK_APPOINTMENT_STATUSES),
    ...values(`${ui}.REFERENCE_TYPE`, DOCK_REFERENCE_TYPES),
    ...values(`${ui}.LANGUAGE`, DOCK_DRIVER_LANGUAGES),
    ...values(`${ui}.LIABILITY`, DOCK_LIABILITIES),
    ...values(`${ui}.MILESTONE`, DOCK_MILESTONES),
    ...values(`${ui}.SEVERITY`, DOCK_SEVERITIES),
    ...values(`${ui}.CHANNEL`, DOCK_CALL_CHANNELS),
    ...values(`${ui}.WEEKDAY`, WEEKDAY_KEYS),
  ];
}

/** Keys of the public pages that the code builds from a value or an API code. */
function derivedPublicKeys(): string[] {
  const portal = 'DOCK_SCHEDULING.PORTAL';
  const kiosk = 'DOCK_SCHEDULING.KIOSK';
  return [
    ...values(`${portal}.ERR`, [
      'not_found',
      'expired',
      'slot_unavailable',
      'slot_unavailable_hint',
      'generic',
    ]),
    ...values(`${portal}.LANG`, DOCK_DRIVER_LANGUAGES),
    ...values(`${kiosk}.ERR`, [...KIOSK_ERROR_CODES, 'generic', 'camera']),
    ...values(`${kiosk}.LANG`, DOCK_DRIVER_LANGUAGES),
    ...SAFETY_RULE_KEYS,
    ...PPE_ITEMS.map((item) => item.key),
  ];
}

const isPublic = (key: string): boolean =>
  key.startsWith('DOCK_SCHEDULING.PORTAL.') || key.startsWith('DOCK_SCHEDULING.KIOSK.');

/** `'KEY' => ['it', 'en', ...]` entries of a seeder of the API, or `null` when the API project is not next to this one. */
function seederEntries(file: string): Record<string, string[]> | null {
  const root = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const path = join(root, 'database', 'seeders', 'Translations', file);
  if (!existsSync(path)) {
    return null;
  }
  const entries: Record<string, string[]> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*'([^']+)' => \[(.*)\],\s*$/.exec(line);
    if (match) {
      entries[match[1]] = [...match[2].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((text) => text[1]);
    }
  }
  return entries;
}

const publicEntries = seederEntries('DockSchedulingPublicTranslations.php');

describe('dock scheduling translations', () => {
  it('finds the keys of the feature', () => {
    const keys = literalKeys();

    expect(keys).toContain('DOCK_SCHEDULING.UI.estimate_formula');
    expect(keys).toContain('DOCK_SCHEDULING.KIOSK.SAFETY_TITLE');
    expect(keys).toContain('DOCK_SCHEDULING.PORTAL.PASS_TITLE');
    expect(keys).toContain('PAGE_TITLE.DOCK_YARD');
    expect(keys).toContain('NAV.DOCK_SCHEDULING');
    expect(keys.length).toBeGreaterThan(150);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/translateOr\(/);
    }
  });

  it('has the six safety rules and the three protective items in the kiosk', () => {
    expect(SAFETY_RULE_KEYS).toHaveLength(6);
    expect(PPE_ITEMS).toHaveLength(3);
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key of the authenticated screens in it, en, de and fr',
    () => {
      const keys = [
        ...new Set([...literalKeys().filter((key) => !isPublic(key)), ...derivedUiKeys()]),
      ];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );

  it.skipIf(!hasSeededDictionaries)(
    'uses the same placeholders in every language of the authenticated screens',
    () => {
      const placeholders = (text: string): string =>
        [...text.matchAll(/\{(\w+)\}/g)]
          .map((match) => match[1])
          .sort()
          .join(',');

      for (const key of [
        ...new Set([...literalKeys().filter((entry) => !isPublic(entry)), ...derivedUiKeys()]),
      ]) {
        const variants = new Set(
          SEEDED_LANGUAGES.map((language) =>
            placeholders(seededDictionaries[language]?.[key] ?? ''),
          ),
        );

        expect(variants.size, `${key} has different placeholders per language`).toBe(1);
      }
    },
  );

  it.skipIf(publicEntries === null)(
    'has every key of the portal and the kiosk in the six languages of the public seeder',
    () => {
      const keys = [...new Set([...literalKeys().filter(isPublic), ...derivedPublicKeys()])];

      for (const key of keys) {
        const texts = publicEntries?.[key];
        expect(texts, `${key} is missing in the public seeder`).toBeDefined();
        expect(texts, key).toHaveLength(PUBLIC_LANGUAGES.length);
        for (const text of texts ?? []) {
          expect(text.trim(), `${key} has an empty text`).not.toBe('');
        }
      }
    },
  );

  it.skipIf(publicEntries === null)(
    'keeps the placeholders of the public texts in every language',
    () => {
      const placeholders = (text: string): string =>
        [...text.matchAll(/\{(\w+)\}/g)]
          .map((match) => match[1])
          .sort()
          .join(',');

      for (const [key, texts] of Object.entries(publicEntries ?? {})) {
        expect(
          new Set(texts.map(placeholders)).size,
          `${key} has different placeholders per language`,
        ).toBe(1);
      }
    },
  );
});

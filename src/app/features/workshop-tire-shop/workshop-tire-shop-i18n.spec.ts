import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  WTS_ALERT_SEVERITIES,
  WTS_BAY_TYPES,
  WTS_CAMPAIGN_CHANNELS,
  WTS_CAMPAIGN_KINDS,
  WTS_COUNTRIES,
  WTS_DAMAGE_TYPES,
  WTS_DAMAGE_ZONES,
  WTS_DEPOSIT_STATUSES,
  WTS_DISPATCH_STATUSES,
  WTS_ERROR_CODES,
  WTS_INSPECTION_STATUSES,
  WTS_RIM_TYPES,
  WTS_SEASONS,
  WTS_SERVICE_ENTRY_TYPES,
  WTS_TIRE_CATEGORIES,
  WTS_VAT_REGIMES,
  WTS_VEHICLE_CLASSES,
  WTS_WHEELS,
  WTS_WORK_ORDER_STATUSES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { WTS_CONTRACT_KEYS } from './workshop-tire-shop.contract-keys.testing';
import { WORKSHOP_TIRE_SHOP_ROUTES } from './workshop-tire-shop.routes';

const PREFIX = 'workshopTireShop';

/** The sources of the feature that ship to the browser (no specs, no test helpers). */
function sources(): { file: string; source: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, source: readFileSync(join(__dirname, file), 'utf8') }));
}

/**
 * Keys written in the sources: in full (`'workshopTireShop.btn.save'`), after the key prefix constant (`T + '.btn.save'`, `${T}.btn.save`) and the
 * menu keys. A key that ends in a dot before a value (`T + '.enum.SEASON_TYPE.' + season`) is a family; the values are in `derivedKeys`.
 */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const { source } of sources()) {
    for (const match of source.matchAll(/workshopTireShop(\.[A-Za-z0-9_.]*[A-Za-z0-9_])/g)) {
      keys.add(`${PREFIX}${match[1]}`);
    }
    for (const match of source.matchAll(/\bT \+ '(\.[A-Za-z0-9_.]*[A-Za-z0-9_])/g)) {
      keys.add(`${PREFIX}${match[1]}`);
    }
    for (const match of source.matchAll(/\$\{T\}(\.[A-Za-z0-9_.]*[A-Za-z0-9_])/g)) {
      keys.add(`${PREFIX}${match[1]}`);
    }
    for (const match of source.matchAll(
      /(?:NAV|PAGE_TITLE)\.(?:WTS_[A-Z_]+|WORKSHOP_TIRE_SHOP)/g,
    )) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of an enumeration. */
function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) =>
    list.map((value) => `${PREFIX}.${group}.${value}`);

  return [
    ...values('enum.SEASON_TYPE', WTS_SEASONS),
    ...values('enum.RIM_TYPE', WTS_RIM_TYPES),
    ...values('enum.DEPOSIT_STATUS', WTS_DEPOSIT_STATUSES),
    ...values('enum.VEHICLE_CLASS', WTS_VEHICLE_CLASSES),
    ...values('enum.COUNTRY_CODE', WTS_COUNTRIES),
    ...values('enum.BAY_TYPE', WTS_BAY_TYPES),
    ...values('enum.WORK_ORDER_STATUS', WTS_WORK_ORDER_STATUSES),
    ...values('enum.CAMPAIGN_KIND', WTS_CAMPAIGN_KINDS),
    ...values('enum.CAMPAIGN_CHANNEL', WTS_CAMPAIGN_CHANNELS),
    ...values('enum.DISPATCH_STATUS', WTS_DISPATCH_STATUSES),
    ...values('enum.SERVICE_ENTRY_TYPE', WTS_SERVICE_ENTRY_TYPES),
    ...values('enum.TIRE_CATEGORY', WTS_TIRE_CATEGORIES),
    ...values('enum.ALERT_SEVERITY', WTS_ALERT_SEVERITIES),
    ...values('enum.VAT_REGIME', WTS_VAT_REGIMES),
    ...values('position', WTS_WHEELS),
    ...values('inspection.status', WTS_INSPECTION_STATUSES),
    ...values('typeApproval', ['empty', 'invalid_characters', 'too_short', 'too_long', 'no_digit']),
    ...values('rule', ['ch_mfk_5_3_2', 'ch_mfk_annual', 'it_revisione_4_2', 'it_revisione_annual']),
    ...values('damage', [...WTS_DAMAGE_ZONES, ...WTS_DAMAGE_TYPES]),
    ...values('warning', [
      'tread.below_legal_minimum',
      'tread.below_winter_recommended',
      'tire_readiness.not_prepared',
    ]),
    ...values('dashboard', [
      'vehicles',
      'inspectionsDue',
      'inspectionsOverdue',
      'deposits',
      'pickingQueue',
      'openOrders',
      'appointmentsToday',
      'toInvoice',
    ]),
    ...values('map', ['free', 'partial', 'full', 'locked']),
    ...values('error', WTS_ERROR_CODES),
    ...WORKSHOP_TIRE_SHOP_ROUTES.flatMap((route) =>
      route.data ? [route.data['breadcrumb'] as string, route.data['title'] as string] : [],
    ),
  ];
}

const CONTRACT = new Set(WTS_CONTRACT_KEYS);

/** A literal that only starts a family (`workshopTireShop.warning` + code) is completed by a value at runtime. */
function isFamily(key: string, known: readonly string[]): boolean {
  return known.some((candidate) => candidate.startsWith(`${key}.`));
}

describe('workshop tire shop translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(150);
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
    expect(WTS_CONTRACT_KEYS.length).toBeGreaterThan(400);
  });

  it('uses only keys that the API contract lists', () => {
    const unknown = literalKeys().filter(
      (key) => !CONTRACT.has(key) && !isFamily(key, WTS_CONTRACT_KEYS),
    );

    expect(unknown).toEqual([]);
  });

  it('derives only keys that the API contract lists', () => {
    expect(derivedKeys().filter((key) => !CONTRACT.has(key))).toEqual([]);
  });

  it('has a text for every error code of the API', () => {
    for (const code of WTS_ERROR_CODES) {
      expect(CONTRACT.has(`${PREFIX}.error.${code}`), code).toBe(true);
    }
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, source } of sources()) {
      expect(source, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('writes no text in a template: every label comes through the translate pipe', () => {
    for (const { file, source } of sources()) {
      for (const block of source.matchAll(/template: `([\s\S]*?)`,?\n\}\)/g)) {
        const markup = block[1]
          .replace(/\{\{[\s\S]*?\}\}/g, '')
          .replace(/&[a-z]+;/g, '')
          .replace(/@(?:if|for|else|switch|case|default|empty|let)\b[^{]*\{?/g, '');
        const texts = [...markup.matchAll(/>([^<>{}]*[A-Za-z]{3,}[^<>{}]*)</g)].map((match) =>
          match[1].trim(),
        );

        expect(texts, file).toEqual([]);
      }
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const families = Object.keys(dictionary);
      const complete = literalKeys().filter((key) => !isFamily(key, families));
      const missing = [...complete, ...derivedKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

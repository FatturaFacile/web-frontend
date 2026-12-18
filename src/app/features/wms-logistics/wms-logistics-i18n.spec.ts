import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SEEDED_LANGUAGES,
  seededDictionaries,
  seededEntries,
  type SeededTuple,
} from '../../../testing/seeded-dictionaries';

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: they are completed by a value at runtime. */
const FAMILY_PREFIXES = ['WMSLOG.UI.carton.reason', 'WMSLOG.UI.pallets.reason', 'WMSLOG.V'];

/** Keys the code builds from a value (the values of the enumerations are `WMSLOG.V.*`). */
function derivedKeys(): string[] {
  const family = (prefix: string, values: readonly string[]) =>
    values.map((value) => `${prefix}.${value}`);

  return [
    ...family('WMSLOG.UI.carton.reason', ['volume', 'weight', 'dimensions']),
    ...family('WMSLOG.UI.pallets.reason', ['dimensions', 'footprint', 'height', 'weight']),
    ...family('WMSLOG.V', [
      'active',
      'inactive',
      'noDimensions',
      'free',
      'occupied',
      'blocked',
      'dir_inbound',
      'dir_outbound',
      'dir_both',
      'critical',
      'low',
      'overdue',
      'asn_submitted',
      'asn_receiving',
      'receipt_draft',
      'receipt_pending_tolerance_approval',
      'receipt_in_quality_inspection',
      'stage_pick',
      'stage_pack',
      'shipment_draft',
      'shipment_labelled',
      'shipment_manifested',
      'postal_code',
      'address',
      'euro_pallet',
      'industrial_pallet',
      'roll_cage',
      'capped',
      'built',
      'dissolved',
    ]),
  ];
}

function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../wms-picking/wms-picking.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/WMSLOG\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.WMS_(?:CARTON_TYPES|PALLET_BUILDS)/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !FAMILY_PREFIXES.includes(key));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('wms logistics translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(100);
    expect(requiredKeys()).toContain('NAV.WMS_PALLET_BUILDS');
    expect(requiredKeys()).toContain('WMSLOG.UI.carton.propose');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = requiredKeys().filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  it('has all four locales for every key of the logistics dictionary', () => {
    const entries = new Map<string, SeededTuple>([
      ...seededEntries('WMSLOG.'),
      ...seededEntries('NAV.WMS_CARTON_TYPES'),
      ...seededEntries('NAV.WMS_PALLET_BUILDS'),
      ...seededEntries('PAGE_TITLE.WMS_CARTON_TYPES'),
      ...seededEntries('PAGE_TITLE.WMS_PALLET_BUILDS'),
    ]);

    const incomplete = [...entries]
      .filter(([, texts]) => texts.length !== 4 || texts.some((text) => text.trim() === ''))
      .map(([key]) => key);
    const missing = requiredKeys().filter((key) => !entries.has(key));

    expect(incomplete).toEqual([]);
    expect(missing).toEqual([]);
  });
});

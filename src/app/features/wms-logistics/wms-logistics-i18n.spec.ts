import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'WmsLogisticsUiFrontendTranslations.php');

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
    'has all four locales for every key in the logistics seeder file',
    () => {
      const entries = new Map<string, string[]>();
      const lines = readFileSync(seederPath, 'utf8').split(/\r?\n/);

      for (let index = 0; index < lines.length; index++) {
        // An entry is written on one line, or as a key line followed by four text lines.
        const single = /^\s*'([A-Za-z0-9_.]+)' => \[(.*)\],\s*$/.exec(lines[index]);
        if (single) {
          entries.set(
            single[1],
            single[2].split(/',\s*'/).map((text) => text.replace(/^'|'$/g, '')),
          );
          continue;
        }
        const open = /^\s*'([A-Za-z0-9_.]+)' => \[\s*$/.exec(lines[index]);
        if (open) {
          const texts: string[] = [];
          for (let next = index + 1; next < lines.length && !/^\s*\],\s*$/.test(lines[next]); next++) {
            texts.push(lines[next].trim().replace(/^'|',?$/g, ''));
          }
          entries.set(open[1], texts);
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

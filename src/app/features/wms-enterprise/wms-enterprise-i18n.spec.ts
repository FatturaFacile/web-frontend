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
  'WmsEnterpriseUiFrontendTranslations.php',
);

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = [
  'WMSENT.V',
  'WMSENT.V.container',
  'WMSENT.V.movement',
  'WMSENT.V.stock',
  'WMSENT.V.storage',
  'WMSENT.V.task',
  'WMSENT.V.zone',
  'WMSENT.UI.map.bucket',
  'WMSENT.UI.map.lens',
  'WMSENT.UI.putaway.criterion',
  'WMSENT.UI.units.dialog',
];

/** Keys the code builds from a value (the values of the enumerations are `WMSENT.V.*`). */
function derivedKeys(): string[] {
  return [
    ...['occupancy', 'abc', 'temperature', 'blocked'].map(
      (metric) => `WMSENT.UI.map.lens_${metric}`,
    ),
    ...[
      'empty',
      'low',
      'medium',
      'high',
      'full',
      'blocked',
      'unknown',
      'A',
      'B',
      'C',
      'none',
      'frozen',
      'chilled',
      'ambient',
      'warm',
      'free',
    ].map((bucket) => `WMSENT.UI.map.bucket_${bucket}`),
    ...['velocity', 'capacity', 'consolidation', 'distance'].map(
      (criterion) => `WMSENT.UI.putaway.criterion_${criterion}`,
    ),
    ...['pack', 'unpack', 'split', 'nest', 'merge', 'move', 'seal', 'damage'].map(
      (action) => `WMSENT.UI.units.dialog_${action}`,
    ),
    ...[
      'created',
      'open',
      'sealed',
      'stored',
      'in_transit',
      'staged',
      'shipped',
      'consumed',
      'damaged',
      'draft',
      'labelled',
      'manifested',
      'dispatched',
      'cancelled',
      'active',
      'inactive',
      'hazmat',
    ].map((value) => `WMSENT.V.${value}`),
    ...[
      'euro_pallet',
      'industrial_pallet',
      'roll_cage',
      'carton',
      'tote',
      'ibc',
      'drum',
      'custom',
    ].map((value) => `WMSENT.V.container_${value}`),
    ...['pallet_rack', 'flow_rack', 'cantilever', 'floor_bulk', 'bin_box', 'staging_lane'].map(
      (value) => `WMSENT.V.storage_${value}`,
    ),
    ...[
      'receiving',
      'storage',
      'bulk',
      'picking',
      'cold',
      'hazmat',
      'high_value',
      'packing',
      'shipping',
      'quarantine',
      'transit',
    ].map((value) => `WMSENT.V.zone_${value}`),
    ...['putaway', 'pick', 'replenish', 'count', 'move'].map((value) => `WMSENT.V.task_${value}`),
    ...['available', 'reserved', 'quarantine', 'blocked'].map((value) => `WMSENT.V.stock_${value}`),
    ...['receipt', 'putaway', 'load_unit_move', 'shipment', 'transfer', 'pick', 'adjustment'].map(
      (value) => `WMSENT.V.movement_${value}`,
    ),
  ];
}

/** Keys written in full in the sources, the menu and the routes. Keys that end in `_` or `.` start a family. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../wms/wms.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/WMSENT\.[A-Za-z0-9_.]*[A-Za-z0-9]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.WMS_ENT[A-Z_]*[A-Z]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !FAMILY_PREFIXES.includes(key));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('enterprise WMS translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(250);
    expect(requiredKeys()).toContain('NAV.WMS_ENT_CENTER');
    expect(requiredKeys()).toContain('PAGE_TITLE.WMS_ENT_DISPATCH');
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
    'has all four locales for every key in the enterprise WMS seeder file',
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

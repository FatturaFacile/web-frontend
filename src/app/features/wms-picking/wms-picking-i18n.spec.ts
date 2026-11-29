import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'WavePickingUiFrontendTranslations.php');

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: they are completed by a value at runtime. */
const FAMILY_PREFIXES = [
  'WMSPICK.UI.exec.step',
  'WMSPICK.UI.exec.scan',
  'WMSPICK.UI.exec.scanPrompt',
  'WMSPICK.UI.preview.skip',
  'WMSPICK.UI.strategyHelp',
];

/** Keys the code builds from a value (the values of the enumerations are `WMSPICK.V.*`). */
function derivedKeys(): string[] {
  const family = (prefix: string, values: readonly string[]) =>
    values.map((value) => `${prefix}.${value}`);

  return [
    ...family('WMSPICK.UI.exec.step', ['location', 'item', 'slot']),
    ...family('WMSPICK.UI.exec.scanPrompt', ['location', 'item', 'slot']),
    ...family('WMSPICK.UI.exec.scan', [
      'wrong_location',
      'wrong_item',
      'wrong_slot',
      'slot_not_required',
      'unknown_step',
    ]),
    ...family('WMSPICK.UI.preview.skip', ['max_lines', 'max_weight', 'no_stock']),
    ...family('WMSPICK.UI.strategyHelp', ['wave', 'batch', 'cluster', 'zone']),
    ...family('WMSPICK.V', [
      'wave',
      'batch',
      'cluster',
      'zone',
      'draft',
      'released',
      'in_progress',
      'partially_picked',
      'picked',
      'packing',
      'completed',
      'cancelled',
      'pending',
      'picking',
      'staged',
      'packed',
      'short_picked',
      'skipped',
      'out_of_stock',
      'damaged',
      'missing_location',
      'other',
      'available',
      'in_use',
      'maintenance',
      'manual',
      'serial_bridge',
      'network_tcp',
      'theoretical',
      'scale',
      'all',
      'express',
      'standard',
      'economy',
      'open',
      'weighing',
      'closed',
      'active',
      'inactive',
    ]),
  ];
}

function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../wms/wms.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/WMSPICK\.UI\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.WMS_(?:PICKING|PACKING)[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !FAMILY_PREFIXES.includes(key));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('wave picking translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(200);
    expect(requiredKeys()).toContain('NAV.WMS_PICKING_WAVES');
    expect(requiredKeys()).toContain('PAGE_TITLE.WMS_PACKING_WORKBENCH');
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
    'has all four locales for every key in the wave picking seeder file',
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

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const SEEDER = join('database', 'seeders', 'Translations', 'WmsScanningUiFrontendTranslations.php');

/** The sources of the feature (the specs carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = [
  'WMSSCAN.ERR',
  'WMSSCAN.V',
  'WMSSCAN.V.feed',
  'WMSSCAN.V.workflow',
  'WMSSCAN.UI.dev.age',
  'WMSSCAN.UI.conf.done',
  'WMSSCAN.UI.conf.hint',
  'WMSSCAN.UI.prof.field',
  'WMSSCAN.UI.put.prompt',
  'WMSSCAN.UI.recv.step',
  'WMSSCAN.UI.res.weight',
  'WMSSCAN.UI.xfer.prompt',
];

/** The groups of enumeration labels the code builds from a value (`WMSSCAN.V.<group>_<value>`). */
const VALUE_GROUPS: Record<string, readonly string[]> = {
  signal: ['idle', 'success', 'warning', 'error'],
  workflow: ['lookup', 'receiving', 'putaway', 'picking', 'packing', 'inventory_count', 'transfer'],
  leg: ['move', 'ship', 'receive'],
  transfer: ['approved', 'in_transit', 'partially_received'],
  policy: ['manual', 'server_wins', 'last_write_wins', 'merge_quantities'],
  policy_hint: ['manual', 'server_wins', 'last_write_wins', 'merge_quantities'],
  driver: [
    'zebra_datawedge',
    'honeywell_mobility',
    'datalogic_sdk',
    'uhf_rfid_reader',
    'mobile_camera',
    'keyboard_wedge',
  ],
  status: ['active', 'inactive', 'retired'],
  sync: ['processed', 'conflict', 'resolved', 'discarded'],
  reason: ['out_of_stock', 'damaged', 'missing_location', 'other'],
  container: [
    'euro_pallet',
    'industrial_pallet',
    'roll_cage',
    'carton',
    'tote',
    'ibc',
    'drum',
    'custom',
  ],
  action: ['retry', 'accept', 'discard', 'auto'],
  operation: ['commit', 'burst'],
  entity: ['load_unit', 'bin', 'serial', 'lot', 'item', 'unknown'],
  expiry: ['none', 'valid', 'near_expiry', 'expired'],
  lot: ['none', 'existing', 'creatable', 'new', 'quarantined'],
  match: ['gtin', 'aic', 'sku', 'bin', 'sscc', 'lpn', 'lot', 'serial'],
  bin: ['locked'],
  tracking: ['none', 'lot', 'serial'],
  valid: ['yes', 'no'],
  next: [
    'document',
    'location',
    'item',
    'source',
    'destination',
    'bin',
    'container',
    'confirm',
    'next_line',
    'seal',
  ],
  link: ['online', 'offline'],
  registry: ['registered', 'unregistered'],
  suffix: ['Enter', 'Tab', 'none'],
  cue: ['chime_high', 'beep_double', 'buzz_low'],
  led: ['green', 'amber', 'red', 'off'],
  flag: ['default', 'active', 'inactive'],
  check_bin: ['verified', 'pending'],
  check_item: ['verified', 'pending'],
  count: ['blind'],
  feed: ['pending', 'sent', 'unresolved', 'queued', 'refused'],
};

/** Error and warning codes of the API that the logs show with a text (`WMSSCAN.ERR.<code>`). */
const ERROR_CODES = [
  'bin_locked',
  'container_closed',
  'container_invalid',
  'count_partial',
  'decode_issues',
  'document_not_found',
  'document_not_receivable',
  'expired',
  'fefo_violation',
  'line_closed',
  'lot_quarantined',
  'lot_required',
  'near_expiry',
  'no_putaway_location',
  'not_enough_stock',
  'not_found',
  'nothing_counted',
  'over_pick',
  'over_receipt',
  'pick_short',
  'procurement_rule',
  'quantity_invalid',
  'record_missing',
  'rule_violation',
  'same_bin',
  'serial_duplicate',
  'serial_quantity',
  'serial_required',
  'serial_unavailable',
  'session_closed',
  'session_locked',
  'short_reason_required',
  'source_incomplete',
  'stock_rule',
  'unknown_bin',
  'unknown_item',
  'unknown_load_unit',
  'unknown_pick_line',
  'unknown_session',
  'unknown_workflow',
  'weight_mismatch',
  'wrong_bin',
  'wrong_item',
  'wrong_lot',
  'wrong_warehouse',
  'offline_unverified',
  'stale_count',
  'transfer_discrepancy',
  'transfer_incomplete',
  'transfer_leg_invalid',
  'transfer_lines_required',
  'transfer_not_receivable',
  'transfer_not_shippable',
  'transfer_not_transit_bin',
  'transfer_order_not_found',
  'transfer_order_required',
  'transfer_over_quantity',
  'transfer_wrong_destination',
  'transfer_wrong_item',
  'transfer_wrong_source_warehouse',
];

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  return [
    ...Object.entries(VALUE_GROUPS).flatMap(([group, values]) =>
      values.map((value) => `WMSSCAN.V.${group}_${value}`),
    ),
    ...ERROR_CODES.map((code) => `WMSSCAN.ERR.${code}`),
    ...['document', 'location', 'item'].map((step) => `WMSSCAN.UI.recv.step_${step}`),
    ...['bin', 'source', 'destination'].map((step) => `WMSSCAN.UI.put.prompt_${step}`),
    ...['order', 'source', 'item', 'destination'].map((step) => `WMSSCAN.UI.xfer.prompt_${step}`),
    ...['net_weight_kg', 'gross_weight_kg'].map((key) => `WMSSCAN.UI.res.weight_${key}`),
    ...['seconds', 'minutes', 'hours', 'days'].map((unit) => `WMSSCAN.UI.dev.age_${unit}`),
    ...['retry', 'accept', 'discard'].flatMap((action) => [
      `WMSSCAN.UI.conf.done_${action}`,
      `WMSSCAN.UI.conf.hint_${action}`,
    ]),
    ...[
      'action',
      'category',
      'intent_delivery',
      'scanner_selection',
      'data_extra',
      'antenna_power_dbm',
      'session',
      'rssi_threshold_dbm',
      'dedup_window_ms',
      'torch',
      'scan_interval_ms',
    ].map((field) => `WMSSCAN.UI.prof.field_${field}`),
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
    for (const match of text.matchAll(/WMSSCAN\.[A-Za-z0-9_.]*[A-Za-z0-9]/g)) {
      keys.add(match[0]);
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.WMS_SCAN[A-Z_]*[A-Z]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !FAMILY_PREFIXES.includes(key));
}

function requiredKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

describe('scanning translations', () => {
  it('finds the keys of the feature', () => {
    expect(requiredKeys().length).toBeGreaterThan(250);
    expect(requiredKeys()).toContain('NAV.WMS_SCAN_TERMINAL');
    expect(requiredKeys()).toContain('PAGE_TITLE.WMS_SCAN_CONSOLE');
    expect(requiredKeys()).toContain('WMSSCAN.UI.term.nextExpected');
    expect(requiredKeys()).toContain('WMSSCAN.V.signal_error');
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('names the sidebar entries and the routes with keys of the dictionary', () => {
    const menu = readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8');
    const routes = readFileSync(join(__dirname, 'wms-scanning.routes.ts'), 'utf8');

    expect(menu).toContain('NAV.WMS_SCAN_TERMINAL');
    expect(menu).toContain('NAV.WMS_SCAN_CONSOLE');
    expect(routes).toContain('PAGE_TITLE.WMS_SCAN_TERMINAL');
    expect(routes).toContain('PAGE_TITLE.WMS_SCAN_CONSOLE');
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
    'has all four locales for every key in the scanning seeder file',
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

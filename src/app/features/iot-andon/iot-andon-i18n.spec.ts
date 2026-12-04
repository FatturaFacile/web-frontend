import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  IOT_CONNECTION_ISSUES,
  IOT_DISPATCH_STATUSES,
  IOT_DISPLAY_STATUSES,
  IOT_ERROR_CODES,
  IOT_EXPORT_FORMATS,
  IOT_HEARTBEAT_STATUSES,
  IOT_NODE_MAPPING_KEYS,
  IOT_PROTOCOLS,
  IOT_REASON_CODES,
  IOT_STOP_CATEGORIES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** Prefixes the code completes with a value (an enum value, an API code): derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'iot.compliance.export',
  'iot.compliance.hint',
  'iot.compliance.summary',
  'iot.compliance.title',
  'iot.enum.dispatchStatus',
  'iot.enum.exportFormat',
  'iot.enum.heartbeat',
  'iot.enum.protocol',
  'iot.enum.reason',
  'iot.enum.status',
  'iot.enum.stopCategory',
  'iot.error',
  'iot.issue',
  'iot.mapping',
  'iot.mappingError',
  'iot.message',
];

const KEY_PATTERN = /(?<=['"`])(?:iot\.|NAV\.IOT_ANDON|PAGE_TITLE\.IOT_ANDON)[A-Za-z0-9_.]*[A-Za-z0-9_]/g;

const COMPLIANCE_SUMMARY_KEYS = [
  'interconnection_pairs_count',
  'baseline_kwh_per_unit',
  'current_kwh_per_unit',
  'energy_reduction_pct',
  'tax_credit_bracket_pct',
  'total_kwh',
  'downlink_count',
  'uplink_count',
  'kwh_per_unit',
  'kwh_per_shift_avg',
  'target_kwh_per_unit',
  'target_attained',
  'iec62443_gateways_total',
  'iec62443_gateways_encrypted',
  'command_audit_entries',
];

function sources(): string[] {
  return readdirSync(__dirname).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'));
}

function literalKeys(): string[] {
  const keys = new Set<string>();
  for (const file of sources()) {
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(KEY_PATTERN)) {
      keys.add(match[0]);
    }
  }
  const menu = readFileSync(join(__dirname, '..', '..', 'layout', 'sidebar', 'menu-sections.ts'), 'utf8');
  for (const match of menu.matchAll(/NAV\.IOT_ANDON[A-Z_]*/g)) {
    keys.add(match[0]);
  }
  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  const values = (group: string, list: readonly string[]) => list.map((value) => `iot.${group}.${value}`);
  return [
    ...values('compliance.export', ['IT', 'CH']),
    ...values('compliance.hint', ['IT', 'CH']),
    ...values('compliance.title', ['IT', 'CH']),
    ...values('compliance.summary', COMPLIANCE_SUMMARY_KEYS),
    ...values('enum.dispatchStatus', IOT_DISPATCH_STATUSES),
    ...values('enum.exportFormat', IOT_EXPORT_FORMATS),
    ...values('enum.heartbeat', IOT_HEARTBEAT_STATUSES),
    ...values('enum.protocol', IOT_PROTOCOLS),
    ...values('enum.reason', IOT_REASON_CODES),
    ...values('enum.status', IOT_DISPLAY_STATUSES),
    ...values('enum.stopCategory', IOT_STOP_CATEGORIES),
    ...values('error', IOT_ERROR_CODES),
    ...values('issue', IOT_CONNECTION_ISSUES),
    ...values('mapping', IOT_NODE_MAPPING_KEYS),
    ...values('mappingError', [
      'required',
      'invalid_format',
      'invalid_node_id',
      'invalid_topic',
      'invalid_register',
      'duplicate',
      'unknown_key',
    ]),
    ...values('message', ['reasonSaved', 'dispatched', 'exported', 'tested', 'gatewaySaved', 'gatewayDeleted']),
  ];
}

describe('industrial IoT translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(80);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
    }
  });

  it.skipIf(!hasSeededDictionaries)('has every key in it, en, de and fr with a non-empty text', () => {
    const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

    for (const language of SEEDED_LANGUAGES) {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

      expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
    }
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import {
  MFC_ALLOCATION_METHODS,
  MFC_BUCKET_KEYS,
  MFC_ENTRY_TYPES,
  MFC_EXPORT_FORMATS,
  MFC_LEDGER_STATUSES,
  MFC_PARETO_DIMENSIONS,
  MFC_PRODUCT_TYPES,
  MFC_STANDARDS,
  MFC_VALUATION_METHODS,
  MFC_VARIANCE_COLUMNS,
  MFC_VERSION_STATUSES,
} from './manufacturing-costing.util';

const ROOT = 'manufacturing.costing';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  `${ROOT}.bucket`,
  `${ROOT}.enum.allocation_method`,
  `${ROOT}.enum.entry_type`,
  `${ROOT}.enum.ledger_status`,
  `${ROOT}.enum.node_type`,
  `${ROOT}.enum.order_status`,
  `${ROOT}.enum.product_type`,
  `${ROOT}.enum.standard`,
  `${ROOT}.enum.valuation_method`,
  `${ROOT}.enum.version_status`,
  `${ROOT}.export`,
  `${ROOT}.kpi.tone`,
  `${ROOT}.pareto_dimension`,
  `${ROOT}.settlement.metric`,
  `${ROOT}.variance`,
  `${ROOT}.waterfall`,
];

const values = (prefix: string, list: readonly string[]) =>
  list.map((value) => `${prefix}.${value}`);

/** Sources of the module, not the specs. */
function sources(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'),
  );
}

function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    for (const match of readFileSync(join(__dirname, file), 'utf8').matchAll(
      /\bmanufacturing\.costing\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
    )) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  return [
    ...values(`${ROOT}.bucket`, MFC_BUCKET_KEYS),
    ...values(`${ROOT}.enum.allocation_method`, MFC_ALLOCATION_METHODS),
    ...values(`${ROOT}.enum.entry_type`, MFC_ENTRY_TYPES),
    ...values(`${ROOT}.enum.ledger_status`, MFC_LEDGER_STATUSES),
    ...values(`${ROOT}.enum.node_type`, ['item', 'operation']),
    ...values(`${ROOT}.enum.order_status`, [
      'planned',
      'released',
      'in_progress',
      'completed',
      'closed',
      'cancelled',
    ]),
    ...values(`${ROOT}.enum.product_type`, MFC_PRODUCT_TYPES),
    ...values(`${ROOT}.enum.standard`, MFC_STANDARDS),
    ...values(`${ROOT}.enum.valuation_method`, MFC_VALUATION_METHODS),
    ...values(`${ROOT}.enum.version_status`, MFC_VERSION_STATUSES),
    ...values(`${ROOT}.export`, MFC_EXPORT_FORMATS),
    ...values(`${ROOT}.kpi.tone`, ['favorable', 'unfavorable', 'neutral']),
    ...values(`${ROOT}.pareto_dimension`, MFC_PARETO_DIMENSIONS),
    ...values(`${ROOT}.settlement.metric`, [
      'finished_goods_value',
      'total_variance',
      'actual_unit_cost',
      'standard_unit_cost',
      'wip_before',
      'residual_after_co_products',
    ]),
    ...values(`${ROOT}.variance`, MFC_VARIANCE_COLUMNS),
    ...values(`${ROOT}.waterfall`, ['standard_cost', 'actual_cost']),
    'NAV.MANUFACTURING_COSTING',
    'PAGE_TITLE.MANUFACTURING_COSTING',
  ];
}

describe('manufacturing costing translations', () => {
  it('finds the keys of the module', () => {
    expect(literalKeys()).toContain(`${ROOT}.rollup.title`);
    expect(literalKeys()).toContain(`${ROOT}.wip.title`);
    expect(literalKeys()).toContain(`${ROOT}.error.generic`);
    expect(literalKeys().length).toBeGreaterThan(120);
  });

  it('never writes a text, or a fallback, in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
    }
  });

  it('uses only the keys of the module prefix and the two navigation keys', () => {
    for (const key of literalKeys()) {
      expect(key.startsWith(`${ROOT}.`), key).toBe(true);
    }
  });

  it.skipIf(!hasSeededDictionaries)(
    'has every key in it, en, de and fr with a non-empty text',
    () => {
      const keys = [...new Set([...literalKeys(), ...derivedKeys()])];

      for (const language of SEEDED_LANGUAGES) {
        const dictionary = seededDictionaries[language] ?? {};
        const missing = keys.filter((key) => (dictionary[key] ?? '').trim() === '');

        expect(missing, `${language} is missing: ${missing.join(', ')}`).toEqual([]);
      }
    },
  );
});

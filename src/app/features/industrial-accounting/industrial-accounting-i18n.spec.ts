import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { IA_BAB_ROWS, IA_METHODS, IA_STANDARDS } from './industrial-accounting.util';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'ica.abc.group',
  'ica.activity',
  'ica.bab.row',
  'ica.category',
  'ica.driverName',
  'ica.driverType',
  'ica.flows.node',
  'ica.itemType',
  'ica.journal.kind',
  'ica.method',
  'ica.month',
  'ica.source',
  'ica.standard',
  'ica.status',
  'ica.var',
  'ica.wip.col.admin',
  'ica.wip.export',
  'ica.wip.result',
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
      /\bica\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g,
    )) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key));
}

function derivedKeys(): string[] {
  return [
    ...values('ica.abc.group', ['product', 'family', 'customer']),
    ...values('ica.activity', [
      'MachineSetup',
      'QualityInspection',
      'PurchaseOrderProcessing',
      'PalletPicking',
      'EngineeringChange',
      'Custom',
    ]),
    ...values('ica.bab.row', IA_BAB_ROWS),
    ...values('ica.category', ['ProductionDirect', 'AuxiliaryService', 'StructureOverhead']),
    ...values('ica.driverName', [
      'sqm',
      'kwh',
      'machine_hours',
      'man_hours',
      'setup_count',
      'quality_checks',
      'order_lines',
      'pallet_moves',
      'headcount',
    ]),
    ...values('ica.driverType', ['FIXED', 'VARIABLE', 'STATISTICAL']),
    ...values('ica.flows.node', ['payables', 'imputed', 'margin']),
    ...values('ica.itemType', ['WIP_SEMILAVORATO', 'FINISHED_GOOD']),
    ...values('ica.journal.kind', ['primary', 'imputed', 'secondary', 'absorption']),
    ...values('ica.method', IA_METHODS),
    ...values(
      'ica.month',
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    ),
    ...values('ica.source', [
      'MANUAL',
      'MES_MOD061',
      'WMS_MOD051',
      'PAYROLL_MOD075',
      'GL_ACCOUNTS',
    ]),
    ...values('ica.standard', IA_STANDARDS),
    ...values('ica.status', ['DRAFT', 'SIMULATED', 'CLOSED', 'EXPORTED']),
    ...values('ica.var', ['price', 'efficiency', 'volume', 'total']),
    ...values('ica.wip.col.admin', IA_STANDARDS),
    ...values('ica.wip.export', ['csv', 'xlsx', 'pdf']),
    ...values('ica.wip.result', IA_STANDARDS),
    'NAV.INDUSTRIAL_ACCOUNTING',
    'PAGE_TITLE.INDUSTRIAL_ACCOUNTING',
  ];
}

describe('industrial accounting translations', () => {
  it('finds the keys of the module', () => {
    expect(literalKeys()).toContain('ica.bab.title');
    expect(literalKeys()).toContain('ica.wip.title');
    expect(literalKeys().length).toBeGreaterThan(90);
  });

  it('never writes a text, or a fallback, in the sources', () => {
    for (const file of sources()) {
      expect(readFileSync(join(__dirname, file), 'utf8'), file).not.toMatch(/translateOr\(/);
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

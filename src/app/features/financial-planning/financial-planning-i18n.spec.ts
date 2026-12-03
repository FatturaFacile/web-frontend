import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SFP_OPENING_FIELDS, SFP_TORNADO_METRICS } from '@core';
import { hasSeededDictionaries, SEEDED_LANGUAGES, seededDictionaries } from '../../../testing/seeded-dictionaries';
import { DRIVER_HINT_KEYS } from './driver-field.component';
import { buildStatementRows, COVENANT_CODES, DRIVER_GROUP_ORDER, FEATURED_DRIVERS, KPI_STRIP } from './financial-planning.util';

/** Prefixes the code completes with a value: derivedKeys() lists the full keys. */
const DYNAMIC_PREFIXES = [
  'sfp.amortization',
  'sfp.assess',
  'sfp.benchmark',
  'sfp.chart.tornado',
  'sfp.chart.waterfall',
  'sfp.comparator',
  'sfp.driver',
  'sfp.driver_group',
  'sfp.driver_hint',
  'sfp.driver_unit',
  'sfp.error',
  'sfp.jurisdiction',
  'sfp.kpi',
  'sfp.line',
  'sfp.msg.governance',
  'sfp.msg.status',
  'sfp.opening_field',
  'sfp.opening_source',
  'sfp.scenario',
  'sfp.scenario.desc',
  'sfp.status',
  'sfp.stmt',
];

const SOURCES = (): string[] =>
  readdirSync(__dirname).filter((file) => file.endsWith('.ts') && !/\.(spec|fixtures|testing)\.ts$/.test(file));

/** Keys written in full in the sources of the feature. */
function literalKeys(): string[] {
  const keys = new Set<string>(['NAV.STRATEGIC_FINANCIAL_PLANNING', 'PAGE_TITLE.STRATEGIC_FINANCIAL_PLANNING', 'sfp.chart.tornado', 'sfp.chart.waterfall']);
  for (const file of SOURCES()) {
    for (const match of readFileSync(join(__dirname, file), 'utf8').matchAll(/sfp\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys].filter((key) => !DYNAMIC_PREFIXES.includes(key) || key === 'sfp.chart.tornado' || key === 'sfp.chart.waterfall');
}

/** Keys the code builds from a value. */
function derivedKeys(): string[] {
  const driverKeys = [...new Set([...FEATURED_DRIVERS, ...DRIVER_HINT_KEYS])];
  const lineKeys = (['income', 'balance', 'cashflow', 'debt'] as const).flatMap((kind) => buildStatementRows(kind, [{}]).map((row) => row.labelKey));
  const governanceCodes = ['it_dscr_6m', 'it_dscr_12m', 'it_art_2446', 'it_art_2447', 'it_fiscal_debt', 'ch_art_725_liquidity', 'ch_art_725a', 'ch_art_725b'];
  const assess = [...COVENANT_CODES, ...governanceCodes].flatMap((code) => ['title', 'legal', 'note', 'remedy_amber', 'remedy_red'].map((part) => `sfp.assess.${code}.${part}`));

  return [
    ...driverKeys.map((key) => `sfp.driver.${key}`),
    ...[...DRIVER_HINT_KEYS].map((key) => `sfp.driver_hint.${key}`),
    ...DRIVER_GROUP_ORDER.map((group) => `sfp.driver_group.${group}`),
    ...['amount', 'pct', 'days', 'months', 'bps', 'flag'].map((unit) => `sfp.driver_unit.${unit}`),
    ...lineKeys,
    ...KPI_STRIP.map((item) => `sfp.kpi.${item.key}`),
    ...assess,
    ...['green', 'amber', 'red'].map((status) => `sfp.msg.status.${status}`),
    ...['it_art_2086', 'ch_art_716a_725'].map((code) => `sfp.msg.governance.${code}`),
    ...['IT_OIC', 'CH_FER'].map((code) => `sfp.jurisdiction.${code}`),
    ...['draft', 'active', 'archived'].map((status) => `sfp.status.${status}`),
    ...['ledger', 'manual'].map((source) => `sfp.opening_source.${source}`),
    ...SFP_OPENING_FIELDS.map((field) => `sfp.opening_field.${field}`),
    ...['french', 'italian', 'bullet'].map((type) => `sfp.amortization.${type}`),
    ...['fixed', 'euribor', 'saron'].map((type) => `sfp.benchmark.${type}`),
    ...['min', 'max'].map((comparator) => `sfp.comparator.${comparator}`),
    ...['base', 'optimistic', 'stress', 'custom'].map((kind) => `sfp.scenario.${kind}`),
    ...['base', 'optimistic', 'stress'].map((kind) => `sfp.scenario.desc.${kind}`),
    ...SFP_TORNADO_METRICS.map((metric) => `sfp.chart.tornado.${metric}`),
    ...['opening', 'operating', 'working_capital', 'capex', 'debt_service', 'ending'].map((step) => `sfp.chart.waterfall.${step}`),
    ...['income', 'balance', 'cashflow', 'debt'].map((kind) => `sfp.stmt.${kind}`),
    ...['no_ledger_history', 'opening_required', 'preset_not_deletable', 'generic'].map((code) => `sfp.error.${code}`),
  ];
}

describe('financial planning translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys().length).toBeGreaterThan(60);
  });

  it('never falls back to a text written in the sources', () => {
    for (const file of SOURCES()) {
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

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');
    for (const key of [...new Set([...literalKeys(), ...derivedKeys()])]) {
      const variants = new Set(SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')));
      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });
});

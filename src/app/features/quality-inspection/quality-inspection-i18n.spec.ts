import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  QI_ACTION_KINDS,
  QI_ACTION_STATUSES,
  QI_CERTIFICATE_LOCALES,
  QI_CERTIFICATE_TYPES,
  QI_CHECK_TYPES,
  QI_DISCIPLINES,
  QI_EIGHT_D_STATUSES,
  QI_FISHBONE_CATEGORIES,
  QI_INSPECTION_RESULTS,
  QI_INSPECTION_STATUSES,
  QI_NCR_DISPOSITIONS,
  QI_NCR_SEVERITIES,
  QI_NCR_SOURCES,
  QI_NCR_STATUSES,
  QI_SAMPLING_METHODS,
  QI_TRIGGER_STAGES,
  QI_VERIFICATION_OUTCOMES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

/** The codes of the problems of the API (`QualityInspectionException::because(...)`): the screens show `QI.ERR.<code>`. */
const ERROR_CODES = [
  'aql_invalid',
  'certificate_type_invalid',
  'concession_notes_required',
  'critical_ncr_requires_closed_8d',
  'discipline_incomplete',
  'disposition_required',
  'eight_d_closed',
  'evidence_file_required',
  'inspection_closed',
  'inspection_not_released',
  'measured_value_required',
  'measurements_incomplete',
  'ncr_already_dispositioned',
  'ncr_closed',
  'ncr_not_dispositioned',
  'ncr_not_found',
  'ncr_required',
  'not_in_d8',
  'only_failed_can_be_conceded',
  'operation_unknown',
  'parameter_not_in_plan',
  'parameter_not_quantitative',
  'parameter_takes_no_file',
  'pass_fail_required',
  'plan_code_taken',
  'plan_in_use',
  'plan_inactive',
  'plan_parameters_locked',
  'plan_scope_required',
  'rework_item_not_manufactured',
  'rework_product_missing',
  'sample_index_out_of_range',
  'sampling_every_n_required',
  'scrap_stock_unresolved',
  'shipment_blocked_by_inspection',
  'supplier_return_source_missing',
  'tolerance_limits_inverted',
  'use_verify_for_d8',
  'verification_outcome_required',
];

const COST_FIELDS = [
  'scrap_cost',
  'rework_labor_cost',
  'rework_material_cost',
  'admin_cost',
  'return_cost',
];
const PROBLEM_FIELDS = ['who', 'what', 'where', 'when', 'why', 'how', 'how_many'];
const COPQ_BUCKETS = ['scrap', 'rework', 'administrative', 'return'];
const DISPOSITIONS = ['use_as_is', 'rework', 'scrap', 'return_to_vendor'];

const sources = (): string[] =>
  readdirSync(__dirname).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'));

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sources()) {
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/QI\.[A-Z_]+\.[A-Za-z0-9_.]*[A-Za-z0-9_]/g)) {
      keys.add(match[0]);
    }
    for (const match of source.matchAll(/(?:NAV|PAGE_TITLE)\.QI_[A-Z_]+/g)) {
      keys.add(match[0]);
    }
  }

  // A key that ends in an underscore is the start of a key the code completes with a value.
  return [...keys].filter((key) => !key.endsWith('_') && !key.endsWith('.'));
}

/** The keys the code builds from a value (an enum value, a code the API reports) and the menu entries of the routes. */
function derivedKeys(): string[] {
  const values = (prefix: string, list: readonly string[]) =>
    list.map((value) => `${prefix}.${value}`);
  const enumerations = [
    ...QI_TRIGGER_STAGES,
    ...QI_SAMPLING_METHODS,
    ...QI_CHECK_TYPES,
    ...QI_INSPECTION_STATUSES,
    ...QI_INSPECTION_RESULTS,
    ...QI_NCR_SOURCES,
    ...QI_NCR_SEVERITIES,
    ...QI_NCR_DISPOSITIONS,
    ...QI_NCR_STATUSES,
    ...QI_EIGHT_D_STATUSES,
    ...QI_ACTION_KINDS,
    ...QI_ACTION_STATUSES,
    ...QI_FISHBONE_CATEGORIES,
    ...QI_VERIFICATION_OUTCOMES,
  ];

  return [
    ...values('QI.V', [...new Set(enumerations)]),
    ...values('QI.DISCIPLINE', QI_DISCIPLINES),
    ...QI_CERTIFICATE_TYPES.map((type) => `QI.CERT_TYPE.${type.replace('.', '')}`),
    ...values('QI.ERR', ERROR_CODES),
    ...values('QI.F', COST_FIELDS),
    ...values(
      'QI.F',
      COPQ_BUCKETS.map((bucket) => `copq_${bucket}`),
    ),
    ...values(
      'QI.F',
      QI_CERTIFICATE_LOCALES.map((locale) => `lang_${locale}`),
    ),
    ...values(
      'QI.F',
      PROBLEM_FIELDS.map((field) => `problem_${field}`),
    ),
    ...values(
      'QI.HINT',
      DISPOSITIONS.map((value) => `disposition_${value}`),
    ),
    ...['CONTROL_PLANS', 'INSPECTIONS', 'SPC_CHARTS', 'NCR_BOARD', 'EIGHT_D', 'COPQ'].flatMap(
      (page) => [`NAV.QI_${page}`, `PAGE_TITLE.QI_${page}`],
    ),
  ];
}

describe('quality inspection translations', () => {
  it('finds the keys of the feature', () => {
    const keys = literalKeys();

    expect(keys.length).toBeGreaterThan(200);
    expect(keys).toContain('QI.A.advance_discipline');
    expect(keys).toContain('QI.M.saved');
    expect(keys).toContain('QI.KPI.first_pass_yield');
    expect(new Set(derivedKeys()).size).toBe(derivedKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const file of sources()) {
      const source = readFileSync(join(__dirname, file), 'utf8');

      expect(source, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...new Set([...literalKeys(), ...derivedKeys()])].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }
});

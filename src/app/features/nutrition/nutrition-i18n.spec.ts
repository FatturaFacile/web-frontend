import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NU_ADHERENCE_STATUSES,
  NU_BIOLOGICAL_SEXES,
  NU_BMI_CLASSES,
  NU_DOC_KINDS,
  NU_FOOD_CATEGORIES,
  NU_HYDRATION_STATUSES,
  NU_JURISDICTIONS,
  NU_MEAL_SLOTS,
  NU_PACKAGE_STATUSES,
  NU_PAL_LEVELS,
  NU_PHYSIOLOGICAL_STATES,
  NU_PLAN_STATUSES,
  NU_PRACTITIONER_CATEGORIES,
  NU_RECORD_STATUSES,
  NU_REMINDER_CHANNELS,
  NU_RISK_LEVELS,
  NU_SERVICE_KINDS,
  NU_SKINFOLD_SITES,
  NU_TRANSMISSION_STATUSES,
  NU_VISIT_TYPES,
} from '@core';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';
import { NU_MEASUREMENT_NUMERIC_FIELDS, NU_METRICS } from './nutrition.util';

const SEEDER = join('database', 'seeders', 'Translations', 'NutritionUiFrontendTranslations.php');

/** Families the backend catalog seeder owns (`NutritionCatalogTranslations`): the screens use them, the UI seeder must not define them. */
const CATALOG_FAMILIES = /^NUTRITION\.(V|TARIFF|PAL|SKINFOLD|DAY|MSG|ERR|REPORT|FOOD)\./;

/** The sources of the feature (the specs and the testing helper carry no dictionary keys of their own). */
function sources(): { file: string; text: string }[] {
  return readdirSync(__dirname)
    .filter(
      (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
    )
    .map((file) => ({ file, text: readFileSync(join(__dirname, file), 'utf8') }));
}

/** Keys that only start a family: the code completes them with a value at runtime. */
const FAMILY_PREFIXES = ['NUTRITION.CALC.basis', 'NUTRITION.PLAN.basis'];

/** Interface keys written in full in the sources, the menu and the routes. */
function literalKeys(): string[] {
  const keys = new Set<string>();
  const outside = [
    readFileSync(resolve(__dirname, '../../layout/sidebar/menu-sections.ts'), 'utf8'),
    readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8'),
  ];

  for (const text of [...sources().map((source) => source.text), ...outside]) {
    for (const match of text.matchAll(/NUTRITION(?:\.[A-Za-z0-9_]+){2,}/g)) {
      if (!CATALOG_FAMILIES.test(match[0]) && !FAMILY_PREFIXES.includes(match[0])) {
        keys.add(match[0]);
      }
    }
    for (const match of text.matchAll(/(?:NAV|PAGE_TITLE)\.NUTRITION[A-Z_]*/g)) {
      keys.add(match[0]);
    }
  }

  return [...keys];
}

/** Keys the code builds from a value of the feature (fields, metrics, equations, equivalence bases). */
function derivedKeys(): string[] {
  return [
    ...NU_MEASUREMENT_NUMERIC_FIELDS.map((field) => `NUTRITION.FIELD.${field}`),
    ...Object.keys(NU_METRICS).map((metric) => `NUTRITION.METRIC.${metric}`),
    ...['mifflin_st_jeor', 'katch_mcardle'].map((basis) => `NUTRITION.CALC.basis.${basis}`),
    ...['kcal', 'macro'].map((basis) => `NUTRITION.PLAN.basis.${basis}`),
  ];
}

function interfaceKeys(): string[] {
  return [...new Set([...literalKeys(), ...derivedKeys()])];
}

/** API error codes the screens show through `NUTRITION.ERR.<code>` (the ones of lang/en/nutrition_practice.php). */
const ERROR_CODES = [
  'record_not_found',
  'record_archived',
  'package_not_found',
  'package_closed',
  'package_expired',
  'package_exhausted',
  'package_other_patient',
  'package_already_invoiced',
  'measurement_not_found',
  'plan_not_found',
  'plan_archived',
  'plan_empty',
  'food_not_found',
  'substitution_impossible',
  'shopping_item_not_found',
  'entry_not_found',
  'photo_not_found',
  'customer_required',
  'no_billable_lines',
  'tariff_code_unknown',
  'swiss_profile_incomplete',
  'document_not_found',
  'document_has_no_xml',
  'transmission_not_applicable',
  'no_reminder_recipient',
  'macro_split_not_100',
];

/** Labels of the enumerations and codes the screens show through `NUTRITION.V.*`, `NUTRITION.PAL.*`, `NUTRITION.SKINFOLD.*`, `NUTRITION.DAY.*` and `NUTRITION.ERR.*`. */
function catalogKeys(): string[] {
  const enums: Record<string, readonly string[]> = {
    PRACTITIONER_CATEGORY: NU_PRACTITIONER_CATEGORIES,
    BIOLOGICAL_SEX: NU_BIOLOGICAL_SEXES,
    PHYSIOLOGICAL_STATE: NU_PHYSIOLOGICAL_STATES,
    RECORD_STATUS: NU_RECORD_STATUSES,
    VISIT_TYPE: NU_VISIT_TYPES,
    MEAL_SLOT: NU_MEAL_SLOTS,
    PLAN_STATUS: NU_PLAN_STATUSES,
    ADHERENCE_STATUS: NU_ADHERENCE_STATUSES,
    REMINDER_CHANNEL: NU_REMINDER_CHANNELS,
    PACKAGE_STATUS: NU_PACKAGE_STATUSES,
    FOOD_CATEGORY: NU_FOOD_CATEGORIES,
    JURISDICTION: NU_JURISDICTIONS,
    SERVICE_KIND: NU_SERVICE_KINDS,
    TRANSMISSION_STATUS: NU_TRANSMISSION_STATUSES,
    BMI_CLASS: NU_BMI_CLASSES,
    RISK_LEVEL: NU_RISK_LEVELS,
    HYDRATION_STATUS: NU_HYDRATION_STATUSES,
    DOC_KIND: NU_DOC_KINDS,
  };

  return [
    ...Object.entries(enums).flatMap(([name, values]) =>
      values.map((value) => `NUTRITION.V.${name}.${value}`),
    ),
    ...NU_PAL_LEVELS.map((level) => `NUTRITION.PAL.${level}`),
    ...NU_SKINFOLD_SITES.map((site) => `NUTRITION.SKINFOLD.${site}`),
    ...[1, 2, 3, 4, 5, 6, 7].map((day) => `NUTRITION.DAY.${day}`),
    ...ERROR_CODES.map((code) => `NUTRITION.ERR.${code}`),
  ];
}

describe('nutrition translations', () => {
  it('finds the keys of the feature', () => {
    expect(interfaceKeys().length).toBeGreaterThan(300);
    expect(interfaceKeys()).toContain('NAV.NUTRITION');
    expect(interfaceKeys()).toContain('PAGE_TITLE.NUTRITION_PORTAL');
    expect(interfaceKeys()).toContain('NUTRITION.PLAN.publish');
    expect(interfaceKeys()).toContain('NUTRITION.FIELD.weight_kg');
    expect(interfaceKeys()).toContain('NUTRITION.METRIC.phase_angle_percentile');
    expect(catalogKeys()).toContain('NUTRITION.V.MEAL_SLOT.morning_snack');
    expect(catalogKeys()).toContain('NUTRITION.V.JURISDICTION.CH');
    expect(new Set(catalogKeys()).size).toBe(catalogKeys().length);
  });

  it('adds no string to the frontend: the sources of the feature carry no dictionary', () => {
    for (const { file, text } of sources()) {
      expect(text, file).not.toMatch(/translations?\s*[:=]\s*\{\s*['"]?(it|en|de|fr)['"]?\s*:/);
    }
  });

  it('uses the error codes of the API only through the dictionary', () => {
    const used = new Set<string>();
    for (const { text } of sources()) {
      for (const match of text.matchAll(/NUTRITION\.ERR\.([a-z_0-9]+)/g)) {
        used.add(match[1]);
      }
    }

    expect([...used].filter((code) => !ERROR_CODES.includes(code))).toEqual([]);
  });

  for (const language of SEEDED_LANGUAGES) {
    it.skipIf(!hasSeededDictionaries)(`has every key in the seeded ${language} dictionary`, () => {
      const dictionary = seededDictionaries[language] ?? {};
      const missing = [...interfaceKeys(), ...catalogKeys()].filter(
        (key) => !(key in dictionary) || dictionary[key].trim() === '',
      );

      expect(missing).toEqual([]);
    });
  }

  const apiRoot = process.env['API_ROOT'] ?? resolve(process.cwd(), '..', 'web-api');
  const seederPath = resolve(apiRoot, SEEDER);

  it.skipIf(!existsSync(seederPath))(
    'has all four locales for every key in the nutrition seeder file',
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
      const missing = interfaceKeys().filter((key) => !entries.has(key));
      const foreign = [...entries.keys()].filter((key) => CATALOG_FAMILIES.test(key));

      expect(incomplete).toEqual([]);
      expect(missing).toEqual([]);
      expect(foreign).toEqual([]);
    },
  );
});

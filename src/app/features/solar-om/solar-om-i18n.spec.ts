import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const GROUPS: Record<string, string[]> = {
  plantType: ['utility_scale', 'ci_rooftop', 'bess'],
  elementStatus: ['operational', 'fault', 'curtailed_dso', 'maintenance'],
  defectType: [
    'hot_spot_delta_t_gt_20c',
    'bypass_diode_short_open_substring',
    'junction_box_overheating',
    'broken_glass_delamination_snail_trails',
    'pid_potential_induced_degradation',
    'open_string',
  ],
  iecClass: ['iec_class_1', 'iec_class_2', 'iec_class_3'],
  rmaStatus: ['none', 'draft', 'submitted', 'accepted', 'rejected'],
  campaignType: ['panel_washing', 'vegetation_mowing'],
  cleaningMethod: ['ro_water_rotating_brushes', 'autonomous_robot', 'manual_osmosis'],
  campaignStatus: ['proposed', 'scheduled', 'executed', 'certified', 'cancelled'],
  complianceType: [
    'spi_relay_test_5years_cei016_021',
    'annual_customs_declaration_adm',
    'customs_license_fee_adm',
    'customs_fiscal_meter_calibration_3years_adm',
    'gse_fuel_mix_and_incentive_compliance',
    'ch_oibt_esti_periodic_inspection',
    'ch_pronovo_ric_ru_compliance',
  ],
  complianceStatus: ['compliant', 'expiring_soon', 'overdue', 'submitted'],
  workOrderStatus: ['open', 'in_progress', 'done', 'cancelled'],
  slaStatus: ['ok', 'below', 'no_data'],
  moduleState: ['healthy', 'hot_spot', 'bypass_diode', 'pid_delamination', 'open_string'],
  error: [
    'generic',
    'plant_not_found',
    'string_not_found',
    'thermography_report_empty',
    'thermography_defect_type_invalid',
    'defect_not_mapped',
    'defect_not_claimable',
    'module_out_of_warranty',
    'defect_work_order_exists',
    'campaign_not_found',
    'campaign_invalid_transition',
    'campaign_not_washing',
    'campaign_not_executed',
    'campaign_insufficient_data',
    'campaign_not_billable',
    'schedule_not_found',
    'schedule_already_completed',
    'schedule_not_completed',
    'customer_contact_required',
    'already_invoiced',
    'billing_amount_required',
    'om_fee_not_configured',
    'sla_nothing_to_settle',
    'sla_period_required',
  ],
};

const PAGES = ['DASHBOARD', 'TWIN', 'THERMOGRAPHY', 'WASHING', 'COMPLIANCE'];

function sourceFiles(): string[] {
  return readdirSync(__dirname).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.endsWith('.testing.ts'),
  );
}

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of sourceFiles()) {
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/['"`](solarOm\.[A-Za-z0-9_.]*[A-Za-z0-9_])['"`]/g)) {
      keys.add(match[1]);
    }
    for (const match of source.matchAll(/['"`]((?:NAV|PAGE_TITLE)\.SOLAR_OM[A-Z_]*)['"`]/g)) {
      keys.add(match[1]);
    }
  }

  return [...keys];
}

function derivedKeys(): string[] {
  return [
    ...Object.entries(GROUPS).flatMap(([group, values]) =>
      values.map((value) => `solarOm.${group}.${value}`),
    ),
    'NAV.SOLAR_OM',
    ...PAGES.map((page) => `NAV.SOLAR_OM_${page}`),
    ...PAGES.map((page) => `PAGE_TITLE.SOLAR_OM_${page}`),
  ];
}

describe('solar O&M translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('PAGE_TITLE.SOLAR_OM_WASHING');
    expect(literalKeys().length).toBeGreaterThan(40);
  });

  it('never falls back to a text written in the sources and ships no copy of its own', () => {
    for (const file of sourceFiles()) {
      const source = readFileSync(join(__dirname, file), 'utf8');
      expect(source, file).not.toMatch(/translateOr\(/);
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

  it.skipIf(!hasSeededDictionaries)('uses the same placeholders in every language', () => {
    const placeholders = (text: string): string =>
      [...text.matchAll(/\{(\w+)\}/g)]
        .map((match) => match[1])
        .sort()
        .join(',');

    for (const key of [...new Set([...literalKeys(), ...derivedKeys()])]) {
      const variants = new Set(
        SEEDED_LANGUAGES.map((language) => placeholders(seededDictionaries[language]?.[key] ?? '')),
      );

      expect(variants.size, `${key} has different placeholders per language`).toBe(1);
    }
  });
});

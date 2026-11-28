import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasSeededDictionaries,
  SEEDED_LANGUAGES,
  seededDictionaries,
} from '../../../testing/seeded-dictionaries';

const GROUPS: Record<string, string[]> = {
  country: ['IT', 'CH'],
  apiaryType: ['stationary', 'nomadic'],
  hiveType: ['dadant_blatt', 'langstroth', 'top_bar', 'nucleus', 'mating_nucleus'],
  hiveOrigin: ['swarm_capture', 'split', 'purchase'],
  hiveStatus: ['active', 'orphaned', 'queenless_cell', 'united', 'dead', 'sold'],
  queenColor: ['white', 'yellow', 'red', 'green', 'blue'],
  queenStatus: ['present_laying', 'virgin', 'supersedure', 'missing'],
  geneticLine: ['ligustica', 'carnica', 'buckfast', 'mellifera', 'hybrid'],
  origin: [
    'acacia',
    'chestnut',
    'linden',
    'alpine_rhododendron',
    'wildflower',
    'citrus',
    'sulla',
    'eucalyptus',
    'honeydew',
  ],
  treatmentProduct: [
    'oxalic_acid_sublimated',
    'oxalic_acid_trickled',
    'thymol',
    'formic_acid',
    'amitraz',
    'flumethrin',
    'tau_fluvalinate',
    'brood_interruption',
  ],
  countType: ['natural', 'post_treatment'],
  censusStatus: ['draft', 'submitted'],
  movementKind: ['nomadism', 'sale', 'purchase'],
  movementSubject: ['hives', 'swarms', 'nuclei', 'queens'],
  movementStatus: ['planned', 'in_transit', 'completed', 'cancelled'],
  productKind: ['honey', 'beeswax', 'propolis', 'royal_jelly', 'live_bees', 'non_food'],
  saleChannel: ['direct', 'wholesale'],
  taxRegime: ['special_agricultural', 'exemption', 'ordinary', 'standard'],
  feedingType: ['syrup', 'candy'],
  quality: ['ok', 'warning', 'critical', 'unknown'],
  alert: ['swarming_risk', 'queenless', 'weak_colony', 'old_queen'],
  warning: ['moisture_warning', 'moisture_critical', 'hmf_warning', 'hmf_critical'],
  taxNote: [
    'ch_reduced_rate',
    'ch_standard_rate',
    'it_ordinary_rate',
    'it_exempt_art34_c6',
    'it_exemption_threshold_exceeded',
    'it_special_agricultural',
  ],
  error: [
    'generic',
    'apiary_has_hives',
    'batch_inspection_incomplete',
    'trace_reference_required',
    'tax_regime_invalid',
    'census_submitted',
    'intake_not_found',
    'intake_already_extracted',
    'intake_origin_mixed',
    'batch_not_marketable',
    'batch_exhausted',
    'movement_destination_required',
    'movement_flora_required',
    'movement_counterpart_required',
    'movement_same_apiary',
    'movement_quantity_exceeds_hives',
    'movement_invalid_transition',
    'packaging_product_not_found',
    'jar_lot_not_found',
    'treatment_hives_required',
    'treatment_hive_outside_apiary',
    'supers_blocked_by_withdrawal',
    'harvest_blocked_by_withdrawal',
  ],
};

/** Keys written in full in the sources of the feature (code and templates, not the specs). */
function literalKeys(): string[] {
  const keys = new Set<string>();

  for (const file of readdirSync(__dirname)) {
    if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
      continue;
    }
    const source = readFileSync(join(__dirname, file), 'utf8');
    for (const match of source.matchAll(/['"`](beekeeping\.[A-Za-z0-9_.]*[A-Za-z0-9_])['"`]/g)) {
      keys.add(match[1]);
    }
    for (const match of source.matchAll(/['"`]((?:NAV|PAGE_TITLE)\.BEEKEEPING[A-Z_]*)['"`]/g)) {
      keys.add(match[1]);
    }
  }

  return [...keys];
}

function derivedKeys(): string[] {
  return [
    ...Object.entries(GROUPS).flatMap(([group, values]) =>
      values.map((value) => `beekeeping.${group}.${value}`),
    ),
    'NAV.BEEKEEPING',
    'NAV.BEEKEEPING_DASHBOARD',
    'NAV.BEEKEEPING_HIVES',
    'NAV.BEEKEEPING_VARROA',
    'NAV.BEEKEEPING_COMPLIANCE',
    'NAV.BEEKEEPING_HONEY',
    'NAV.BEEKEEPING_TAX',
    'PAGE_TITLE.BEEKEEPING_DASHBOARD',
    'PAGE_TITLE.BEEKEEPING_HIVES',
    'PAGE_TITLE.BEEKEEPING_VARROA',
    'PAGE_TITLE.BEEKEEPING_COMPLIANCE',
    'PAGE_TITLE.BEEKEEPING_HONEY',
    'PAGE_TITLE.BEEKEEPING_TAX',
  ];
}

describe('beekeeping translations', () => {
  it('finds the keys of the feature', () => {
    expect(literalKeys()).toContain('beekeeping.field.botanicalOrigin');
    expect(literalKeys()).toContain('beekeeping.inspection.title');
    expect(literalKeys()).toContain('PAGE_TITLE.BEEKEEPING_HONEY');
    expect(literalKeys().length).toBeGreaterThan(150);
  });

  it('never falls back to a text written in the sources and ships no copy of its own', () => {
    for (const file of readdirSync(__dirname)) {
      if (!file.endsWith('.ts') || file.endsWith('.spec.ts') || file.endsWith('.testing.ts')) {
        continue;
      }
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

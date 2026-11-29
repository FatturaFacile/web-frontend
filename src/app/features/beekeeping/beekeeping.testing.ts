import { signal } from '@angular/core';
import { vi } from 'vitest';
import { BeApiary, BeBatch, BeHive, BeLookups, BeMapData, BeTrace } from '@core';

/** Fixtures shared by the specs of the beekeeping feature. */

export const wrap = <T>(data: T, meta?: object) => ({
  success: true,
  message: 'ok',
  data,
  ...(meta ? { meta } : {}),
});

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
}

export const lookups: BeLookups = {
  countries: ['IT', 'CH'],
  apiary_types: ['stationary', 'nomadic'],
  hive_types: ['dadant_blatt', 'langstroth', 'top_bar', 'nucleus', 'mating_nucleus'],
  hive_origins: ['swarm_capture', 'split', 'purchase'],
  hive_statuses: ['active', 'orphaned', 'queenless_cell', 'united', 'dead', 'sold'],
  queen_statuses: ['present_laying', 'virgin', 'supersedure', 'missing'],
  genetic_lines: ['ligustica', 'carnica', 'buckfast', 'mellifera', 'hybrid'],
  botanical_origins: [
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
  treatment_products: [
    { value: 'oxalic_acid_sublimated', substance: 'oxalic_acid', withdrawal_days: 0 },
    { value: 'amitraz', substance: 'amitraz', withdrawal_days: 30 },
  ],
  movement_kinds: ['nomadism', 'sale', 'purchase'],
  movement_subjects: ['hives', 'swarms', 'nuclei', 'queens'],
  movement_statuses: ['planned', 'in_transit', 'completed', 'cancelled'],
  product_kinds: ['honey', 'beeswax', 'propolis', 'royal_jelly', 'live_bees', 'non_food'],
  sale_channels: ['direct', 'wholesale'],
  tax_regimes: ['special_agricultural', 'exemption', 'ordinary', 'standard'],
  feeding_types: ['syrup', 'candy'],
  varroa_count_types: ['natural', 'post_treatment'],
  queen_colors: { '1': 'white', '2': 'yellow', '3': 'red', '4': 'green', '5': 'blue' },
  jar_formats_g: [250, 500, 1000],
  parameters: {
    foraging_radius_m: 3000,
    moisture_warning: 18,
    moisture_limit: 20,
    hmf_warning: 30,
    hmf_limit: 40,
    best_before_months: 24,
    census: { IT: { start: '11-01', end: '12-31' }, CH: { start: '11-01', end: '12-31' } },
    ch_reduced_rate: 2.6,
    ch_standard_rate: 8.1,
  },
};

export function apiary(id: string, overrides: Partial<BeApiary> = {}): BeApiary {
  return {
    id,
    code: id.toUpperCase(),
    name: `Apiary ${id}`,
    country: 'IT',
    municipality: 'Bergamo',
    province_canton: 'BG',
    registry_code: '012BG123',
    apiary_type: 'stationary',
    latitude: 45.7,
    longitude: 9.67,
    altitude_m: 250,
    foraging_radius_m: 3000,
    flora_notes: null,
    blooming_calendar: null,
    weather_notes: null,
    is_active: true,
    ...overrides,
  };
}

export function hive(id: string, overrides: Partial<BeHive> = {}): BeHive {
  return {
    id,
    apiary_id: 'a-1',
    code: id.toUpperCase(),
    qr_token: `token-${id}`,
    hive_type: 'dadant_blatt',
    origin: 'split',
    status: 'active',
    is_nucleus: false,
    queen_year: 2025,
    queen_marking_color: 'blue',
    queen_clipped: false,
    queen_genetic_line: 'ligustica',
    queen_breeder: null,
    queen_pedigree_ref: null,
    queen_status: 'present_laying',
    brood_frames: 6,
    store_frames: 4,
    supers_count: 1,
    strength_score: 4,
    temperament: null,
    installed_on: null,
    notes: null,
    withdrawal_lock: null,
    alerts: [],
    ...overrides,
  };
}

export const mapData: BeMapData = {
  apiaries: [
    {
      id: 'a-1',
      code: 'A-1',
      name: 'Prato',
      country: 'IT',
      apiary_type: 'stationary',
      latitude: 45.7,
      longitude: 9.67,
      foraging_radius_m: 3000,
      hive_count: 5,
      locked_hives: 1,
      overlap_count: 1,
    },
    {
      id: 'a-2',
      code: 'A-2',
      name: 'Bosco',
      country: 'IT',
      apiary_type: 'stationary',
      latitude: 45.71,
      longitude: 9.68,
      foraging_radius_m: 3000,
      hive_count: 3,
      locked_hives: 0,
      overlap_count: 1,
    },
    {
      id: 'a-3',
      code: 'A-3',
      name: 'Senza GPS',
      country: 'IT',
      apiary_type: 'nomadic',
      latitude: null,
      longitude: null,
      foraging_radius_m: 3000,
      hive_count: 2,
      locked_hives: 0,
      overlap_count: 0,
    },
  ],
  overlaps: [{ apiary_id: 'a-1', other_apiary_id: 'a-2', distance_m: 1400, overlap_percent: 76.7 }],
};

export function batch(id: string, overrides: Partial<BeBatch> = {}): BeBatch {
  return {
    id,
    lot_code: 'HNY-2026-ACA-001',
    extracted_on: '2026-06-01',
    botanical_origin: 'acacia',
    extracted_kg: '60.00',
    hives_harvested: 2,
    yield_per_hive_kg: 30,
    tank_code: null,
    decanted_on: null,
    moisture_pct: null,
    hmf_mg_kg: null,
    moisture_status: 'unknown',
    hmf_status: 'unknown',
    quality_warnings: [],
    is_marketable: true,
    organoleptic_notes: null,
    process_notes: null,
    jarred_kg: 0,
    intakes: [],
    jarring_runs: [],
    ...overrides,
  };
}

export const backwardTrace: BeTrace = {
  direction: 'backward',
  jar_lot: {
    id: 'j-1',
    jar_lot_code: 'HNY-2026-ACA-001-500-01',
    jarred_on: '2026-06-10',
    jar_format_g: 500,
    jars_count: 20,
    best_before: '2028-06-10',
    origin_country: 'IT',
  },
  batch: {
    id: 'b-1',
    lot_code: 'HNY-2026-ACA-001',
    extracted_on: '2026-06-01',
    botanical_origin: 'acacia',
    extracted_kg: '60.00',
    tank_code: 'MAT-9',
    moisture_pct: '18.4',
    hmf_mg_kg: '12.0',
    quality_warnings: ['moisture_warning'],
    intakes: [
      {
        id: 'i-1',
        harvested_on: '2026-05-20',
        botanical_origin: 'acacia',
        supers_count: 4,
        net_weight_kg: '60.00',
        apiary: { id: 'a-1', code: 'A-1', name: 'Prato', registry_code: '012BG123' },
        last_treatments: [
          {
            id: 't-1',
            product: 'amitraz',
            treatment_date: '2026-03-01',
            withdrawal_end_date: '2026-03-31',
            drug_batch: 'LOT-77',
            withdrawal_respected: true,
          },
        ],
      },
    ],
    jar_lots: [],
  },
};

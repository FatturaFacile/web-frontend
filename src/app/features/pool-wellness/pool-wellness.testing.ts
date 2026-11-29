import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  PwAsset,
  PwCampaignPreview,
  PwChemistryLog,
  PwContract,
  PwDashboard,
  PwDictionary,
  PwDosingRule,
  PwEnvelope,
  PwEvaluation,
  PwInstallation,
  PwPageMeta,
  PwPendingBillingGroup,
  PwRegisterData,
  PwRegisterEntry,
  PwVisit,
  PwVisitReport,
  PwWeeklyRoute,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const pageMeta: PwPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: PwPageMeta): PwEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function dictionary(): PwDictionary {
  return {
    locale: 'en',
    texts: {},
    catalogs: {
      installation_types: ['RESIDENTIAL_POOL', 'SPA_WELLNESS'],
      lining_types: ['REINFORCED_PVC'],
      circulation_types: ['SKIMMER'],
      filter_media: ['QUARTZ_SAND'],
      disinfection_systems: ['LIQUID_CHLORINE'],
      standard_profiles: ['NONE_PRIVATE', 'UNI_10637_CLASS_A', 'SIA_385_9'],
      spa_features: ['SAUNA'],
      asset_types: ['PUMP'],
      contract_types: ['FIXED_ALL_INCLUSIVE'],
      contract_tiers: ['BASIC', 'STANDARD', 'PREMIUM'],
      contract_statuses: ['DRAFT', 'ACTIVE'],
      visit_frequencies: ['WEEKLY', 'BIWEEKLY'],
      visit_types: ['OPENING', 'WEEKLY'],
      visit_statuses: ['PLANNED', 'COMPLETED', 'CANCELLED'],
      water_balance_states: ['CORROSIVE', 'BALANCED', 'SCALE_FORMING'],
      compliance_statuses: ['COMPLIANT', 'WARNING', 'NON_COMPLIANT_CRITICAL'],
      reading_sources: ['MANUAL', 'PHOTOMETER', 'TELEMETRY'],
      register_entry_types: ['WATER_TEST', 'FILTER_BACKWASH'],
      dosing_targets: ['PH_DOWN', 'FREE_CHLORINE_UP'],
      calculation_modes: ['PER_DELTA'],
      photo_kinds: ['BEFORE', 'AFTER'],
      billing_statuses: ['INCLUDED', 'PENDING_INVOICE', 'INVOICED'],
      campaign_types: ['OPENING', 'WINTERIZING', 'WEEKLY_ROUTE'],
      parameters: [
        { key: 'ph', unit: '', decimals: 2 },
        { key: 'free_chlorine_mg_l', unit: 'mg/l', decimals: 2 },
        { key: 'total_chlorine_mg_l', unit: 'mg/l', decimals: 2 },
        { key: 'combined_chlorine_mg_l', unit: 'mg/l', decimals: 2 },
        { key: 'cyanuric_acid_mg_l', unit: 'mg/l', decimals: 0 },
        { key: 'total_alkalinity_tac_mg_l', unit: 'mg/l', decimals: 0 },
        { key: 'calcium_hardness_th_mg_l', unit: 'mg/l', decimals: 0 },
        { key: 'redox_potential_mv', unit: 'mV', decimals: 0 },
        { key: 'salinity_g_l', unit: 'g/l', decimals: 1 },
        { key: 'tds_mg_l', unit: 'mg/l', decimals: 0 },
        { key: 'water_temperature_celsius', unit: '°C', decimals: 1 },
        { key: 'ambient_temperature_celsius', unit: '°C', decimals: 1 },
      ],
      standards: {
        UNI_10637_CLASS_A: {
          region: 'IT',
          ranges: {
            ph: {
              min: 6.5,
              max: 7.5,
              ideal_min: 7.0,
              ideal_max: 7.4,
              critical_min: 6.0,
              critical_max: 8.0,
            },
          },
        },
      },
      chemicals: [
        {
          code: 'PH_MINUS_GRANULES',
          target: 'PH_DOWN',
          default_unit: 'G',
          concentration_percent: null,
        },
        {
          code: 'SODIUM_HYPOCHLORITE_12',
          target: 'FREE_CHLORINE_UP',
          default_unit: 'ML',
          concentration_percent: 12,
        },
      ],
      checklists: {
        OPENING: ['COVER_REMOVAL', 'FILTER_BACKWASH', 'WATER_TESTING'],
        WEEKLY: ['BOTTOM_VACUUMING', 'WATER_TESTING'],
        BIWEEKLY: ['WATER_TESTING'],
        WINTERIZING: ['COVER_INSTALLATION'],
        SHOCK: ['CHEMICAL_DOSING'],
        EXTRA: [],
      },
    },
  };
}

export function installation(id: string, overrides: Partial<PwInstallation> = {}): PwInstallation {
  return {
    id,
    code: `P-${id}`,
    name: `Villa Rossi ${id}`,
    installation_type: 'RESIDENTIAL_POOL',
    customer_id: 'c-1',
    customer_name: 'Mario Rossi',
    address_line: 'Via Lago 1',
    postal_code: '6900',
    municipality: 'Lugano',
    province_or_canton: 'TI',
    country: 'CH',
    zone: 'Lugano Nord',
    latitude: null,
    longitude: null,
    default_technician_id: null,
    crew_label: null,
    volume_cubic_meters: 50,
    surface_square_meters: 25,
    min_depth_m: 1,
    max_depth_m: 1.8,
    target_water_temperature_celsius: 28,
    lining_type: 'REINFORCED_PVC',
    circulation_type: 'SKIMMER',
    spa_features: [],
    filter_diameter_mm: 600,
    filter_media: 'QUARTZ_SAND',
    filter_media_replacement_due: null,
    pump_flow_rate_m3h: 10,
    turnover_hours: 5,
    disinfection_system: 'SALT_ELECTROLYSIS',
    has_heat_pump: false,
    has_winter_cover: true,
    has_dosing_control_unit: false,
    dosing_controller_metadata: null,
    standard_profile: 'SIA_385_9',
    is_active: true,
    notes: null,
    assets_count: 2,
    last_log: {
      logged_at: '2028-06-01T08:00:00Z',
      compliance_status: 'WARNING',
      lsi_state: 'BALANCED',
    },
    created_at: '2028-01-01T08:00:00Z',
    ...overrides,
  };
}

export function asset(id: string, overrides: Partial<PwAsset> = {}): PwAsset {
  return {
    id,
    installation_id: 'i-1',
    asset_type: 'PUMP',
    name: `Pump ${id}`,
    manufacturer: 'Speck',
    model: 'Badu 90',
    serial_number: 'SN-1',
    installed_on: '2027-04-01',
    warranty_expires_on: '2099-04-01',
    maintenance_interval_months: 12,
    next_maintenance_due: '2028-04-01',
    replacement_interval_months: 96,
    replacement_due_on: null,
    notes: null,
    warranty_active: true,
    maintenance_overdue: false,
    ...overrides,
  };
}

export function contract(id: string, overrides: Partial<PwContract> = {}): PwContract {
  return {
    id,
    number: `CT-${id}`,
    installation_id: 'i-1',
    installation_name: 'Villa Rossi',
    customer_id: 'c-1',
    contract_type: 'FIXED_ALL_INCLUSIVE',
    contract_tier: 'STANDARD',
    status: 'ACTIVE',
    season_year: 2028,
    starts_on: '2028-01-01',
    ends_on: '2028-12-31',
    price_net: 1800,
    vat_rate: 8.1,
    currency: 'CHF',
    includes_opening: true,
    includes_winterizing: true,
    weekly_visits_count: 1,
    visit_frequency: 'WEEKLY',
    shock_treatments_included: 2,
    chemicals_included: true,
    bills_extra_consumables: false,
    notes: null,
    visits_planned: 20,
    visits_completed: 5,
    ...overrides,
  };
}

export function rule(id: string, overrides: Partial<PwDosingRule> = {}): PwDosingRule {
  return {
    id,
    code: `RULE-${id}`,
    chemical_code: 'PH_MINUS_GRANULES',
    product_id: null,
    product_name: null,
    concentration_percent: null,
    target: 'PH_DOWN',
    calculation_mode: 'PER_DELTA',
    amount_per_m3: 10,
    per_delta: 1,
    unit: 'G',
    is_active: true,
    is_global: false,
    ...overrides,
  };
}

export function evaluation(overrides: Partial<PwEvaluation> = {}): PwEvaluation {
  return {
    volume_cubic_meters: 50,
    standard_profile: 'UNI_10637_CLASS_A',
    disinfection_system: 'LIQUID_CHLORINE',
    readings: {
      ph: 7.9,
      free_chlorine_mg_l: 0.4,
      total_chlorine_mg_l: 0.9,
      combined_chlorine_mg_l: 0.5,
    },
    tds_estimated: true,
    lsi: {
      value: 0.45,
      ph_saturation: 7.4,
      state: 'SCALE_FORMING',
      factors: { a: 0.1, b: 0.2, c: 1.5, d: 12 },
    },
    compliance: {
      status: 'NON_COMPLIANT_CRITICAL',
      parameters: [
        {
          key: 'ph',
          value: 7.9,
          unit: '',
          status: 'NON_COMPLIANT_CRITICAL',
          min: 6.5,
          max: 7.5,
          ideal_min: 7.0,
          ideal_max: 7.4,
        },
        {
          key: 'free_chlorine_mg_l',
          value: 0.4,
          unit: 'mg/l',
          status: 'WARNING',
          min: 0.5,
          max: 1.5,
          ideal_min: 0.7,
          ideal_max: 1.2,
        },
      ],
    },
    corrective_actions: [
      { code: 'ADJUST_PH_DOWN', severity: 'CRITICAL', params: { ph: 7.9, target: 7.2 } },
    ],
    dosing: [
      {
        rule_id: 'r-1',
        chemical_code: 'PH_MINUS_GRANULES',
        product_id: null,
        product_name: null,
        target: 'PH_DOWN',
        calculation_mode: 'PER_DELTA',
        delta: 0.7,
        amount: 350,
        unit: 'G',
        display_amount: 0.35,
        display_unit: 'kg',
        instruction_key: 'POOL.DOSE.PH_DOWN',
        params: { amount: 350, unit: 'G', from: 7.9, to: 7.2, volume: 50, delta: 0.7 },
      },
    ],
    ...overrides,
  };
}

export function chemistryLog(id: string, overrides: Partial<PwChemistryLog> = {}): PwChemistryLog {
  return {
    id,
    installation_id: 'i-1',
    installation_name: 'Villa Rossi',
    visit_id: null,
    logged_at: '2028-06-01T08:00:00Z',
    source: 'MANUAL',
    device_id: null,
    notes: null,
    readings: { ph: 7.4, free_chlorine_mg_l: 1 },
    lsi: { value: 0.1, ph_saturation: 7.3, state: 'BALANCED', factors: null },
    compliance_status: 'COMPLIANT',
    evaluation: null,
    operator_name: 'Luca',
    ...overrides,
  };
}

export function visit(id: string, overrides: Partial<PwVisit> = {}): PwVisit {
  return {
    id,
    number: `V-${id}`,
    installation_id: 'i-1',
    installation_name: 'Villa Rossi',
    zone: 'Lugano Nord',
    municipality: 'Lugano',
    postal_code: '6900',
    contract_id: 'ct-1',
    visit_type: 'WEEKLY',
    status: 'PLANNED',
    scheduled_date: '2028-06-05',
    completed_at: null,
    technician_id: null,
    technician_name: null,
    crew_label: null,
    checklist: [],
    technician_notes: null,
    backwash_performed: false,
    water_makeup_m3: null,
    photos: [],
    consumables: [],
    chemistry_log: null,
    ...overrides,
  };
}

export function dashboard(overrides: Partial<PwDashboard> = {}): PwDashboard {
  return {
    active_contracts: 12,
    pending_openings: 4,
    pending_winterizations: 3,
    non_compliant_count: 1,
    installations_total: 30,
    non_compliant_installations: [
      {
        installation_id: 'i-1',
        installation_name: 'Villa Rossi',
        compliance_status: 'NON_COMPLIANT_CRITICAL',
        logged_at: '2028-06-01T08:00:00Z',
      },
    ],
    weekly_route: {
      week_start: '2028-06-05',
      week_end: '2028-06-11',
      planned: 8,
      completed: 2,
      progress_percent: 25,
    },
    ...overrides,
  };
}

export function weeklyRoute(overrides: Partial<PwWeeklyRoute> = {}): PwWeeklyRoute {
  return {
    week_start: '2028-06-05',
    week_end: '2028-06-11',
    totals: { planned: 2, completed: 1, progress_percent: 50 },
    zones: [
      {
        zone: 'Lugano Nord',
        planned: 2,
        completed: 1,
        visits: [visit('v-1'), visit('v-2', { status: 'COMPLETED' })],
      },
    ],
    ...overrides,
  };
}

export function campaignPreview(overrides: Partial<PwCampaignPreview> = {}): PwCampaignPreview {
  return {
    total: 1,
    visits: [
      {
        installation_id: 'i-1',
        installation_name: 'Villa Rossi',
        zone: 'Lugano Nord',
        postal_code: '6900',
        municipality: 'Lugano',
        scheduled_date: '2028-04-03',
        visit_type: 'OPENING',
      },
    ],
    skipped: [
      {
        installation_id: 'i-2',
        installation_name: 'Villa Bianchi',
        reason_code: 'NO_ACTIVE_CONTRACT',
      },
    ],
    ...overrides,
  };
}

export function billingGroups(): PwPendingBillingGroup[] {
  return [
    {
      customer_id: 'c-1',
      customer_name: 'Mario Rossi',
      invoice_channel: 'QR_BILL',
      lines: [
        {
          visit_id: 'v-1',
          visit_number: 'V-1',
          description: 'Chlorine tablets',
          quantity: 2,
          unit: 'KG',
          unit_price: 12.5,
          total_net: 25,
        },
      ],
      total_net: 25,
    },
  ];
}

export function visitReport(overrides: Partial<PwVisitReport> = {}): PwVisitReport {
  return {
    number: 'V-1',
    visit_type: 'WEEKLY',
    scheduled_date: '2028-06-05',
    completed_at: '2028-06-05T10:00:00Z',
    installation: {
      name: 'Villa Rossi',
      address: 'Via Lago 1, Lugano',
      volume_cubic_meters: 50,
      standard_profile: 'SIA_385_9',
    },
    customer_name: 'Mario Rossi',
    technician_name: 'Luca',
    readings: { ph: 7.4 },
    lsi: { value: 0.1, ph_saturation: 7.3, state: 'BALANCED', factors: null },
    compliance: {
      status: 'COMPLIANT',
      parameters: [
        {
          key: 'ph',
          value: 7.4,
          unit: '',
          status: 'COMPLIANT',
          min: 6.8,
          max: 7.6,
          ideal_min: null,
          ideal_max: null,
        },
      ],
    },
    corrective_actions: [],
    chemicals_added: [{ description: 'pH minus', quantity: 200, unit: 'G' }],
    tasks: [
      { code: 'WATER_TESTING', done: true },
      { code: 'BOTTOM_VACUUMING', done: false },
    ],
    photos: [],
    notes: null,
    ...overrides,
  };
}

export function registerEntry(
  id: string,
  overrides: Partial<PwRegisterEntry> = {},
): PwRegisterEntry {
  return {
    id,
    entry_type: 'WATER_TEST',
    recorded_at: '2028-06-01T08:00:00Z',
    installation_id: 'i-1',
    installation_name: 'Villa Rossi',
    standard_profile: 'SIA_385_9',
    compliance_status: 'WARNING',
    readings: { ph: 7.9, free_chlorine_mg_l: 1 },
    out_of_spec_parameters: ['ph'],
    lsi_state: 'SCALE_FORMING',
    quantity_m3: null,
    notes: null,
    corrective_actions: [],
    operator_name: 'Luca',
    origin: 'CHEMISTRY_LOG',
    ...overrides,
  };
}

export function registerData(): PwRegisterData {
  return {
    summary: {
      entries_total: 2,
      out_of_spec_total: 1,
      backwash_total: 1,
      water_makeup_m3_total: 3.5,
      standard_profile: null,
    },
    entries: [
      registerEntry('e-1'),
      registerEntry('e-2', {
        entry_type: 'FILTER_BACKWASH',
        compliance_status: null,
        readings: null,
        out_of_spec_parameters: [],
        lsi_state: null,
        origin: 'ENTRY',
      }),
    ],
  };
}

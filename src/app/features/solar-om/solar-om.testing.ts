import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  SoCompliance,
  SoLookups,
  SoMapModule,
  SoPlant,
  SoPortfolio,
  SoSoiling,
  SoThermoMap,
  SoTwin,
} from '@core';

/** Fixtures shared by the specs of the solar O&M feature. */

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

export const lookups: SoLookups = {
  country: ['IT', 'CH'],
  plant_type: ['utility_scale', 'ci_rooftop', 'bess'],
  tracker_type: ['fixed', 'single_axis_tracker'],
  node_type: ['subfield', 'cabin'],
  element_kind: ['inverter', 'mppt', 'string'],
  element_status: ['operational', 'fault', 'curtailed_dso', 'maintenance'],
  defect_type: [
    'hot_spot_delta_t_gt_20c',
    'bypass_diode_short_open_substring',
    'junction_box_overheating',
    'broken_glass_delamination_snail_trails',
    'pid_potential_induced_degradation',
    'open_string',
  ],
  iec_class: ['iec_class_1', 'iec_class_2', 'iec_class_3'],
  rma_status: ['none', 'draft', 'submitted', 'accepted', 'rejected'],
  campaign_type: ['panel_washing', 'vegetation_mowing'],
  cleaning_method: ['ro_water_rotating_brushes', 'autonomous_robot', 'manual_osmosis'],
  campaign_status: ['proposed', 'scheduled', 'executed', 'certified', 'cancelled'],
  compliance_type: [
    'spi_relay_test_5years_cei016_021',
    'annual_customs_declaration_adm',
    'customs_license_fee_adm',
    'customs_fiscal_meter_calibration_3years_adm',
    'gse_fuel_mix_and_incentive_compliance',
    'ch_oibt_esti_periodic_inspection',
    'ch_pronovo_ric_ru_compliance',
  ],
  compliance_status: ['compliant', 'expiring_soon', 'overdue', 'submitted'],
  work_order_type: ['module_replacement'],
  work_order_priority: ['normal'],
  work_order_status: ['open', 'in_progress', 'done', 'cancelled'],
  billing_source: ['om_fee', 'sla_settlement', 'washing_campaign', 'compliance_service'],
  thresholds: {
    irradiance_threshold_wm2: 50,
    string_deviation_threshold_pct: 10,
    max_water_conductivity_us_cm: 50,
    expiring_soon_days: 60,
    class_2_min_delta_t: 10,
    class_3_min_delta_t: 20,
  },
};

export function plant(id: string, overrides: Partial<SoPlant> = {}): SoPlant {
  return {
    id,
    code: id.toUpperCase(),
    name: `Plant ${id}`,
    country: 'IT',
    plant_type: 'utility_scale',
    municipality: 'Foggia',
    nominal_power_kwp: 14000,
    bess_capacity_kwh: 0,
    design_pr_percent: 82,
    guaranteed_availability_percent: 98.5,
    energy_tariff: 0.1,
    currency: 'EUR',
    washing_cost_per_kwp: 0.25,
    om_monthly_fee: 7700,
    adm_officina_elettrica: true,
    customer_contact_id: 'c-1',
    ...overrides,
  };
}

export const portfolio: SoPortfolio = {
  window_days: 30,
  kpis: {
    managed_mwp: 127.286,
    bess_mwh: 133,
    plants: 2,
    weighted_pr: 79.47,
    availability_percent: 97.058,
    plants_below_sla: 1,
    lost_production_kwh: 4200,
    lost_production_cost: { EUR: 420.5, CHF: 80 },
    active_alerts: 3,
    critical_deadlines: 2,
    soiling_alerts: 1,
  },
  plants: [
    {
      id: 'p-1',
      code: 'IT-UTL-001',
      name: 'Parco solare 1',
      country: 'IT',
      plant_type: 'utility_scale',
      nominal_power_kwp: 14000,
      bess_capacity_kwh: 0,
      performance_ratio: 82.77,
      availability_percent: 99.594,
      guaranteed_availability_percent: 98.5,
      sla_status: 'ok',
      lost_production_kwh: 3948.9,
      lost_production_cost: 375.14,
      currency: 'EUR',
      soiling_alert: true,
    },
    {
      id: 'p-2',
      code: 'CH-CI-004',
      name: 'Tetto industriale 4',
      country: 'CH',
      plant_type: 'ci_rooftop',
      nominal_power_kwp: 600,
      bess_capacity_kwh: 0,
      performance_ratio: 78.1,
      availability_percent: 95.2,
      guaranteed_availability_percent: 98.5,
      sla_status: 'below',
      lost_production_kwh: 251.1,
      lost_production_cost: 80,
      currency: 'CHF',
      soiling_alert: false,
    },
  ],
  deadlines: [
    {
      id: 'd-1',
      plant_id: 'p-2',
      plant_code: 'CH-CI-004',
      compliance_type: 'annual_customs_declaration_adm',
      due_date: '2026-03-31',
      status: 'overdue',
      days_left: -242,
    },
    {
      id: 'd-2',
      plant_id: 'p-1',
      plant_code: 'IT-UTL-001',
      compliance_type: 'customs_license_fee_adm',
      due_date: '2026-12-16',
      status: 'expiring_soon',
      days_left: 18,
    },
  ],
};

export const twin: SoTwin = {
  plant_id: 'p-1',
  subfields: [
    {
      id: 'sf-1',
      code: 'SF1',
      name: 'Subfield 1',
      inverters: [],
      cabins: [
        {
          id: 'cab-1',
          code: 'SF1-CAB1',
          name: 'MV/LV cabin 1.1',
          voltage_kv: 20,
          inverters: [
            {
              id: 'inv-1',
              code: 'INV-01',
              name: null,
              status: 'operational',
              rated_power_kw: 250,
              mppts: [
                {
                  id: 'm-1',
                  code: 'INV-01-MPPT1',
                  status: 'operational',
                  strings: [
                    {
                      id: 's-1',
                      code: 'INV-01-M1-S1',
                      status: 'operational',
                      modules_count: 28,
                      registered_modules: 28,
                      string_kwp: 15.4,
                      expected_impp_a: 9,
                      expected_isc_a: 9.6,
                      last_current_a: 9.02,
                      defects: 1,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  live_loss: { anomalies: [], lost_kw: 0, loss_per_hour: 0, currency: 'EUR' },
};

export function mapModule(position: number, overrides: Partial<SoMapModule> = {}): SoMapModule {
  return {
    id: `mod-${position}`,
    string_id: 's-1',
    string_code: 'INV-01-M1-S1',
    table_code: 'T-01-A',
    row_index: 0,
    col_index: position - 1,
    position,
    serial_number: `SN-${position}`,
    state: 'healthy',
    defect_id: null,
    ...overrides,
  };
}

export const thermoMap: SoThermoMap = {
  inspection: {
    id: 'ins-1',
    code: 'THM-1',
    inspected_on: '2026-11-16',
    standard: 'CEI EN 62446-3',
    defects_count: 2,
    mapped_count: 2,
  },
  counts: { healthy: 2, hot_spot: 1, bypass_diode: 1, pid_delamination: 0, open_string: 0 },
  modules: [
    mapModule(1),
    mapModule(2, { state: 'hot_spot', defect_id: 'def-2' }),
    mapModule(3, { state: 'bypass_diode', defect_id: 'def-3' }),
    mapModule(4),
  ],
  truncated: false,
};

export const soiling: SoSoiling = {
  since: '2026-10-25',
  last_washing: '2026-10-24',
  baseline_pr: 84,
  current_pr: 80.7,
  slope_pr_per_day: -0.098,
  soiling_index_percent: 3.9,
  cumulative_loss_kwh: 40700,
  cumulative_loss_cost: 4477,
  daily_loss_cost: 208,
  washing_cost: 3500,
  break_even: true,
  days_to_break_even: 0,
  currency: 'EUR',
  curve: [
    { date: '2026-11-01', pr_corr: 84, h_poa: 4.2 },
    { date: '2026-11-02', pr_corr: 83.9, h_poa: 4.1 },
    { date: '2026-11-03', pr_corr: 83.8, h_poa: 4.3 },
  ],
};

export function obligation(id: string, overrides: Partial<SoCompliance> = {}): SoCompliance {
  return {
    id,
    plant_id: 'p-1',
    compliance_type: 'spi_relay_test_5years_cei016_021',
    due_date: '2027-03-15',
    days_left: 107,
    last_completed_date: null,
    completed_on: null,
    certificate_number: null,
    assigned_technician: null,
    status: 'compliant',
    submitted_at: null,
    portal_reference: null,
    invoice_id: null,
    plant: { id: 'p-1', code: 'IT-UTL-001', name: 'Parco solare 1', country: 'IT' },
    ...overrides,
  };
}

/** Models of the solar PV and BESS operations and maintenance module (Mod 397). Energies in kWh, power in kWp, ratios in percent. */

export interface SoEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface SoProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number>;
}

export type SoCountry = 'IT' | 'CH';
export type SoPlantType = 'utility_scale' | 'ci_rooftop' | 'bess';
export type SoSlaStatus = 'ok' | 'below' | 'no_data';
export type SoElementStatus = 'operational' | 'fault' | 'curtailed_dso' | 'maintenance';
export type SoDefectType =
  | 'hot_spot_delta_t_gt_20c'
  | 'bypass_diode_short_open_substring'
  | 'junction_box_overheating'
  | 'broken_glass_delamination_snail_trails'
  | 'pid_potential_induced_degradation'
  | 'open_string';
export type SoIecClass = 'iec_class_1' | 'iec_class_2' | 'iec_class_3';
export type SoModuleState =
  'healthy' | 'hot_spot' | 'bypass_diode' | 'pid_delamination' | 'open_string';
export type SoCampaignType = 'panel_washing' | 'vegetation_mowing';
export type SoCleaningMethod = 'ro_water_rotating_brushes' | 'autonomous_robot' | 'manual_osmosis';
export type SoCampaignStatus = 'proposed' | 'scheduled' | 'executed' | 'certified' | 'cancelled';
export type SoComplianceType =
  | 'spi_relay_test_5years_cei016_021'
  | 'annual_customs_declaration_adm'
  | 'customs_license_fee_adm'
  | 'customs_fiscal_meter_calibration_3years_adm'
  | 'gse_fuel_mix_and_incentive_compliance'
  | 'ch_oibt_esti_periodic_inspection'
  | 'ch_pronovo_ric_ru_compliance';
export type SoComplianceStatus = 'compliant' | 'expiring_soon' | 'overdue' | 'submitted';
export type SoWorkOrderStatus = 'open' | 'in_progress' | 'done' | 'cancelled';
export type SoBillingSource =
  'om_fee' | 'sla_settlement' | 'washing_campaign' | 'compliance_service';

export interface SoLookups {
  country: SoCountry[];
  plant_type: SoPlantType[];
  tracker_type: string[];
  node_type: string[];
  element_kind: string[];
  element_status: SoElementStatus[];
  defect_type: SoDefectType[];
  iec_class: SoIecClass[];
  rma_status: string[];
  campaign_type: SoCampaignType[];
  cleaning_method: SoCleaningMethod[];
  campaign_status: SoCampaignStatus[];
  compliance_type: SoComplianceType[];
  compliance_status: SoComplianceStatus[];
  work_order_type: string[];
  work_order_priority: string[];
  work_order_status: SoWorkOrderStatus[];
  billing_source: SoBillingSource[];
  thresholds: {
    irradiance_threshold_wm2: number;
    string_deviation_threshold_pct: number;
    max_water_conductivity_us_cm: number;
    expiring_soon_days: number;
    class_2_min_delta_t: number;
    class_3_min_delta_t: number;
  };
}

export interface SoPlantRow {
  id: string;
  code: string;
  name: string;
  country: SoCountry;
  plant_type: SoPlantType;
  nominal_power_kwp: number;
  bess_capacity_kwh: number;
  performance_ratio: number | null;
  availability_percent: number | null;
  guaranteed_availability_percent: number;
  sla_status: SoSlaStatus;
  lost_production_kwh: number;
  lost_production_cost: number;
  currency: string;
  soiling_alert: boolean;
}

export interface SoDeadline {
  id: string;
  plant_id: string;
  plant_code: string | null;
  compliance_type: SoComplianceType;
  due_date: string;
  status: SoComplianceStatus;
  days_left: number;
}

export interface SoPortfolio {
  window_days: number;
  kpis: {
    managed_mwp: number;
    bess_mwh: number;
    plants: number;
    weighted_pr: number | null;
    availability_percent: number | null;
    plants_below_sla: number;
    lost_production_kwh: number;
    lost_production_cost: Record<string, number>;
    active_alerts: number;
    critical_deadlines: number;
    soiling_alerts: number;
  };
  plants: SoPlantRow[];
  deadlines: SoDeadline[];
}

export interface SoPortfolioFilters {
  country?: SoCountry | null;
  plant_type?: SoPlantType | null;
  sla_status?: SoSlaStatus | null;
  soiling_alert?: boolean;
}

export interface SoPlant {
  id: string;
  code: string;
  name: string;
  country: SoCountry;
  plant_type: SoPlantType;
  municipality: string | null;
  nominal_power_kwp: number;
  bess_capacity_kwh: number;
  design_pr_percent: number;
  guaranteed_availability_percent: number;
  energy_tariff: number;
  currency: string;
  washing_cost_per_kwp: number;
  om_monthly_fee: number;
  adm_officina_elettrica: boolean;
  customer_contact_id: string | null;
}

export interface SoStringNode {
  id: string;
  code: string;
  status: SoElementStatus;
  modules_count: number;
  registered_modules: number;
  string_kwp: number | null;
  expected_impp_a: number | null;
  expected_isc_a: number | null;
  last_current_a: number | null;
  defects: number;
}

export interface SoMpptNode {
  id: string;
  code: string;
  status: SoElementStatus;
  strings: SoStringNode[];
}

export interface SoInverterNode {
  id: string;
  code: string;
  name: string | null;
  status: SoElementStatus;
  rated_power_kw: number | null;
  mppts: SoMpptNode[];
}

export interface SoCabinNode {
  id: string;
  code: string;
  name: string;
  voltage_kv: number | null;
  inverters: SoInverterNode[];
}

export interface SoSubfieldNode {
  id: string;
  code: string;
  name: string;
  inverters: SoInverterNode[];
  cabins: SoCabinNode[];
}

export interface SoLiveAnomaly {
  string_id: string;
  code: string;
  reason: 'inverter_outage' | 'current_deviation' | 'open_string';
  deviation_percent: number;
  lost_kw: number;
  inverter_code: string | null;
}

export interface SoLiveLoss {
  anomalies: SoLiveAnomaly[];
  lost_kw: number;
  loss_per_hour: number;
  currency: string;
}

export interface SoTwin {
  plant_id: string;
  subfields: SoSubfieldNode[];
  live_loss: SoLiveLoss;
}

export interface SoModuleSerial {
  id: string;
  table_code: string;
  row_index: number;
  col_index: number;
  module_position_number: number;
  serial_number: string;
  manufacturer: string | null;
  model: string | null;
  flash_test_pmax_wp: number | null;
  flash_test_voc: number | null;
  flash_test_isc: number | null;
  flash_test_vmpp: number | null;
  flash_test_impp: number | null;
  temperature_coeff_pmax: number | null;
  installation_date: string | null;
  warranty_years: number;
  rma_status: string;
}

export interface SoSeriesPoint {
  date: string;
  h_poa_kwh_m2: number;
  expected_energy_kwh: number | null;
  temperature_corrected_expected_energy_kwh: number | null;
  actual_ac_energy_kwh: number;
  performance_ratio_pr: number | null;
  temperature_corrected_pr: number | null;
  soiling_loss_index_percent: number | null;
  contractual_availability_percent: number | null;
  dso_curtailment_hours: number;
  force_majeure_hours: number;
  lost_production_kwh: number | null;
  bess_soh_percent: number | null;
}

export interface SoSla {
  from: string;
  to: string;
  days: number;
  contractual_hours: number;
  available_hours: number;
  dso_curtailment_hours: number;
  force_majeure_hours: number;
  availability_percent: number | null;
  guaranteed_percent: number;
  kind: 'penalty' | 'bonus' | 'none';
  points: number;
  amount: number;
  currency: string;
  budget_energy_kwh: number;
}

export interface SoSeries {
  series: SoSeriesPoint[];
  sla: SoSla;
}

export interface SoInspection {
  id: string;
  code: string;
  inspected_on: string;
  standard: string;
  operator: string | null;
  drone_model: string | null;
  defects_count: number;
  mapped_count: number;
  work_orders_count: number;
  summary: { by_class: Record<string, number>; by_type: Record<string, number> } | null;
}

export interface SoMapModule {
  id: string;
  string_id: string;
  string_code: string | null;
  table_code: string;
  row_index: number;
  col_index: number;
  position: number;
  serial_number: string;
  state: SoModuleState;
  defect_id: string | null;
}

export interface SoThermoMap {
  inspection: {
    id: string;
    code: string;
    inspected_on: string;
    standard: string;
    defects_count: number;
    mapped_count: number;
  } | null;
  counts: Record<SoModuleState, number>;
  modules: SoMapModule[];
  truncated: boolean;
}

export interface SoDefectLocation {
  subfield: string | null;
  inverter: string | null;
  string: string | null;
  table: string | null;
  module_position: number | null;
}

export interface SoWorkOrder {
  id: string;
  plant_id: string;
  code: string;
  work_order_type: string;
  priority: string;
  status: SoWorkOrderStatus;
  title: string;
  description: string | null;
  defect_id: string | null;
  due_date: string | null;
  assigned_to: string | null;
}

export interface SoDefectDetail {
  id: string;
  inspection: { id: string; code: string; inspected_on: string } | null;
  location: SoDefectLocation;
  defect_type: SoDefectType;
  severity: SoIecClass;
  max_temp_c: number | null;
  delta_t_c: number | null;
  latitude: number | null;
  longitude: number | null;
  thermal_image_url: string | null;
  rgb_image_url: string | null;
  is_mapped: boolean;
  serial_number: string | null;
  module: {
    id: string;
    serial_number: string;
    manufacturer: string | null;
    model: string | null;
    flash_test_pmax_wp: number | null;
    flash_test_voc: number | null;
    flash_test_isc: number | null;
    flash_test_vmpp: number | null;
    flash_test_impp: number | null;
    installation_date: string | null;
    warranty_years: number;
    rma_status: string;
  } | null;
  work_order: Pick<
    SoWorkOrder,
    'id' | 'code' | 'status' | 'priority' | 'work_order_type' | 'due_date'
  > | null;
  rma_status: string;
  rma_dossier: Record<string, unknown> | null;
}

export interface SoImportPayload {
  inspected_on: string;
  operator?: string | null;
  drone_model?: string | null;
  report_reference?: string | null;
  csv?: string | null;
  defects?: Record<string, unknown>[] | null;
}

export interface SoImportResult {
  inspection_id: string;
  defects: number;
  mapped: number;
  unmapped: number;
  work_orders: number;
  rma_dossiers: number;
  by_class: Record<string, number>;
}

export interface SoSoiling {
  since: string;
  last_washing: string | null;
  baseline_pr: number | null;
  current_pr: number | null;
  slope_pr_per_day: number | null;
  soiling_index_percent: number;
  cumulative_loss_kwh: number;
  cumulative_loss_cost: number;
  daily_loss_cost: number;
  washing_cost: number;
  break_even: boolean;
  days_to_break_even: number | null;
  currency: string;
  curve: { date: string; pr_corr: number; h_poa: number }[];
}

export interface SoCampaign {
  id: string;
  plant_id: string;
  code: string;
  campaign_type: SoCampaignType;
  cleaning_method: SoCleaningMethod | null;
  status: SoCampaignStatus;
  proposal_reason: 'manual' | 'soiling_break_even';
  scheduled_date: string | null;
  executed_on: string | null;
  water_conductivity_us_cm: number | null;
  water_quality_ok: boolean | null;
  cost: number;
  currency: string;
  pr_7d_pre_cleaning: number | null;
  pr_7d_post_cleaning: number | null;
  pr_gain_percent: number | null;
  recovered_kwh: number | null;
  roi_payback_days: number | null;
  certification: Record<string, unknown> | null;
  certified_at: string | null;
  invoice_id: string | null;
  plant?: { id: string; code: string; name: string };
}

export interface SoCampaignPayload {
  campaign_type: SoCampaignType;
  cleaning_method?: SoCleaningMethod | null;
  scheduled_date: string;
  cost?: number | null;
  notes?: string | null;
}

export interface SoExecutionPayload {
  executed_on: string;
  cleaning_method?: SoCleaningMethod | null;
  water_conductivity_us_cm?: number | null;
  cost?: number | null;
}

export interface SoCompliance {
  id: string;
  plant_id: string;
  compliance_type: SoComplianceType;
  due_date: string;
  days_left: number;
  last_completed_date: string | null;
  completed_on: string | null;
  certificate_number: string | null;
  assigned_technician: string | null;
  status: SoComplianceStatus;
  submitted_at: string | null;
  portal_reference: string | null;
  invoice_id: string | null;
  plant?: { id: string; code: string; name: string; country: SoCountry };
}

export interface SoCompletionPayload {
  completed_on: string;
  certificate_number: string;
  assigned_technician?: string | null;
}

export interface SoAdmDeclaration {
  plant_code: string;
  year: number;
  produced_kwh: number;
  self_consumed_kwh: number;
  grid_injected_kwh: number;
  days_with_data: number;
  officina_elettrica: boolean;
  due_date: string;
}

export interface SoInvoicePayload {
  source: SoBillingSource;
  contact_id?: string | null;
  source_id?: string | null;
  from?: string | null;
  to?: string | null;
  months?: number | null;
  amount?: number | null;
}

export interface SoInvoiceResult {
  invoice_id: string;
  kind: 'invoice' | 'credit_note';
  amount: number;
  currency: string;
  source: SoBillingSource;
}

export interface SoComputeResult {
  plant_id: string;
  days: number;
  performance_ratio: number | null;
  temperature_corrected_pr: number | null;
  availability: number | null;
  sla: { kind: string; points: number; amount: number };
  lost_production_kwh: number;
  lost_production_opportunity_cost: number;
}

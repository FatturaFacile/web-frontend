/** ESG and carbon cockpit (Mod 100): carbon footprint, emission ledger, social and governance metrics, disclosure reports. */

import { EsgPeriodStatus } from './sustainability.model';

export type EsgStandard = 'EFRAG_VSME' | 'EU_CSRD_ESRS' | 'CH_CO_964a_TCFD';
export type EsgReportFormat = 'PDF' | 'XBRL' | 'JSON_AUDIT';
export type EsgScope2Basis = 'location' | 'market';
export type EsgEntryOrigin = 'manual' | 'auto' | 'ocr';
export type EsgLibraryDatabase = 'BAFU_FOEN_CH' | 'ISPRA_IT' | 'DEFRA' | 'Ecoinvent';
export type EsgScopeCode = 'Scope1_Direct' | 'Scope2_IndirectEnergy' | 'Scope3_ValueChain';
export type EsgCalculationMethod = 'ActivityBased' | 'LocationBased' | 'MarketBased' | 'SpendBased' | 'DistanceBased';

export const ESG_STANDARDS: readonly EsgStandard[] = ['EFRAG_VSME', 'EU_CSRD_ESRS', 'CH_CO_964a_TCFD'];
export const ESG_REPORT_FORMATS: readonly EsgReportFormat[] = ['PDF', 'XBRL', 'JSON_AUDIT'];
export const ESG_LIBRARY_DATABASES: readonly EsgLibraryDatabase[] = ['BAFU_FOEN_CH', 'ISPRA_IT', 'DEFRA', 'Ecoinvent'];
export const ESG_GHG_CATEGORIES: readonly string[] = [
  'StationaryCombustion',
  'MobileFleet',
  'PurchasedElectricity',
  'PurchasedGoodsCat1',
  'FreightTransportCat4',
  'BusinessTravelCat6',
  'EmployeeCommutingCat7',
];

/** Activity types of the manual entry modal with the units each is measured in (same as the API catalogue). */
export const ESG_ENTRY_ACTIVITY_UNITS: Readonly<Record<string, readonly string[]>> = {
  natural_gas: ['kWh', 'm3'],
  heating_oil: ['l'],
  lpg_heating: ['kg', 'l'],
  fuel_diesel: ['l'],
  fuel_petrol: ['l'],
  fuel_lpg: ['l'],
  fuel_cng: ['kg'],
  fuel_biofuel: ['l'],
  electricity_grid: ['kWh'],
  district_heating: ['kWh'],
  purchased_goods: ['EUR', 'CHF', 'kg'],
  freight_road: ['tkm'],
  business_travel_car: ['km'],
  business_travel_air: ['km'],
  business_travel_air_long: ['km'],
  business_travel_rail: ['km'],
  business_travel_hotel: ['night'],
  employee_commuting_car: ['km'],
  employee_commuting_transit: ['km'],
};

/** A legal entity (company of the corporate group) the cockpit can be filtered by. */
export interface EsgLegalEntity {
  id: string;
  legal_name: string;
  trade_name?: string | null;
  code?: string | null;
  country?: string | null;
  currency?: string | null;
}

export interface EsgCockpitPeriodInfo {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: EsgPeriodStatus;
  year: number | null;
  standard: EsgStandard;
  legal_entity_id: string | null;
  currency: 'EUR' | 'CHF';
}

export interface EsgFootprintTotals {
  scope_1_kg: string;
  scope_2_kg: string;
  scope_3_kg: string;
  total_kg: string;
  total_tco2e: string;
  scope_1_tco2e: string;
  scope_2_location_kg: string;
  scope_2_market_kg: string;
  scope_2_location_tco2e: string;
  scope_2_market_tco2e: string;
  scope_3_tco2e: string;
}

export interface EsgFootprintScope {
  scope: 1 | 2 | 3;
  code: EsgScopeCode;
  co2e_kg: string;
  tco2e: string;
  share_percent: string;
}

export interface EsgFootprintCategory {
  category: string;
  ghg_category: string;
  scope: 1 | 2 | 3;
  scope_code: EsgScopeCode;
  co2e_kg: string;
  tco2e: string;
  share_percent: string;
  records: number;
  verified_records: number;
}

export interface EsgFootprintDelta {
  absolute_kg: string;
  percent: string | null;
}

export interface EsgFootprintTrendPoint {
  period_id: string;
  name: string;
  year: number;
  scope_1_kg: string;
  scope_2_kg: string;
  scope_3_kg: string;
  total_kg: string;
  total_tco2e: string;
}

export interface EsgFootprint {
  period: EsgCockpitPeriodInfo;
  totals: EsgFootprintTotals;
  scopes: EsgFootprintScope[];
  scope2: { location_based_kg: string; market_based_kg: string; delta_kg: string; delta_percent: string | null };
  categories: EsgFootprintCategory[];
  intensity: {
    currency: string;
    tco2e_per_million_revenue: string | null;
    tco2e_per_revenue: string | null;
    tco2e_per_fte: string | null;
    total_tco2e: string;
  };
  verification: { records: number; verified_records: number; verified_share_percent: string };
  data_quality: { records: number; estimated_records: number; estimated_kg: string; estimated_share_percent: string };
  previous: {
    period_id: string;
    period_name: string;
    totals: { total_kg: string; total_tco2e: string };
    delta: { scope_1: EsgFootprintDelta; scope_2: EsgFootprintDelta; scope_3: EsgFootprintDelta; total: EsgFootprintDelta };
  } | null;
  trend: EsgFootprintTrendPoint[];
}

export interface EsgEmissionEntry {
  id: string;
  reporting_period_id: string | null;
  scope: 1 | 2 | 3;
  scope_code: EsgScopeCode;
  category: string;
  ghg_category: string;
  calculation_method: EsgCalculationMethod | null;
  origin: EsgEntryOrigin;
  activity_type: string;
  activity_date: string;
  activity_quantity: string;
  activity_unit: string;
  source_document_type: string | null;
  source_document_id: string | null;
  source_document_number: string | null;
  source_document_date: string | null;
  emission_factor_id: string;
  applied_factor_value: string;
  factor_code: string;
  factor_version: number;
  factor_source: string;
  factor: {
    source_database: EsgLibraryDatabase | null;
    region: string;
    source_year: number;
    source_reference_url: string | null;
    market_based_kg_co2e_per_unit: string | null;
  } | null;
  co2e_kg: string;
  market_based_co2e_kg: string | null;
  formula: string | null;
  data_quality: 'measured' | 'estimated';
  site: string | null;
  reference: string | null;
  notes: string | null;
  is_verified: boolean;
  verified_by: string | null;
  verified_at: string | null;
  audit_trail_metadata: Record<string, unknown>;
  created_at: string | null;
}

export interface EsgEntryFilters {
  scope?: number;
  category?: string;
  source_document_type?: string;
  origin?: EsgEntryOrigin;
  is_verified?: boolean;
  search?: string;
  sort?: 'activity_date' | 'co2e_kg' | 'scope' | 'category';
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface EsgEntryRequest {
  activity_type: string;
  activity_date: string;
  quantity: string;
  unit: string;
  region?: string | null;
  calculation_method?: EsgCalculationMethod | null;
  renewable_certificate?: boolean;
  market_factor?: string | null;
  source_document_number?: string | null;
  site?: string | null;
  notes?: string | null;
}

export interface EsgSyncResult {
  created: number;
  updated: number;
  removed: number;
  preserved_verified: number;
  skipped: { source: string; reason: string }[];
  by_source: Record<string, number>;
}

export interface EsgUtilityBillRequest {
  supplier_name: string;
  document_number?: string | null;
  document_id?: string | null;
  meter_id?: string | null;
  billing_period_start: string;
  billing_period_end: string;
  energy_type: 'electricity' | 'natural_gas' | 'district_heating' | 'heating_oil' | 'lpg';
  quantity: string;
  unit: 'kWh' | 'Smc' | 'l' | 'kg';
  region?: string | null;
  green_tariff?: boolean;
  guarantee_of_origin?: boolean;
  supplier_emission_factor?: string | null;
  ocr_confidence?: string | null;
}

export type EsgWhistleblowingStatus = 'not_available' | 'not_audited' | 'compliant' | 'findings_open';

export interface EsgSocialGovernance {
  id: string;
  reporting_period_id: string;
  snapshot_date: string;
  headcount: number;
  fte: string;
  female_count: number;
  male_count: number;
  other_gender_count: number;
  gender_pay_gap_unadjusted_percent: string | null;
  gender_pay_gap_adjusted_percent: string | null;
  turnover_rate_percent: string | null;
  training_hours_per_employee: string | null;
  recordable_injuries: number;
  hours_worked: string;
  lost_days: number;
  ltifr: string | null;
  severity_rate: string | null;
  model_231_compliance_score: string | null;
  whistleblowing_audit_status: EsgWhistleblowingStatus;
  board_female_percent: string | null;
  source_summary: Record<string, unknown> | null;
  is_manual_override: boolean;
  override_reason: string | null;
  verified_at: string | null;
}

export interface EsgSocialGovernanceOverride {
  reason: string;
  headcount?: number | null;
  fte?: string | null;
  female_count?: number | null;
  male_count?: number | null;
  gender_pay_gap_unadjusted_percent?: string | null;
  gender_pay_gap_adjusted_percent?: string | null;
  turnover_rate_percent?: string | null;
  training_hours_per_employee?: string | null;
  ltifr?: string | null;
  severity_rate?: string | null;
  model_231_compliance_score?: string | null;
  whistleblowing_audit_status?: EsgWhistleblowingStatus | null;
  board_female_percent?: string | null;
}

export interface EsgLibraryFactor {
  id: string;
  code: string;
  version: number;
  name: string;
  activity_type: string;
  unit: string;
  scope: 1 | 2 | 3;
  category: string;
  kg_co2e_per_unit: string;
  market_based_kg_co2e_per_unit: string | null;
  region: string;
  source: string;
  source_database: EsgLibraryDatabase | null;
  source_reference_url: string | null;
  source_year: number;
  is_active: boolean;
}

export interface EsgLibraryFilters {
  source_database?: EsgLibraryDatabase;
  region?: string;
  scope?: number;
  unit?: string;
  source_year?: number;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface EsgDisclosureReport {
  id: string;
  reporting_period_id: string;
  standard: EsgStandard;
  format: EsgReportFormat;
  locale: string;
  file_name: string;
  size_bytes: number;
  checksum_sha256: string;
  generated_by: string | null;
  generated_at: string;
  download_url: string;
}

export interface EsgReportRequest {
  standard: EsgStandard;
  format: EsgReportFormat;
  locale?: 'it' | 'en' | 'de' | 'fr';
}

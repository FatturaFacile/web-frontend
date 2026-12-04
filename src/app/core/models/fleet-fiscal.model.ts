/** Fleet and company vehicle management (Mod 110): fiscal profile, compliance alerts, expense log, fringe benefit, pool bookings. */

import { FleetEmployeeRef, FleetFuelType, FleetOwnership, FleetVehicleType } from './fleet.model';

export type FleetPowertrain = 'bev' | 'phev' | 'ice';
export type FleetAcquisition = 'owned_fixed_asset' | 'financial_lease' | 'long_term_rental_nlt';
export type FleetUsage =
  'exclusive_business' | 'mixed_employee_assigned' | 'unassigned_business' | 'commercial_agent';
export type FleetJurisdiction = 'IT' | 'CH';
export type FleetFiscalVehicleStatus = 'active' | 'maintenance' | 'pool' | 'sold' | 'disposed';
export type FleetExpenseCategory =
  'fuel_or_ev_charging' | 'highway_toll' | 'maintenance' | 'lease_installment' | 'insurance';
export type FleetExpenseFuel = 'diesel' | 'petrol' | 'electricity_kwh' | 'lpg' | 'cng';
export type FleetEsgStatus = 'synced' | 'no_factor' | 'unsupported' | 'not_applicable' | 'locked';
export type FleetCsvProvider =
  'auto' | 'q8' | 'eni' | 'ip' | 'dkv' | 'uta' | 'telepass' | 'generic';
export type FleetPoolStatus = 'booked' | 'in_progress' | 'completed' | 'cancelled';
export type FleetPayrollStatus = 'pending' | 'ready' | 'synced' | 'blocked' | 'not_applicable';
export type FleetComplianceType =
  | 'road_tax'
  | 'insurance'
  | 'inspection'
  | 'tire_swap'
  | 'service_maintenance'
  | 'lease_expiration'
  | 'other';
export type FleetComplianceStatus =
  'pending' | 'alert_60_sent' | 'alert_30_sent' | 'alert_7_sent' | 'overdue' | 'completed';
export type FleetLeaseCapStatus = 'ok' | 'warning' | 'projected_overrun' | 'exceeded';

export const FLEET_POWERTRAINS: readonly FleetPowertrain[] = ['bev', 'phev', 'ice'];
export const FLEET_ACQUISITIONS: readonly FleetAcquisition[] = [
  'owned_fixed_asset',
  'financial_lease',
  'long_term_rental_nlt',
];
export const FLEET_USAGES: readonly FleetUsage[] = [
  'exclusive_business',
  'mixed_employee_assigned',
  'unassigned_business',
  'commercial_agent',
];
export const FLEET_JURISDICTIONS: readonly FleetJurisdiction[] = ['IT', 'CH'];
export const FLEET_EXPENSE_CATEGORIES: readonly FleetExpenseCategory[] = [
  'fuel_or_ev_charging',
  'highway_toll',
  'maintenance',
  'lease_installment',
  'insurance',
];
export const FLEET_EXPENSE_FUELS: readonly FleetExpenseFuel[] = [
  'diesel',
  'petrol',
  'electricity_kwh',
  'lpg',
  'cng',
];
export const FLEET_CSV_PROVIDERS: readonly FleetCsvProvider[] = [
  'auto',
  'q8',
  'eni',
  'ip',
  'dkv',
  'uta',
  'telepass',
  'generic',
];
export const FLEET_COMPLIANCE_TYPES: readonly FleetComplianceType[] = [
  'insurance',
  'road_tax',
  'inspection',
  'tire_swap',
  'service_maintenance',
  'lease_expiration',
  'other',
];
export const FLEET_CSV_FIELDS = [
  'date',
  'plate',
  'product',
  'quantity',
  'net',
  'vat',
  'gross',
  'odometer',
  'reference',
  'station',
  'currency',
] as const;
export type FleetCsvField = (typeof FLEET_CSV_FIELDS)[number];

export interface FleetLeaseCap {
  limit_km: number;
  driven_km: number;
  projected_end_mileage_km: number;
  overrun_km: number;
  remaining_km: number;
  usage_percent: string;
  projected_percent: string;
  status: FleetLeaseCapStatus;
  contract_days_left: number | null;
}

export interface FleetFiscalAssignment {
  id: string;
  vehicle_id: string;
  employee_id: string | null;
  employee?: FleetEmployeeRef | null;
  driver_label: string | null;
  starts_on: string;
  ends_on: string | null;
  start_odometer_km: number;
  end_odometer_km: number | null;
  is_open: boolean;
  usage_classification: FleetUsage | null;
  employee_monthly_withholding_gross: string;
  notes: string | null;
}

export interface FleetFiscalVehicle {
  id: string;
  license_plate: string;
  vin: string | null;
  make: string;
  model: string;
  model_year: number | null;
  vehicle_type: FleetVehicleType;
  fuel_type: FleetFuelType;
  status: FleetFiscalVehicleStatus;
  initial_odometer_km: number;
  odometer_km: number;
  current_odometer_km: number;
  ownership: FleetOwnership;
  acquired_on: string | null;
  contract_ends_on: string | null;
  purchase_value: string | null;
  currency: string;
  notes: string | null;
  legal_entity_id: string | null;
  fiscal_jurisdiction: FleetJurisdiction;
  registration_date: string | null;
  assignment_date: string | null;
  powertrain_type: FleetPowertrain;
  co2_emissions_g_per_km: number | null;
  aci_annual_tariff_per_km: string | null;
  acquisition_type: FleetAcquisition;
  purchase_or_catalog_price_gross: string | null;
  purchase_price_net_vat: string | null;
  contract_start_date: string | null;
  contract_start_odometer_km: number | null;
  contract_mileage_limit_km: number | null;
  usage_classification: FleetUsage;
  employee_monthly_withholding_gross: string;
  cost_center_id: string | null;
  assigned_employee_id?: string | null;
  lease_cap?: FleetLeaseCap | null;
  current_assignment?: FleetFiscalAssignment | null;
}

export interface FleetFiscalVehicleRequest {
  license_plate: string;
  vin?: string | null;
  make: string;
  model: string;
  model_year?: number | null;
  vehicle_type?: FleetVehicleType;
  fuel_type?: FleetFuelType;
  status?: FleetFiscalVehicleStatus;
  odometer_km?: number;
  ownership?: FleetOwnership;
  acquired_on?: string | null;
  contract_ends_on?: string | null;
  currency?: string;
  fiscal_jurisdiction?: FleetJurisdiction;
  registration_date?: string | null;
  powertrain_type?: FleetPowertrain;
  co2_emissions_g_per_km?: number | null;
  aci_annual_tariff_per_km?: string | null;
  acquisition_type?: FleetAcquisition;
  purchase_or_catalog_price_gross?: string | null;
  purchase_price_net_vat?: string | null;
  contract_start_date?: string | null;
  contract_mileage_limit_km?: number | null;
  usage_classification?: FleetUsage;
  employee_monthly_withholding_gross?: string;
}

export interface FleetAssignVehicleRequest {
  employee_id?: string | null;
  driver_label?: string | null;
  effective_date: string;
  usage_classification: FleetUsage;
  employee_monthly_withholding_gross?: string;
  odometer_km?: number | null;
  notes?: string | null;
}

export interface FleetFringeBenefit {
  jurisdiction: FleetJurisdiction;
  currency: string;
  regime: string;
  base_amount: string;
  percentage: string;
  gross_benefit: string;
  employee_withholding: string;
  net_benefit: string;
  vat_private_share: string;
  assigned_days: number;
  days_in_month: number;
  details: Record<string, unknown>;
}

export interface FleetDeductibility {
  deductible_vat_percent: string;
  deductible_cost_percent: string;
}

export interface FleetFiscalPreviewRequest {
  fiscal_jurisdiction: FleetJurisdiction;
  powertrain_type: FleetPowertrain;
  usage_classification: FleetUsage;
  acquisition_type?: FleetAcquisition;
  make?: string | null;
  model?: string | null;
  co2_emissions_g_per_km?: number | null;
  aci_annual_tariff_per_km?: string | null;
  purchase_or_catalog_price_gross?: string | null;
  purchase_price_net_vat?: string | null;
  assignment_date?: string | null;
  registration_date?: string | null;
  employee_monthly_withholding_gross?: string;
  period?: string | null;
  assigned_days?: number | null;
}

export interface FleetFiscalPreview {
  period: string;
  jurisdiction: FleetJurisdiction;
  aci_tariff_per_km: string | null;
  fringe_benefit: FleetFringeBenefit | null;
  fringe_benefit_error: { reason: string; message: string } | null;
  deductibility: FleetDeductibility;
  expense_sample: Record<string, string> | null;
}

export interface FleetAciTariff {
  id: string;
  make: string;
  model: string | null;
  powertrain_type: FleetPowertrain;
  tariff_year: number;
  tariff_per_km: string;
  source: string | null;
  is_global: boolean;
}

export interface FleetComplianceDeadline {
  id: string;
  vehicle_id: string;
  vehicle?: { id: string; license_plate: string };
  deadline_type: FleetComplianceType;
  provider: string | null;
  reference: string | null;
  expires_on: string;
  days_to_expiry: number;
  is_expired: boolean;
  cost: string;
  currency: string;
  status: 'open' | 'renewed' | 'completed';
  compliance_status: FleetComplianceStatus;
  alert_stage: string | null;
  contract_mileage_limit_km: number | null;
}

export interface FleetUpcomingDeadline {
  id: string;
  vehicle_id: string;
  license_plate: string | null;
  deadline_type: FleetComplianceType;
  expires_on: string;
  days_to_expiry: number;
  stage: '60' | '30' | '7' | 'overdue';
  alert_stage: string | null;
  cost: string;
  currency: string;
}

export interface FleetUpcomingLeaseCap extends FleetLeaseCap {
  vehicle_id: string;
  license_plate: string;
  make: string;
  model: string;
  contract_ends_on: string | null;
}

export interface FleetUpcoming {
  summary: {
    days_60: number;
    days_30: number;
    days_7: number;
    overdue: number;
    lease_cap_warnings: number;
  };
  deadlines: FleetUpcomingDeadline[];
  lease_caps: FleetUpcomingLeaseCap[];
}

export interface FleetExpense {
  id: string;
  vehicle_id: string;
  vehicle?: { id: string; license_plate: string; make: string; model: string };
  transaction_date: string;
  expense_category: FleetExpenseCategory;
  fuel_type: FleetExpenseFuel | null;
  fuel_liters_or_kwh: string | null;
  odometer_km: number | null;
  distance_km: number | null;
  net_amount: string;
  vat_amount: string;
  gross_amount: string;
  currency: string;
  fiscal_jurisdiction: FleetJurisdiction;
  usage_classification: FleetUsage | null;
  deductible_vat_percent: string;
  deductible_vat_amount: string;
  non_deductible_vat_amount: string;
  deductible_cost_percent: string;
  deductible_cost_amount: string;
  vendor_invoice_id: string | null;
  vendor: string | null;
  external_reference: string | null;
  source: 'manual' | 'csv' | 'invoice';
  esg_status: FleetEsgStatus | null;
  esg_co2e_kg: string | null;
  notes: string | null;
}

export interface FleetExpenseRequest {
  vehicle_id: string;
  transaction_date: string;
  expense_category: FleetExpenseCategory;
  fuel_type?: FleetExpenseFuel | null;
  fuel_liters_or_kwh?: string | null;
  odometer_km?: number | null;
  net_amount?: string | null;
  vat_amount?: string | null;
  gross_amount?: string | null;
  currency?: string | null;
  vendor_invoice_id?: string | null;
  vendor?: string | null;
  external_reference?: string | null;
  notes?: string | null;
}

export interface FleetExpenseFilters {
  vehicle_id?: string;
  expense_category?: FleetExpenseCategory;
  source?: string;
  from?: string;
  to?: string;
  linked?: boolean;
  per_page?: number;
}

export interface FleetImportRequest {
  file?: File | null;
  csv_content?: string | null;
  provider: FleetCsvProvider;
  column_mapping?: Partial<Record<FleetCsvField, string>>;
  dry_run: boolean;
  default_vat_rate?: string | null;
}

export interface FleetImportPreviewRow {
  line: number;
  status: 'ok' | 'imported' | 'duplicate' | 'error';
  message: string | null;
  plate: string | null;
  date: string | null;
  product: string | null;
  quantity: string | null;
  gross_amount: string | null;
}

export interface FleetImportSummary {
  batch_id: string | null;
  dry_run: boolean;
  provider: FleetCsvProvider;
  delimiter: string;
  headers: string[];
  column_mapping: Record<string, string>;
  total_rows: number;
  imported_rows: number;
  duplicate_rows: number;
  error_rows: number;
  errors: { line: number; message: string | null }[];
  preview: FleetImportPreviewRow[];
}

export interface FleetFringeResult extends FleetFringeBenefit {
  id: string;
  vehicle_id: string;
  vehicle?: { id: string; license_plate: string; make: string; model: string };
  assignment_id: string | null;
  employee_id: string | null;
  employee?: FleetEmployeeRef | null;
  period: string;
  payroll_status: FleetPayrollStatus;
  payroll_message: string | null;
  swiss_vat_adjustment_id: string | null;
}

export interface FleetFringeTotals {
  currency: string;
  gross_benefit: string;
  employee_withholding: string;
  net_benefit: string;
  vat_private_share: string;
}

export interface FleetFringeCalculation {
  period: string;
  results: FleetFringeResult[];
  skipped: {
    vehicle_id: string;
    license_plate: string;
    assignment_id: string;
    reason: string;
    message: string;
  }[];
}

export interface FleetSwissVatRegistration {
  year: number;
  amount_chf: string;
  adjustment_id: string | null;
  status: 'created' | 'updated' | 'nothing_to_register';
}

export interface FleetPoolBooking {
  id: string;
  vehicle_id: string;
  vehicle?: { id: string; license_plate: string; make: string; model: string };
  employee_id: string;
  employee?: FleetEmployeeRef | null;
  start_datetime: string;
  end_datetime: string;
  start_odometer_km: number | null;
  end_odometer_km: number | null;
  distance_km: number | null;
  purpose: string | null;
  damage_check_notes: string | null;
  status: FleetPoolStatus;
}

export interface FleetPoolBookingRequest {
  vehicle_id: string;
  employee_id: string;
  start_datetime: string;
  end_datetime: string;
  purpose?: string | null;
}

export interface FleetPoolAvailability {
  vehicle: FleetFiscalVehicle;
  is_available: boolean;
  bookings: FleetPoolBooking[];
}

export interface FleetCostAnalyticsRow {
  vehicle_id: string;
  license_plate: string;
  make: string;
  model: string;
  odometer_km: number;
  distance_km: number | null;
  cost_by_category: Record<FleetExpenseCategory, string>;
  fuel_cost: string;
  service_cost: string;
  incident_cost: string;
  deadline_cost: string;
  running_cost: string;
  deductible_cost: string;
  purchase_value: string;
  total_cost_of_ownership: string;
  cost_per_km: string | null;
  fuel_efficiency: { unit: 'l_per_100km' | 'kwh_per_100km'; value: string } | null;
  lease: FleetLeaseCap | null;
}

export interface FleetCostAnalytics {
  period: { from: string; to: string };
  totals: {
    running_cost: string;
    deductible_cost: string;
    distance_km: number;
    cost_per_km: string | null;
    vehicles: number;
    lease_cap_warnings: number;
  };
  per_vehicle: FleetCostAnalyticsRow[];
}

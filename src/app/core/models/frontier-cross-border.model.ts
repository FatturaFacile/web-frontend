/** Cross-border (IT-CH) frontier workers: regime, telework ledger, Art. 165 TUIR statement and certificates. */

export type FrontierRegimeCode = 'old' | 'new' | 'not_covered';
export type TeleworkLevel = 'ok' | 'warning' | 'critical' | 'breach';
export type WorkLocationCode =
  | 'swiss_office'
  | 'italy_remote'
  | 'business_travel_ch'
  | 'business_travel_other'
  | 'leave_holiday';

export const WORK_LOCATIONS: readonly WorkLocationCode[] = [
  'swiss_office',
  'italy_remote',
  'business_travel_ch',
  'business_travel_other',
  'leave_holiday',
];

export interface FrontierMunicipality {
  id: string;
  istat_code: string;
  name: string;
  province: string;
  distance_km: number | null;
  in_border_zone: boolean;
  verified: boolean;
}

export interface FrontierMunicipalityPayload {
  istat_code: string;
  name: string;
  province: string;
  distance_km?: number | null;
  in_border_zone: boolean;
}

export interface FrontierEligibility {
  suggested_regime: FrontierRegimeCode;
  effective_regime: FrontierRegimeCode;
  regime_matches: boolean;
  issues: string[];
}

export interface FrontierProfile {
  employee_id: string;
  employee_name: string;
  work_canton: string | null;
  residence_country: string | null;
  residence_municipality_istat: string | null;
  municipality: Pick<FrontierMunicipality, 'istat_code' | 'name' | 'province' | 'distance_km' | 'in_border_zone'> | null;
  permit_type: string | null;
  permit_valid_until: string | null;
  returns_daily: boolean | null;
  regime: FrontierRegimeCode | null;
  status_valid_from: string | null;
  continuous_employment_since: string | null;
  withholding_tax_code: string | null;
  apply_80_percent_basis: boolean;
  eligibility: FrontierEligibility;
}

export interface FrontierProfilePayload {
  regime?: FrontierRegimeCode | null;
  status_valid_from?: string | null;
  continuous_employment_since?: string | null;
  residence_municipality_istat?: string | null;
  returns_daily?: boolean | null;
  work_canton?: string | null;
  swiss_permit_type?: string | null;
  apply_80_percent_basis?: boolean;
}

export interface TeleworkThresholds {
  warning: number;
  critical: number;
  breach: number;
}

export interface TeleworkWorker {
  employee_id: string;
  employee_name: string;
  regime: FrontierRegimeCode | null;
  fte_ratio: number;
  expected_working_days: number;
  total_working_days: number;
  remote_days: number;
  ch_days: number;
  remote_ratio_percent: number;
  projected_ratio_percent: number;
  allowed_remote_days: number;
  remaining_remote_days: number;
  level: TeleworkLevel;
}

export interface TeleworkDashboard {
  year: number;
  thresholds: TeleworkThresholds;
  kpis: {
    total_frontier_workers: number;
    old_regime: number;
    new_regime: number;
    warning_zone: number;
    at_risk: number;
    breached: number;
  };
  workers: TeleworkWorker[];
}

export interface TeleworkLog {
  id: string;
  work_date: string;
  location: WorkLocationCode;
  day_fraction: number;
  source: string;
  note: string | null;
}

export interface TeleworkLogInput {
  work_date: string;
  location: WorkLocationCode;
  day_fraction?: number;
  note?: string | null;
}

export interface TeleworkLogs {
  employee_id: string;
  year: number;
  summary: TeleworkWorker;
  logs: TeleworkLog[];
  alert?: { level: TeleworkLevel; risks: string[] } | null;
}

/** Outcome of the attendance import; `ledger` is the refreshed ledger of the year. */
export interface TeleworkImportResult {
  created: number;
  updated: number;
  skipped: number;
  ledger: TeleworkLogs;
}

export interface TeleworkRequestPayload {
  start_date: string;
  end_date: string;
  include_weekends?: boolean;
}

export interface TeleworkRequestValidation {
  approved: boolean;
  requested_days: number;
  current_ratio_percent: number;
  projected_ratio_percent: number;
  level_after: TeleworkLevel;
  warnings: string[];
  risks: string[];
}

export interface TeleworkNoticeResult {
  level: TeleworkLevel;
  notified: string[];
}

export interface CrossBorderBreakdown {
  payslip_id: string;
  period: string;
  regime: FrontierRegimeCode | null;
  exchange_rate: string;
  swiss_share_percent: string;
  gross_chf: string;
  social: { avs: string; alv: string; nbu: string; ijm: string; bvg: string; total: string };
  theoretical_tax_100_chf: string;
  withheld_tax_chf: string;
  net_chf: string;
  gross_eur: string;
  social_total_eur: string;
  withheld_tax_eur: string;
  net_eur: string;
}

export interface Art165Bracket {
  from: string;
  to: string | null;
  rate_percent: string;
  amount_eur: string;
}

export interface Art165Statement {
  employee_id: string | null;
  employee_name: string | null;
  year: number;
  regime: FrontierRegimeCode | null;
  applicable: boolean;
  exchange_rate: string;
  exchange_rate_source: 'request' | 'parameters';
  income: { gross_chf: string; gross_eur: string; social_chf: string; social_eur: string };
  franchigia_eur: string;
  taxable_base_eur: string;
  swiss_tax: { theoretical_100_chf: string; share_percent: string; paid_chf: string; paid_eur: string };
  irpef: { gross_due_eur: string; attributable_eur: string; brackets: Art165Bracket[] };
  credit_art165_eur: string;
  residual_irpef_eur: string;
  excess_credit_eur: string;
  warnings: string[];
  frozen: { id: string; generated_at: string } | null;
}

export interface Art165Query {
  year: number;
  exchange_rate?: number | string | null;
  other_income_eur?: number | string | null;
}

export interface Art165SimulationPayload {
  year: number;
  gross_income_chf: number;
  social_contributions_chf: number;
  swiss_tax_paid_chf: number;
  exchange_rate: number;
  other_income_eur?: number | null;
}

export interface FrontierSalaryCertificate {
  year: number;
  employee: { name: string; birth_date: string | null; permit_type: string | null; residence_municipality: string | null };
  employer: { name: string; uid: string | null };
  period: { from: string; to: string };
  boxes: { gross_chf: string; social_chf: string; withholding_tax_chf: string; net_chf: string };
  box_15: {
    regime: FrontierRegimeCode | null;
    telework_ratio_percent: number;
    residence_municipality: { name: string; istat_code: string } | null;
    codes: string[];
  };
}

export interface FrontierAttendanceAttestation {
  year: number;
  days_in_switzerland: number;
  remote_days_italy: number;
  business_travel_days: number;
  leave_days: number;
  daily_return_days: number;
  nights_away: number;
  daily_return_compliant: boolean;
  weekly_return: boolean;
}

export interface MunicipalCompensationRow {
  istat_code: string;
  name: string;
  province: string;
  workers_count: number;
  days_worked_ch: number;
  gross_chf: string;
  withholding_tax_chf: string;
}

export interface MunicipalCompensation {
  year: number;
  rows: MunicipalCompensationRow[];
  totals: { workers_count: number; days_worked_ch: number; gross_chf: string; withholding_tax_chf: string };
}

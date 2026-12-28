/** Contracts of the stateless calculators under `tools/`: the API does every computation. */

export type VatCalculationMode = 'net' | 'gross';

export interface VatCountry {
  country: string;
  currency: string;
  cash_rounding: boolean;
  /** Percent, highest first; the zero rate is included. */
  rates: number[];
}

export interface VatRates {
  on_date: string;
  countries: VatCountry[];
}

export interface VatCalculatorInput {
  country: string;
  mode: VatCalculationMode;
  cash_rounding: boolean;
  rows: { amount: number; rate: number }[];
}

export interface VatCalculationRow {
  rate: number;
  net: number;
  vat: number;
  gross: number;
}

export interface VatCalculationGroup {
  rate: number;
  taxable: number;
  vat: number;
}

export interface VatCalculation {
  currency: string;
  rows: VatCalculationRow[];
  groups: VatCalculationGroup[];
  subtotal: number;
  vat_total: number;
  rounding: number;
  total: number;
}

export type MarginMode = 'price' | 'markup' | 'margin';

export interface MarginInput {
  country: string;
  vat_rate: number;
  cost: number;
  mode: MarginMode;
  value: number;
  discount_percent: number | null;
}

export interface MarginBlock {
  price: number;
  profit: number;
  markup_percent: number | null;
  margin_percent: number | null;
  vat: number;
  gross: number;
}

export interface MarginResult {
  currency: string;
  list: MarginBlock;
  discounted: MarginBlock | null;
  maximum_discount_percent: number | null;
}

export type WorkingHoursPeriod = 'week' | 'two_weeks' | 'month';

export type WorkingHoursStatus =
  'ok' | 'empty' | 'incomplete' | 'same_time' | 'pause_exceeds_shift';

export interface WorkingHoursEntry {
  date: string;
  start: string | null;
  end: string | null;
  pause_minutes: number;
}

export interface WorkingHoursInput {
  period: WorkingHoursPeriod;
  anchor: string;
  canton: string;
  exclude_holidays: boolean;
  days: WorkingHoursEntry[];
  contract_weekly_hours: number | null;
  hourly_rate: number | null;
  vacation_weeks: number;
  holiday_percent: number | null;
  thirteenth: boolean;
  name: string;
  employer: string;
}

export interface WorkingHoursDay {
  date: string;
  weekend: boolean;
  holiday: boolean;
  status: WorkingHoursStatus;
  minutes: number | null;
}

export interface WorkingHoursWage {
  hourly_rate: number;
  vacation_percent: number;
  holiday_percent: number;
  thirteenth_percent: number;
  base: number;
  vacation: number;
  holiday: number;
  thirteenth: number;
  gross: number;
  effective_hourly_rate: number;
}

export interface WorkingHoursResult {
  from: string;
  to: string;
  days: WorkingHoursDay[];
  total_minutes: number;
  total_decimal_hours: number;
  days_worked: number;
  holiday_count: number;
  target_minutes: number | null;
  balance_minutes: number | null;
  wage: WorkingHoursWage | null;
}

export type TeleworkKind = 'home' | 'half' | 'office' | 'trip' | 'off';
export type TeleworkDayKind = TeleworkKind | 'none';
export type TeleworkLevel = 'ok' | 'tax' | 'social';

export interface TeleworkInput {
  year: number;
  weekly_hours: number | null;
  workdays: number[];
  canton: string;
  exclude_holidays: boolean;
  days: { date: string; kind: TeleworkKind }[];
  name: string;
  employer: string;
}

export interface TeleworkRules {
  valid_from: string;
  tax_limit_percent: number;
  social_security_threshold_percent: number;
  maximum_non_return_days: number;
}

export interface TeleworkTotals {
  month: number | null;
  work_days: number;
  office_days: number;
  home_days: number;
  half_days: number;
  trip_days: number;
  off_days: number;
  work_hours: number;
  home_hours: number;
  share_percent: number | null;
  level: TeleworkLevel;
}

export interface TeleworkCalendarDay {
  date: string;
  kind: TeleworkDayKind;
  default_kind: TeleworkDayKind;
  holiday: boolean;
}

export interface TeleworkResult {
  year: number;
  rules: TeleworkRules;
  totals: TeleworkTotals;
  days_left: number;
  hours_left: number;
  trip_limit_exceeded: boolean;
  months: TeleworkTotals[];
  calendar: TeleworkCalendarDay[];
}

/** The canton codes of the holiday calendar of the API; codes are shown as they are. */
export const HOLIDAY_CANTONS: readonly string[] = [
  'AG',
  'AI',
  'AR',
  'BE',
  'BL',
  'BS',
  'FR',
  'GE',
  'GL',
  'GR',
  'JU',
  'LU',
  'NE',
  'NW',
  'OW',
  'SG',
  'SH',
  'SO',
  'SZ',
  'TG',
  'TI',
  'UR',
  'VD',
  'VS',
  'ZG',
  'ZH',
];

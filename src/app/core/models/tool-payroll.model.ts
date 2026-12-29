export type PayrollPeriod = 'month' | 'year';

export type NetSalarySituation = 'resident' | 'source' | 'cross_new' | 'cross_old';

/** The calendar years the API has payroll rates for. */
export const PAYROLL_TOOL_YEARS: readonly number[] = [2026, 2027];

/** The cantons cross-border workers from Italy work in. */
export const BORDER_CANTONS: readonly string[] = ['GR', 'TI', 'VS'];

/** What both payroll tools ask about the salary and the person. */
export interface PayrollSalaryInput {
  year: number;
  amount: number;
  period: PayrollPeriod;
  salaries_per_year: number;
  birth_year: number;
  canton: string;
  nbu_rate_percent: number | null;
  bvg_monthly: number | null;
}

export interface NetSalaryInput extends PayrollSalaryInput {
  situation: NetSalarySituation;
  manual_source_rate_percent: number | null;
  married: boolean;
  spouse_works: boolean;
  children: number;
  church: boolean;
  workload_here_percent: number | null;
  workload_total_percent: number | null;
  eur_per_chf: number | null;
  italian_surcharge_percent: number | null;
}

export interface EmployerCostInput extends PayrollSalaryInput {
  bu_rate_percent: number | null;
  ktg_rate_percent: number | null;
  fak_rate_percent: number | null;
  other_funds_rate_percent: number | null;
  administration_rate_percent: number | null;
}

export interface PayrollAmount {
  month: number;
  year: number;
}

export interface PayrollLine extends PayrollAmount {
  code: string;
  rate_percent: number | null;
}

export interface NetSalarySource {
  tariff_code: string;
  rate_percent: number | null;
  determining_income: number;
  minimum_tax_applied: boolean;
  manual: boolean;
}

export interface NetSalaryItaly {
  taxable_income: number;
  gross_irpef: number;
  deductions: number;
  swiss_tax_credit: number;
  residual_irpef: number;
  surcharges: number;
  due: number;
  net_year: number;
  net_per_instalment: number;
}

export interface NetSalaryResult {
  year: number;
  salaries_per_year: number;
  gross: PayrollAmount;
  lines: PayrollLine[];
  deductions: PayrollAmount;
  net: PayrollAmount;
  bvg_coordinated_salary: number;
  bvg_legal_monthly: number;
  source: NetSalarySource | null;
  net_eur: PayrollAmount | null;
  italy: NetSalaryItaly | null;
  warnings: string[];
}

export interface EmployerCostResult {
  year: number;
  salaries_per_year: number;
  gross: PayrollAmount;
  lines: PayrollLine[];
  contributions: PayrollAmount;
  total: PayrollAmount;
  average_month: number;
  surcharge_percent: number;
  bvg_coordinated_salary: number;
  bvg_legal_monthly: number;
  employee_net: PayrollAmount;
  warnings: string[];
}

/** A canton whose withholding tax tariff of a year was imported. */
export interface NetSalaryTariff {
  canton: string;
  valid_from: string;
}

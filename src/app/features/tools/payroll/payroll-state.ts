import {
  PAYROLL_TOOL_YEARS,
  PayrollPeriod,
  PayrollSalaryInput,
} from '@core/models/tool-payroll.model';
import { parseDecimal } from '@shared/utils/parse-decimal';

/** What both payroll tools keep about the salary; numbers stay as typed. */
export interface PayrollSalaryState {
  year: number;
  amount: string;
  period: PayrollPeriod;
  salaries: number;
  birthYear: string;
  canton: string;
  nbu: string;
  bvg: string;
}

export function initialSalaryState(today: Date = new Date()): PayrollSalaryState {
  const year = PAYROLL_TOOL_YEARS.includes(today.getFullYear())
    ? today.getFullYear()
    : PAYROLL_TOOL_YEARS[0];
  return {
    year,
    amount: '',
    period: 'month',
    salaries: 13,
    birthYear: '',
    canton: 'TI',
    nbu: '',
    bvg: '',
  };
}

export interface NumberRange {
  min: number;
  max: number;
  /** Whether the minimum itself is refused. */
  above?: boolean;
}

export interface OptionalNumber {
  value: number | null;
  invalid: boolean;
}

/** An empty field is no value; anything else must be a number in the range. Nothing is clamped. */
export function optionalNumber(text: string, locale: string, range: NumberRange): OptionalNumber {
  if (text.trim() === '') {
    return { value: null, invalid: false };
  }
  const value = parseDecimal(text, locale);
  const valid =
    value !== null && (range.above ? value > range.min : value >= range.min) && value <= range.max;
  return { value: valid ? value : null, invalid: !valid };
}

/** The youngest and oldest age the API calculates. */
const MINIMUM_AGE = 15;
const MAXIMUM_AGE = 65;
const MAXIMUM_SALARY = 100_000_000;

export interface ParsedSalary {
  /** Null while the salary or the person is incomplete or wrong. */
  input: PayrollSalaryInput | null;
  invalid: { amount: boolean; birthYear: boolean; nbu: boolean; bvg: boolean };
}

export function parseSalary(state: PayrollSalaryState, locale: string): ParsedSalary {
  const amount = optionalNumber(state.amount, locale, {
    min: 0,
    max: MAXIMUM_SALARY,
    above: true,
  });
  const nbu = optionalNumber(state.nbu, locale, { min: 0, max: 10 });
  const bvg = optionalNumber(state.bvg, locale, { min: 0, max: MAXIMUM_SALARY });
  const text = state.birthYear.trim();
  const born = /^\d{4}$/.test(text) ? Number(text) : null;
  const covered =
    born !== null && born >= state.year - MAXIMUM_AGE && born <= state.year - MINIMUM_AGE;
  const invalid = {
    amount: amount.invalid,
    birthYear: text !== '' && !covered,
    nbu: nbu.invalid,
    bvg: bvg.invalid,
  };
  if (amount.value === null || born === null || !covered || nbu.invalid || bvg.invalid) {
    return { input: null, invalid };
  }
  return {
    invalid,
    input: {
      year: state.year,
      amount: amount.value,
      period: state.period,
      salaries_per_year: state.salaries,
      birth_year: born,
      canton: state.canton,
      nbu_rate_percent: nbu.value,
      bvg_monthly: bvg.value,
    },
  };
}

/** Writes a rate of the payroll settings, such as "1.4750", the way the user writes numbers. */
export function rateText(value: unknown, locale: string): string {
  const number = Number(value);
  if (value === null || value === undefined || value === '' || !(number > 0)) {
    return '';
  }
  const text = String(number);
  return locale === 'it-IT' ? text.replace('.', ',') : text;
}

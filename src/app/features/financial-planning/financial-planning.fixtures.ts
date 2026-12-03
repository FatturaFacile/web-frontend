import {
  SfpAnnual,
  SfpAssessment,
  SfpCompare,
  SfpMeta,
  SfpMonth,
  SfpPlan,
  SfpPlanSummary,
  SfpScenario,
  SfpSimulation,
} from '@core';

/** Fixtures of the financial planning specs: a small two year plan with three preset scenarios. */

export const META: SfpMeta = {
  drivers: {
    volume_growth_pct: { group: 'revenue', unit: 'pct', min: -50, max: 100, step: 0.5, time_varying: true },
    price_index_pct: { group: 'revenue', unit: 'pct', min: -20, max: 50, step: 0.5, time_varying: true },
    cogs_inflation_pct: { group: 'costs', unit: 'pct', min: -20, max: 60, step: 0.5, time_varying: true },
    dso: { group: 'working_capital', unit: 'days', min: 0, max: 240, step: 1, time_varying: false },
    dpo: { group: 'working_capital', unit: 'days', min: 0, max: 240, step: 1, time_varying: false },
    dio: { group: 'working_capital', unit: 'days', min: 0, max: 365, step: 1, time_varying: false },
    interest_shock_bps: { group: 'macro', unit: 'bps', min: -500, max: 1000, step: 25, time_varying: true },
    fx_delta_pct: { group: 'macro', unit: 'pct', min: -50, max: 50, step: 0.5, time_varying: false },
    tfr_rate_pct: { group: 'hr', unit: 'pct', min: 0, max: 20, step: 0.01, time_varying: false },
    min_cash_buffer: { group: 'liquidity', unit: 'amount', min: 0, max: 10000000, step: 1000, time_varying: false },
  },
  jurisdictions: ['IT_OIC', 'CH_FER'],
  amortization_types: ['french', 'italian', 'bullet'],
  benchmarks: ['fixed', 'euribor', 'saron'],
  covenant_codes: ['dscr_6m', 'dscr_12m', 'pfn_ebitda', 'pfn_equity', 'min_liquidity'],
  default_covenants: [
    { code: 'dscr_12m', comparator: 'min', threshold: 1.2, warning_margin: 0.1, is_active: true },
    { code: 'pfn_ebitda', comparator: 'max', threshold: 4, warning_margin: 0.5, is_active: true },
  ],
  sensitivity_shocks: { volume_growth_pct: 5 },
  horizon_months: { min: 12, max: 60, default: 36 },
  monte_carlo: { min_iterations: 100, max_iterations: 5000, default_iterations: 500 },
};

export function scenario(kind: SfpScenario['kind'], id: string, drivers: Record<string, number> = { volume_growth_pct: 3, dso: 60 }, name: string | null = null): SfpScenario {
  return { id, plan_id: 'plan-1', kind, name, sort_order: 0, revenue_mix: [{ category: 'core', share_pct: 100, volume_growth_delta_pct: 0, price_index_delta_pct: 0 }], drivers, overrides: [] };
}

export const PLAN_SUMMARY: SfpPlanSummary = {
  id: 'plan-1',
  name: 'Plan 2027',
  description: null,
  jurisdiction: 'IT_OIC',
  currency: 'EUR',
  fx_chf_eur: null,
  horizon_months: 24,
  start_month: '2027-01-01',
  status: 'draft',
  opening_source: 'manual',
  opening_as_of: null,
  created_at: null,
};

export const PLAN: SfpPlan = {
  ...PLAN_SUMMARY,
  opening: { cash: 100000 },
  scenarios: [scenario('base', 'sc-base'), scenario('optimistic', 'sc-opt', { volume_growth_pct: 6, dso: 45 }), scenario('stress', 'sc-stress', { volume_growth_pct: -8, dso: 90 })],
  headcount: [{ id: 'h1', role: 'Engineer', headcount: 2, gross_annual_salary: 50000, start_month: 1, end_month: null }],
  capex: [{ id: 'c1', category: 'Machinery', amount: 120000, month: 3, useful_life_months: 60, depreciation_start_month: null }],
  debts: [{ id: 'd1', name: 'Term loan', principal: 200000, start_month: 1, duration_months: 48, amortization: 'french', benchmark: 'fixed', fixed_rate_pct: 4, spread_bps: 0 }],
  covenants: [{ id: 'k1', code: 'dscr_12m', comparator: 'min', threshold: 1.2, warning_margin: 0.1, is_active: true }],
};

export function month(index: number, period: string, overrides: { revenue?: number; check?: number; opening?: number; closing?: number } = {}): SfpMonth {
  const revenue = overrides.revenue ?? 100000;

  return {
    index,
    period,
    iterations: 3,
    income: { revenue, cogs: -60000, gross_margin: revenue - 60000, personnel: -20000, personnel_gross: -14000, personnel_charges: -4000, personnel_pension: -1000, personnel_tfr: -1000, opex: -5000, ebitda: revenue - 85000, depreciation: -2000, ebit: revenue - 87000, interest_expense: -500, interest_income: 0, fx_result: 0, ebt: revenue - 87500, taxes: -3000, net_income: revenue - 90500 },
    balance: { cash: 100000, receivables: 50000, inventory: 20000, vat_credit: 0, fixed_assets_net: 200000, total_assets: 370000, overdraft: 0, payables: 30000, vat_payable: 0, tax_payable: 5000, provision: 10000, term_debt: 150000, total_liabilities: 195000, share_capital: 100000, legal_reserves: 0, retained_earnings: 50000, current_net_income: 25000, total_equity: 175000, total_liabilities_equity: 370000, check: overrides.check ?? 0 },
    cashflow: { net_income: 10000, depreciation: 2000, provision_change: 1000, interest_addback: 500, before_working_capital: 13500, delta_receivables: -2000, delta_inventory: -500, delta_payables: 1500, delta_vat: 0, delta_taxes: -500, operating: 12000, capex: -1000, investing: -1000, drawdowns: 0, principal_repayments: -3000, interest_paid: -500, dividends: 0, financing: -3500, net_cash_flow: 7500, opening_cash: overrides.opening ?? 100000, closing_cash: overrides.closing ?? 107500, taxes_paid: 500 },
    debt: { principal: 3000, interest: 500, revolver_interest: 0, debt_service: 3500, net_financial_position: 50000, liquidity: 120000, credit_limit: 20000, min_cash_buffer: 10000 },
  };
}

export const MONTHS: SfpMonth[] = [
  month(1, '2027-01', { opening: 100000, closing: 107500 }),
  month(2, '2027-02', { opening: 107500, closing: 115000 }),
  month(3, '2027-03', { opening: 115000, closing: 122500 }),
];

export const ANNUAL: SfpAnnual[] = [
  { index: 1, label: 'Y1', from: '2027-01', to: '2027-12', months: 12, income: { revenue: 1200000, ebitda: 180000 }, balance: { cash: 190000, check: 0 }, cashflow: { operating: 144000, closing_cash: 190000 }, debt: { debt_service: 42000 } },
  { index: 2, label: 'Y2', from: '2028-01', to: '2028-12', months: 12, income: { revenue: 1300000, ebitda: 210000 }, balance: { cash: 260000, check: 0 }, cashflow: { operating: 170000, closing_cash: 260000 }, debt: { debt_service: 42000 } },
];

export function assessment(code: string, status: SfpAssessment['status'], overrides: Partial<SfpAssessment> = {}, group: SfpAssessment['group'] = 'covenant'): SfpAssessment {
  return {
    code,
    group,
    status,
    comparator: 'min',
    threshold: 1.2,
    margin: 0.1,
    worst_value: 1.35,
    unbounded: false,
    worst_month: 5,
    first_warning_month: null,
    first_warning_period: null,
    first_breach_month: null,
    first_breach_period: null,
    breach_months: 0,
    ...overrides,
  };
}

export const SIMULATION: SfpSimulation = {
  plan: { id: 'plan-1', name: 'Plan 2027', jurisdiction: 'IT_OIC', currency: 'EUR', horizon_months: 24, start_month: '2027-01-01' },
  scenario: { id: 'sc-base', kind: 'base', name: null },
  drivers: { values: { volume_growth_pct: 3, dso: 60 }, overrides: [] },
  opening: { cash: 100000 },
  months: MONTHS,
  annual: ANNUAL,
  kpis: { ending_cash: 122500, min_cash: 100000, min_liquidity: 110000, total_ebitda: 45000, ebitda_margin_pct: 15, min_dscr_12m: 1.35, max_pfn_ebitda: null },
  overall: 'amber',
  assessments: [
    assessment('dscr_6m', 'green'),
    assessment('dscr_12m', 'amber', { first_warning_period: '2027-09', first_warning_month: 9 }),
    assessment('pfn_ebitda', 'red', { comparator: 'max', threshold: 4, worst_value: 5.2, first_breach_period: '2027-11', first_breach_month: 11 }),
    assessment('min_liquidity', 'green', { worst_value: 110000, threshold: 10000 }),
    assessment('it_art_2446', 'green', {}, 'governance'),
  ],
  governance: { code: 'it_art_2086', status: 'green', checks: [assessment('it_art_2446', 'green', {}, 'governance'), assessment('it_fiscal_debt', 'amber', { first_warning_period: '2027-04' }, 'governance')] },
  series: { dscr_6m: [1.5, 1.4, 1.4], dscr_12m: [null, 1.3, 1.35], pfn_ebitda: [3, 3.2, 3.1], pfn_equity: [0.5, 0.5, 0.5], min_liquidity: [110000, 112000, 115000], equity: [175000, 176000, 177000], total_assets: [370000, 372000, 374000] },
  solver: { max_iterations: 4, tolerance: 0.001, horizon_months: 24, all_balanced: true },
  sensitivity: {
    baseline: { ending_cash: 122500, min_dscr_12m: 1.35, total_ebitda: 45000 },
    drivers: [
      { driver: 'dso', shock: 10, low: { ending_cash: 125000, min_dscr_12m: 1.4, total_ebitda: 45000 }, high: { ending_cash: 118000, min_dscr_12m: 1.3, total_ebitda: 45000 }, delta_low: { ending_cash: 2500, min_dscr_12m: 0.05, total_ebitda: 0 }, delta_high: { ending_cash: -4500, min_dscr_12m: -0.05, total_ebitda: 0 }, swing_ending_cash: 7000 },
      { driver: 'volume_growth_pct', shock: 5, low: { ending_cash: 100000, min_dscr_12m: 1.1, total_ebitda: 30000 }, high: { ending_cash: 140000, min_dscr_12m: 1.6, total_ebitda: 60000 }, delta_low: { ending_cash: -22500, min_dscr_12m: -0.25, total_ebitda: -15000 }, delta_high: { ending_cash: 17500, min_dscr_12m: 0.25, total_ebitda: 15000 }, swing_ending_cash: 40000 },
    ],
  },
  persisted: false,
};

export const COMPARE: SfpCompare = {
  plan: SIMULATION.plan,
  scenarios: [
    {
      scenario: { id: 'sc-base', kind: 'base', name: null },
      kpis: {},
      overall: 'green',
      assessments: [],
      annual: [],
      series: { periods: ['2027-01', '2027-02', '2027-03'], closing_cash: [107500, 115000, 122500], dscr_6m: [1.5, 1.4, 1.4], dscr_12m: [null, 1.3, 1.35], liquidity: [120000, 125000, 130000] },
    },
    {
      scenario: { id: 'sc-stress', kind: 'stress', name: null },
      kpis: {},
      overall: 'red',
      assessments: [],
      annual: [],
      series: { periods: ['2027-01', '2027-02', '2027-03'], closing_cash: [100000, 90000, 80000], dscr_6m: [1, 0.9, 0.8], dscr_12m: [null, 0.9, 0.8], liquidity: [110000, 100000, 90000] },
    },
  ],
};

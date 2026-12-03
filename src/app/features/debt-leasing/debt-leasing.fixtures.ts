import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  DlAlert,
  DlCommission,
  DlCommissionForecast,
  DlCompliance,
  DlFacility,
  DlGuarantee,
  DlInstallment,
  DlLeasing,
  DlLoan,
  DlMaxicanone,
  DlNotaIntegrativa,
  DlNotaRow,
  DlPfn,
  DlReferenceRate,
  DlSimulation,
} from '@core';

/** Wraps data in the envelope of the API. */
export function envelope<T>(data: T, meta?: { total: number }) {
  return {
    success: true,
    message: '',
    data,
    ...(meta ? { meta: { current_page: 1, per_page: 15, last_page: 1, ...meta } } : {}),
  };
}

/** The translation service as the components see it: the key comes back, so the specs assert on keys. */
export function i18nStub() {
  return {
    currentLanguage: signal('en'),
    locale: signal('en'),
    formatOverrides: signal(null),
    setLanguage: vi.fn(),
    translate: (key: string) => key,
    instant: (key: string) => key,
  };
}

export const loan: DlLoan = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'MUT-2026-01',
  description: 'Mortgage on the plant',
  contract_number: 'C-778',
  bank_partner_id: '22222222-2222-4222-8222-222222222222',
  bank_name: 'Banca Esempio',
  ledger_account_id: null,
  interest_expense_account_id: null,
  fees_expense_account_id: null,
  payment_bank_account_id: null,
  jurisdiction: 'IT',
  loan_type: 'mortgage_it',
  mortgage_rank: 'none',
  currency: 'EUR',
  principal_amount: '120000.00',
  residual_principal: '120000.00',
  disbursement_date: '2026-01-01',
  first_installment_date: '2026-02-01',
  maturity_date: '2028-01-01',
  duration_months: 24,
  installment_frequency: 'monthly',
  interest_type: 'fixed',
  base_rate_percent: '4.2000',
  spread_bps: '0',
  floor_rate_percent: null,
  cap_rate_percent: null,
  saron_lookback_days: 5,
  saron_observation_shift: false,
  amortization_method: 'french_constant_installment',
  amortization_mode: 'direct',
  amortizing_amount: null,
  amortization_months: null,
  borrower_retirement_date: null,
  day_count_convention: 'act_365',
  ancillary_fees_per_installment: '0.00',
  upfront_costs: '0.00',
  early_settlement_penalty_percent: '1.0000',
  taeg_isc_percent: '4.3000',
  tegm_usury_threshold_percent: '9.0000',
  usury_exceeded: false,
  status: 'active',
  renegotiated_from_id: null,
  settled_at: null,
  schedule_generated_at: '2026-01-01T10:00:00+00:00',
  notes: null,
};

export const swissLoan: DlLoan = {
  ...loan,
  id: '33333333-3333-4333-8333-333333333333',
  code: 'HYP-CH-01',
  jurisdiction: 'CH',
  loan_type: 'swiss_saron_mortgage',
  mortgage_rank: 'second_rank',
  currency: 'CHF',
  interest_type: 'floating_saron_compound',
  amortization_method: 'swiss_direct_indirect',
  amortization_mode: 'indirect',
  taeg_isc_percent: null,
  tegm_usury_threshold_percent: null,
};

export function installment(number: number, overrides: Partial<DlInstallment> = {}): DlInstallment {
  return {
    id: `inst-${number}`,
    owner_type: 'loan',
    owner_id: loan.id,
    installment_number: number,
    due_date: `2026-0${number + 1}-01`,
    period_start_date: `2026-0${number}-01`,
    period_end_date: `2026-0${number + 1}-01`,
    day_count_days: 31,
    applied_annual_rate_percent: '4.2000',
    opening_principal: '120000.00',
    principal_share: '4700.00',
    interest_share: '420.00',
    ancillary_fees: '0.00',
    total_installment_amount: '5120.00',
    closing_principal: '115300.00',
    indirect_amortization_contribution: '0.00',
    maxicanone_deferral_quota: '0.00',
    is_recalculated: false,
    payment_status: 'scheduled',
    journal_entry_id: null,
    posted_at: null,
    paid_at: null,
    cashflow_synced_at: null,
    ...overrides,
  };
}

/** A schedule with a paid, a posted and two scheduled installments. */
export const schedule: DlInstallment[] = [
  installment(1, { payment_status: 'paid', paid_at: '2026-02-01', journal_entry_id: 'je-1' }),
  installment(2, { payment_status: 'posted_to_ledger', journal_entry_id: 'je-2' }),
  installment(3),
  installment(4),
];

export const compliance: DlCompliance = {
  violations: [],
  findings: [
    {
      code: 'usury_threshold_respected',
      severity: 'info',
      params: { effective_rate: '4.3000', threshold: '9.0000', tegm: '7.2000' },
    },
  ],
  effective_rate_percent: '4.3000',
  usury_threshold_percent: '9.0000',
};

export const simulation: DlSimulation = {
  loan_id: loan.id,
  currency: 'EUR',
  current_rate_percent: '4.2000',
  early_settlement: {
    target_date: '2026-06-01',
    last_paid_installment: 4,
    residual_principal: '100000.00',
    accrued_interest: '350.00',
    penalty_amount: '1000.00',
    total_payoff: '101350.00',
    future_interest_avoided: '6200.00',
    remaining_installments: 20,
    penalty_percent: '1.0000',
  },
  renegotiation: {
    residual_principal: '100000.00',
    current: {
      installments: 20,
      total_interest: '7000.00',
      total_paid: '107000.00',
      next_installment: '5350.00',
    },
    renegotiated: {
      installments: 20,
      total_interest: '5500.00',
      total_paid: '106000.00',
      next_installment: '5275.00',
      schedule: [],
    },
    interest_delta: '-1500.00',
    installment_delta: '-75.00',
    new_rate_percent: '3.2000',
    renegotiation_cost: '500.00',
    break_even_installments: 7,
  },
};

export const pfn: DlPfn = {
  as_of: '2026-12-02',
  reporting_currency: 'EUR',
  totals: {
    short_term_debt: '40000.00',
    long_term_debt: '160000.00',
    lease_liabilities: '20000.00',
    gross_debt: '220000.00',
    cash_and_equivalents: '70000.00',
    cash: '60000.00',
    liquid_financial_assets: '10000.00',
    net_financial_position: '150000.00',
    weighted_average_cost_of_debt_percent: '3.9000',
    fixed_share_percent: '70.00',
    floating_share_percent: '30.00',
    off_balance_sheet_guarantees: '80000.00',
    off_balance_sheet_lease_commitments: '30000.00',
  },
  by_currency: [
    {
      currency: 'EUR',
      rate_to_reporting: '1.000000',
      short_term_debt: '40000.00',
      long_term_debt: '160000.00',
      lease_liabilities: '20000.00',
      cash: '60000.00',
      liquid_financial_assets: '10000.00',
      pfn: '150000.00',
    },
    {
      currency: 'USD',
      rate_to_reporting: null,
      short_term_debt: '1000.00',
      long_term_debt: '0.00',
      lease_liabilities: '0.00',
      cash: '0.00',
      liquid_financial_assets: '0.00',
      pfn: '1000.00',
    },
  ],
  by_institution: [
    { institution_id: 'bank-1', institution: 'Banca Esempio', amount: '150000.00' },
    { institution_id: 'bank-2', institution: 'Leasing SA', amount: '70000.00' },
  ],
  by_rate_type: { fixed: '154000.00', variable: '66000.00' },
  composition: { loans: '50000.00', mortgages: '150000.00', leasing: '20000.00' },
  maturity_ladder: [
    { bucket: 'up_to_12_months', amount: '40000.00' },
    { bucket: 'one_to_two_years', amount: '20000.00' },
    { bucket: 'two_to_five_years', amount: '80000.00' },
    { bucket: 'over_five_years', amount: '80000.00' },
  ],
  unconverted_currencies: ['USD'],
};

export const alerts: DlAlert[] = [
  {
    id: 'alert-1',
    bank_guarantee_id: 'g-1',
    credit_facility_line_id: null,
    alert_type: 'expiry_approaching',
    severity: 'warning',
    due_date: '2026-12-20',
    params: { guarantee_number: 'GAR-1', days_left: 18 },
    status: 'open',
    acknowledged_at: null,
  },
];

export const guarantee: DlGuarantee = {
  id: 'g-1',
  guarantee_number: 'GAR-1',
  guarantee_purpose: 'performance_bond',
  description: null,
  issuer_bank_or_insurance_id: 'bank-1',
  issuer_name: 'Banca Esempio',
  beneficiary_partner_id: 'client-1',
  beneficiary_name: 'Comune di Esempio',
  credit_facility_line_id: 'f-1',
  facility_code: 'CAST-1',
  commission_expense_account_id: null,
  currency: 'EUR',
  guaranteed_amount: '50000.00',
  commission_rate_percent: '1.2000',
  commission_billing_frequency: 'quarterly',
  minimum_commission_amount: '0.00',
  issue_date: '2026-01-10',
  expiry_date: '2027-01-10',
  project_completion_expected_date: null,
  auto_renewal_flag: true,
  auto_renewal_notice_days: 30,
  renewal_notice_deadline: '2026-12-11',
  released_returned_at: null,
  called_at: null,
  called_amount: null,
  status: 'active',
  notes: null,
};

export const facility: DlFacility = {
  id: 'f-1',
  code: 'CAST-1',
  description: null,
  issuer_bank_id: 'bank-1',
  issuer_name: 'Banca Esempio',
  currency: 'EUR',
  ceiling_amount: '100000.00',
  valid_from: null,
  valid_until: null,
  is_active: true,
  used_amount: '95000.00',
  available_amount: '5000.00',
  utilization_percent: '95.00',
};

export const commission: DlCommission = {
  id: 'c-1',
  bank_guarantee_id: 'g-1',
  period_start_date: '2026-01-10',
  period_end_date: '2026-04-10',
  due_date: '2026-04-10',
  base_amount: '50000.00',
  rate_percent: '1.2000',
  commission_amount: '150.00',
  status: 'scheduled',
  journal_entry_id: null,
};

export const forecast: DlCommissionForecast = {
  total: '450.00',
  by_month: { '2027-01': '150.00', '2026-12': '300.00' },
  items: [],
};

export const rate: DlReferenceRate = {
  id: 'r-1',
  benchmark: 'saron',
  category: null,
  fixing_date: '2026-11-30',
  rate_percent: '0.4500',
  source: 'SNB',
};

export const lease: DlLeasing = {
  id: 'l-1',
  contract_number: 'LEA-1',
  description: null,
  lessor_company_id: 'lessor-1',
  lessor_name: 'Leasing SA',
  linked_asset_id: null,
  lease_liability_account_id: null,
  interest_expense_account_id: null,
  lease_cost_account_id: null,
  prepaid_account_id: null,
  asset_acquisition_account_id: null,
  payment_bank_account_id: null,
  currency: 'EUR',
  asset_value: '60000.00',
  initial_down_payment_maxicanone: '6000.00',
  monthly_installments_count: 48,
  periodic_installment_amount: '1200.00',
  final_redemption_buyout_amount: '600.00',
  installment_frequency: 'monthly',
  implicit_interest_rate_tir: '3.1000',
  start_date: '2026-01-01',
  end_date: '2029-12-31',
  total_contract_days: 1460,
  useful_life_months: 60,
  accounting_method: 'financial_commitment_oic12',
  status: 'active',
  schedule_generated_at: null,
  notes: null,
};

export const maxicanone: DlMaxicanone = {
  applicable: true,
  total_contract_days: 1460,
  maxicanone: '6000.00',
  rows: [
    {
      fiscal_year: 2026,
      days: 365,
      competence_amount: '1500.00',
      cumulative_competence: '1500.00',
      deferred_asset_end_of_year: '4500.00',
      posted: true,
      movement_amount: '1500.00',
      journal_entry_id: 'je-9',
    },
    {
      fiscal_year: 2027,
      days: 365,
      competence_amount: '1500.00',
      cumulative_competence: '3000.00',
      deferred_asset_end_of_year: '3000.00',
      posted: false,
      movement_amount: null,
      journal_entry_id: null,
    },
  ],
};

function notaRow(year: number, factor: number): DlNotaRow {
  const money = (value: number) => (value * factor).toFixed(2);
  return {
    fiscal_year: year,
    implicit_asset_value: money(60000),
    depreciation_of_year: money(12000),
    cumulative_depreciation: money(12000),
    net_book_value: money(48000),
    implicit_liability: money(50000),
    financial_charges: money(1800),
    installments_paid: money(14400),
    maxicanone_competence: money(1500),
    deferred_maxicanone: money(4500),
    patrimonial_cost: money(15900),
    financial_method_cost: money(13800),
    pre_tax_result_delta: money(2100),
    cumulative_result_delta: money(2100),
    equity_effect_gross: money(-1900),
    tax_effect: money(-456),
    equity_effect_net: money(-1444),
  };
}

export const nota: DlNotaIntegrativa = {
  tax_rate_percent: '24.00',
  fiscal_year: null,
  contracts: [
    {
      leasing_id: 'l-1',
      contract_number: 'LEA-1',
      currency: 'EUR',
      implicit_rate_percent: '3.1000',
      rows: [notaRow(2026, 1), notaRow(2027, 0.8)],
    },
  ],
  totals: [notaRow(2026, 1), notaRow(2027, 0.8)],
};

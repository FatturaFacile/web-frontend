import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  IpAgreement,
  IpCoverageCountry,
  IpDashboard,
  IpLedger,
  IpPatentBoxCompute,
  IpStatement,
  IpStatementPreview,
  IpTraceabilityRow,
} from '@core';

/** Fixtures shared by the specs of the intellectual property feature. */

export const wrap = <T>(data: T, meta?: object) => ({
  success: true,
  message: 'ok',
  data,
  ...(meta ? { meta } : {}),
});

export const pageMeta = { current_page: 1, last_page: 1, per_page: 20, total: 1 };

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
}

export const dashboard: IpDashboard = {
  active_families: 4,
  total_families: 6,
  alert_window: { d90: 3, d60: 2, d30: 1, grace: 1 },
  protected_revenue: { EUR: 120000, CHF: 50000 },
  quarter: { start: '2026-10-01', end: '2026-12-31' },
  quarterly_net_royalties: { receivable: { EUR: 9000 }, payable: [] },
  patent_box_savings: { fiscal_year: 2025, amounts: { EUR: 7000 } },
  upcoming_deadlines: [
    {
      id: 'a-1',
      filing_id: 'f-1',
      application_number: 'EP123',
      country_code: 'EP',
      fee_type: 'PATENT_ANNUITY',
      cycle: 3,
      due_date: '2026-12-20',
      grace_period_end_date: '2027-06-20',
      payment_status: 'DUE_SOON',
      amount: 450,
      currency: 'EUR',
    },
  ],
};

export const coverage: IpCoverageCountry[] = [
  {
    country_code: 'CH',
    status: 'GRANTED',
    filings: [
      {
        id: 'f-1',
        family_code: 'FAM-1',
        family_title: 'Widget',
        office: 'IPI_CH',
        application_number: 'CH0001',
        registration_grant_number: 'CH-G1',
        status: 'GRANTED_REGISTERED',
        expiration_date: '2040-01-01',
      },
    ],
  },
  {
    country_code: 'IT',
    status: 'EXPIRING',
    filings: [
      {
        id: 'f-2',
        family_code: 'FAM-1',
        family_title: 'Widget',
        office: 'UIBM_IT',
        application_number: 'IT0001',
        registration_grant_number: null,
        status: 'FILED',
        expiration_date: '2027-03-01',
      },
    ],
  },
  {
    country_code: 'BR',
    status: 'PENDING',
    filings: [
      {
        id: 'f-3',
        family_code: 'FAM-2',
        family_title: 'Gadget',
        office: 'OTHER',
        application_number: 'BR0001',
        registration_grant_number: null,
        status: 'FILED',
        expiration_date: null,
      },
    ],
  },
];

export const traceability: IpTraceabilityRow[] = [
  {
    family_id: 'fam-1',
    code: 'FAM-1',
    title: 'Widget',
    ip_type: 'PATENT',
    status: 'GRANTED_REGISTERED',
    skus: ['SKU-1', 'SKU-2'],
    asset_ids: ['as-1'],
    asset_value: 50000,
    protected_revenue: { EUR: 120000 },
    oecd_nexus_ratio: 0.85,
  },
];

export const agreement = (overrides: Partial<IpAgreement> = {}): IpAgreement => ({
  id: 'ag-1',
  contract_code: 'LIC-1',
  title: 'Licence out',
  direction: 'LICENSING_OUT',
  counterparty_id: 'c-1',
  ip_family_ids: ['fam-1'],
  covered_product_skus: ['SKU-1'],
  territory_codes: ['IT'],
  exclusivity: 'NON_EXCLUSIVE',
  effective_date: '2026-01-01',
  expiration_date: null,
  royalty_basis: 'NET_SALES_PERCENTAGE',
  tier_mode: 'PROGRESSIVE',
  royalty_rate_tiers: [{ min: 0, max: null, rate_percent: 5, fixed_unit_amount: null }],
  deductible_items_config: { returns: true, unconditional_discounts: true, freight: false },
  billing_frequency: 'QUARTERLY',
  minimum_guarantee_amount: 1000,
  minimum_guarantee_period: 'QUARTERLY',
  upfront_advance_amount: 5000,
  advance_recoupment_balance: 3000,
  withholding_tax_regime: 'NONE',
  withholding_tax_rate: 0,
  currency: 'EUR',
  status: 'ACTIVE',
  ...overrides,
});

export const statementPreview: IpStatementPreview = {
  period: { start: '2026-10-01', end: '2026-12-31', months: 3 },
  statement: {
    gross_sales_amount: 100000,
    deductions_amount: 10000,
    net_royalty_base_amount: 90000,
    units_sold: 900,
    tier_breakdown: [
      {
        tier: 1,
        from: 0,
        to: null,
        base: 90000,
        rate_percent: 5,
        fixed_unit_amount: null,
        amount: 4500,
      },
    ],
    calculated_royalty_amount: 4500,
    advance_recouped_amount: 3000,
    net_royalty_after_recoupment: 1500,
    minimum_guarantee_target: 2000,
    minimum_guarantee_shortfall_amount: 500,
    total_payable_or_receivable_gross: 2000,
    withholding_tax_rate: 5,
    withholding_tax_amount: 100,
    net_settlement_amount: 1900,
  },
  source_data: {
    erp: { gross: 100000, returns: 8000, discounts: 2000, freight: 0, units: 900 },
    reported: { returns: 8000 },
    used: { gross: 100000, returns: 8000, discounts: 2000, freight: 0, units: 900 },
  },
};

export const statement = (overrides: Partial<IpStatement> = {}): IpStatement => ({
  ...statementPreview.statement!,
  id: 'st-1',
  agreement_id: 'ag-1',
  statement_number: 'RS-2026-0001',
  period_start: '2026-10-01',
  period_end: '2026-12-31',
  currency: 'EUR',
  generated_invoice_id: null,
  generated_invoice_type: null,
  source_data: statementPreview.source_data,
  status: 'DRAFT',
  confirmed_at: null,
  ...overrides,
});

export const italianCompute: IpPatentBoxCompute = {
  ip_family_id: 'fam-1',
  fiscal_year: 2025,
  tax_regime: 'IT_DL_146_2021_SUPER_DEDUCTION_110',
  currency: 'EUR',
  costs: {
    qualifying_rd_internal_costs: 100000,
    qualifying_rd_unrelated_outsourced_costs: 20000,
    non_qualifying_related_party_rd_costs: 10000,
    ip_acquisition_costs: 0,
  },
  sources: {
    internal: { origin: 'timesheets', rd_project_id: 'p-1' },
    acquisition: { origin: 'fixed_assets' },
    income: { origin: 'royalty_statements' },
    expenses: 0,
  },
  oecd_nexus_ratio: 1,
  eligible_ip_gross_income: 300000,
  eligible_ip_net_profit: 150000,
  ch: null,
  it: {
    tracking: [
      { fiscal_year: 2023, qualifying_costs: 40000, status: 'UNLOCKED', unlock_year: 2025 },
      { fiscal_year: 2024, qualifying_costs: 50000, status: 'ACCUMULATING', unlock_year: null },
      { fiscal_year: 2015, qualifying_costs: 10000, status: 'EXPIRED', unlock_year: null },
    ],
    unlocked_costs: 40000,
    super_deduction_amount: 44000,
    accumulating_costs: 50000,
    expired_costs: 10000,
    estimated_tax_saving: 12276,
  },
  grant_year: 2025,
  estimated_tax_saving_amount: 12276,
};

export const swissCompute: IpPatentBoxCompute = {
  ...italianCompute,
  tax_regime: 'CH_LAID_ART_24A_CANTONAL',
  currency: 'CHF',
  it: null,
  ch: {
    nexus_qualifying_profit: 150000,
    relief_pct: 90,
    tax_exempt_ip_income: 135000,
    estimated_tax_saving: 17550,
    rd_super_deduction_total: 180000,
    rd_super_deduction_extra: 60000,
  },
  estimated_tax_saving_amount: 17550,
};

export const ledger = (overrides: Partial<IpLedger> = {}): IpLedger => ({
  id: 'lg-1',
  ip_family_id: 'fam-1',
  fiscal_year: 2025,
  tax_regime: 'IT_DL_146_2021_SUPER_DEDUCTION_110',
  qualifying_rd_internal_costs: 100000,
  qualifying_rd_unrelated_outsourced_costs: 20000,
  non_qualifying_related_party_rd_costs: 10000,
  ip_acquisition_costs: 0,
  oecd_nexus_ratio: 1,
  eligible_ip_gross_income: 300000,
  eligible_ip_net_profit: 150000,
  ch_cantonal_relief_percentage: null,
  ch_tax_exempt_ip_income: 0,
  ch_rd_super_deduction_extra_amount: 0,
  it_super_deduction_110_amount: 44000,
  it_recapture_8yr_tracking: italianCompute.it?.tracking ?? null,
  estimated_tax_saving_amount: 12276,
  currency: 'EUR',
  penalty_protection_dossier_status: 'READY_FOR_TIMESTAMP',
  digital_timestamp_hash: 'a'.repeat(64),
  digital_timestamp_at: null,
  digital_timestamp_provider: null,
  digital_timestamp_qualified: false,
  family: { id: 'fam-1', code: 'FAM-1', title: 'Widget' },
  ...overrides,
});

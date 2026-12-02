import { signal } from '@angular/core';
import { vi } from 'vitest';
import {
  MspAsset,
  MspCloudSubscription,
  MspContract,
  MspDashboard,
  MspDeduction,
  MspDeductionPreview,
  MspDistributorInvoice,
  MspEnvelope,
  MspFinding,
  MspPageMeta,
  MspReconciliationRun,
  MspSeatPreview,
  MspSlaMatrix,
  MspTicketOverview,
  MspTicketSla,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    locale: signal('en'),
    formatOverrides: signal(null),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const pageMeta: MspPageMeta = { current_page: 1, per_page: 25, total: 2, last_page: 1 };

export function wrap<T>(data: T, meta?: MspPageMeta): MspEnvelope<T> {
  return { success: true, message: 'ok', data, ...(meta ? { meta } : {}) };
}

export function contract(id: string, overrides: Partial<MspContract> = {}): MspContract {
  return {
    id,
    contract_number: `MSP-${id}`,
    name: `Support ${id}`,
    status: 'active',
    customer_id: 'cust-1',
    customer_name: 'Acme SA',
    sla_policy_matrix_id: 'm-1',
    sla_policy_matrix_name: 'Gold',
    starts_on: '2028-01-01',
    ends_on: '2028-12-31',
    purchased_hours: 100,
    rollover_hours: 0,
    consumed_hours: 40,
    balance_hours: 60,
    total_hours: 100,
    consumed_percent: 40,
    min_hours_threshold: 10,
    is_low_balance: false,
    increment_minutes: 15,
    grace_minutes: 5,
    multiplier_mode: 'highest',
    band_multipliers: { business: 1, after_hours: 1.5, weekend: 2, holiday: 2 },
    priority_multipliers: { P1: 1.5, P2: 1.25, P3: 1, P4: 1 },
    business_hours: { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' },
    timezone: 'Europe/Rome',
    holiday_country: 'IT',
    holiday_region: null,
    rollover_policy: 'none',
    rollover_cap_hours: null,
    auto_renewal_proposal: false,
    renewal_pack_hours: 50,
    renewal_hourly_rate: 80,
    renewal_tax_rate: 22,
    monthly_fee: 0,
    hourly_rate: 90,
    currency: 'EUR',
    service_contract_id: null,
    financial_links: null,
    notes: null,
    burn_rate_hours_30d: 12,
    days_to_depletion: 150,
    created_at: '2028-01-01T08:00:00Z',
    ...overrides,
  };
}

export function deduction(id: string, overrides: Partial<MspDeduction> = {}): MspDeduction {
  return {
    id,
    msp_contract_id: 'c-1',
    ticket_id: 't-1',
    ticket_number: 'TCK-1',
    kind: 'ticket_time',
    worked_at: '2028-02-01T10:00:00Z',
    raw_minutes: 62,
    grace_applied: true,
    rounded_minutes: 60,
    time_band: 'business',
    priority: 'P3',
    multiplier: 1,
    deducted_hours: 1,
    credited_hours: 0,
    balance_after: 59,
    description: null,
    reason: null,
    reverses_id: null,
    is_reversed: false,
    technician_id: 'u-1',
    operator_user_id: 'u-1',
    created_at: '2028-02-01T10:05:00Z',
    ...overrides,
  };
}

export function preview(overrides: Partial<MspDeductionPreview> = {}): MspDeductionPreview {
  return {
    raw_minutes: 62,
    grace_applied: true,
    rounded_minutes: 60,
    time_band: 'after_hours',
    priority: 'P1',
    band_multiplier: 1.5,
    priority_multiplier: 1.5,
    multiplier: 1.5,
    deducted_hours: 1.5,
    balance_before: 60,
    balance_after: 58.5,
    covered: true,
    contract_id: 'c-1',
    ...overrides,
  };
}

export function seatPreview(overrides: Partial<MspSeatPreview> = {}): MspSeatPreview {
  return {
    event_type: 'upgrade',
    quantity_before: 10,
    quantity_after: 15,
    delta_quantity: 5,
    effective_date: '2028-06-11',
    unit_price: 12,
    period_start: '2028-06-01',
    period_end: '2028-06-30',
    period_days: 30,
    active_days: 20,
    ratio: 0.6667,
    amount: 40,
    tax_rate: 22,
    tax_amount: 8.8,
    gross_amount: 48.8,
    currency: 'EUR',
    next_period_amount: 180,
    ...overrides,
  };
}

export function subscription(
  id: string,
  overrides: Partial<MspCloudSubscription> = {},
): MspCloudSubscription {
  return {
    id,
    customer_id: 'cust-1',
    customer_name: 'Acme SA',
    msp_contract_id: null,
    subscription_id: null,
    vendor: 'microsoft_csp',
    sku: 'M365-BP',
    product_name: 'Microsoft 365 Business Premium',
    distributor_ref: null,
    unit: 'seat',
    quantity: 10,
    unit_price: 12,
    unit_cost: 9,
    margin_percent: 25,
    billing_cycle: 'monthly',
    billing_anchor: '2028-01-01',
    status: 'active',
    started_on: '2028-01-01',
    ended_on: null,
    billed_through: null,
    currency: 'EUR',
    tax_rate: 22,
    current_period: { start: '2028-06-01', end: '2028-06-30' },
    monthly_equivalent: 120,
    pending_events: 0,
    notes: null,
    ...overrides,
  };
}

export function sla(overrides: Partial<MspTicketSla> = {}): MspTicketSla {
  return {
    id: 's-1',
    ticket_id: 't-1',
    ticket_number: 'TCK-1',
    ticket_subject: 'Server down',
    msp_contract_id: 'c-1',
    priority: 'P1',
    phase: 'running',
    uses_business_hours: true,
    started_at: '2028-06-01T08:00:00Z',
    first_response_at: null,
    resolved_at: null,
    paused_at: null,
    snapshot: {
      phase: 'running',
      frt: {
        target_minutes: 15,
        elapsed_minutes: 5,
        remaining_minutes: 10,
        outcome: 'pending',
        warning: false,
      },
      resolution: {
        target_minutes: 240,
        elapsed_minutes: 5,
        remaining_minutes: 235,
        outcome: 'pending',
        warning: false,
      },
    },
    ...overrides,
  };
}

export function matrix(id: string, overrides: Partial<MspSlaMatrix> = {}): MspSlaMatrix {
  return {
    id,
    code: `SLA-${id}`,
    name: 'Gold',
    description: null,
    uses_business_hours: true,
    warning_percent: 80,
    pause_statuses: ['pending_customer'],
    penalty_cap_percent: null,
    is_default: false,
    is_active: true,
    tiers: (['P1', 'P2', 'P3', 'P4'] as const).map((priority) => ({
      priority,
      frt_minutes: 15,
      resolution_minutes: 240,
      penalty_type: 'none' as const,
      penalty_value: 0,
    })),
    ...overrides,
  };
}

export function asset(id: string, overrides: Partial<MspAsset> = {}): MspAsset {
  return {
    id,
    customer_id: 'cust-1',
    customer_name: 'Acme SA',
    asset_tag: `AST-${id}`,
    name: `Firewall ${id}`,
    asset_type: 'firewall',
    status: 'active',
    criticality: 'high',
    manufacturer: null,
    model: null,
    serial_number: null,
    hostname: null,
    ip_address: null,
    location: null,
    purchased_on: null,
    warranty_expires_on: '2028-07-01',
    maintenance_expires_on: null,
    warranty_state: 'expiring',
    maintenance_state: 'none',
    coverage_state: 'expiring',
    days_to_warranty_expiry: 20,
    custom_attributes: {},
    notes: null,
    tickets_count: 0,
    ...overrides,
  };
}

export function ticketOverview(overrides: Partial<MspTicketOverview> = {}): MspTicketOverview {
  return {
    ticket_id: 't-1',
    contract: contract('c-1'),
    sla: sla(),
    assets: [asset('a-1')],
    ...overrides,
  };
}

export function dashboard(overrides: Partial<MspDashboard> = {}): MspDashboard {
  return {
    currency: 'EUR',
    kpis: {
      mrr: 12000,
      arr: 144000,
      active_customers: 20,
      logo_churn_percent: 2.5,
      net_revenue_churn_percent: 1.2,
      sla_compliance_percent: 97.5,
      burn_rate_hours_30d: 42,
      hours_balance_total: 300,
      active_contracts: 8,
      low_balance_contracts: 2,
      open_sla_breaches: 1,
      unbilled_leakage: 350,
    },
    trend: [
      { date: '2028-05-01', mrr: 11000, arr: 132000, sla_compliance_percent: 96 },
      { date: '2028-06-01', mrr: 12000, arr: 144000, sla_compliance_percent: 97.5 },
    ],
    low_balance_contracts: [contract('c-low', { is_low_balance: true, balance_hours: 4 })],
    expiring_assets: [asset('a-1')],
    hours_balances: [
      contract('c-1'),
      contract('c-2', { consumed_percent: 95, balance_hours: 5, is_low_balance: true }),
    ],
    ...overrides,
  };
}

export function finding(id: string, overrides: Partial<MspFinding> = {}): MspFinding {
  return {
    id,
    flag: 'unbilled_seats',
    distributor_line_id: 'l-1',
    customer_id: 'cust-1',
    customer_name: 'Acme SA',
    cloud_subscription_id: 'sub-1',
    sku: 'M365-BP',
    distributor_quantity: 12,
    billed_quantity: 10,
    unit_cost: 9,
    unit_price: 12,
    cost_total: 108,
    revenue_total: 120,
    margin_percent: 25,
    leakage_amount: 18,
    resolution: null,
    resolved_at: null,
    suggested_action: 'add_seats',
    ...overrides,
  };
}

export function invoice(
  id: string,
  overrides: Partial<MspDistributorInvoice> = {},
): MspDistributorInvoice {
  return {
    id,
    vendor: 'microsoft_csp',
    distributor_name: 'Arrow',
    invoice_number: `INV-${id}`,
    period_start: '2028-06-01',
    period_end: '2028-06-30',
    currency: 'EUR',
    total_cost: 1000,
    status: 'recorded',
    lines_count: 3,
    lines: [],
    ...overrides,
  };
}

export function run(overrides: Partial<MspReconciliationRun> = {}): MspReconciliationRun {
  return {
    id: 'r-1',
    distributor_invoice_id: 'i-1',
    invoice_number: 'INV-i-1',
    vendor: 'microsoft_csp',
    min_margin_percent: 15,
    ran_at: '2028-07-01T09:00:00Z',
    summary: {
      total: 3,
      matched: 1,
      unbilled_customer: 1,
      unbilled_seats: 1,
      over_billed: 0,
      margin_leak: 0,
      unmapped: 0,
      leakage_total: 150,
      cost_total: 1000,
      revenue_total: 1200,
    },
    findings: [
      finding('f-1', { flag: 'matched', leakage_amount: 0, suggested_action: 'none' }),
      finding('f-2'),
      finding('f-3', {
        flag: 'unbilled_customer',
        suggested_action: 'create_subscription',
        leakage_amount: 132,
      }),
    ],
    ...overrides,
  };
}

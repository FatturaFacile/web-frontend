import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import {
  FxpBreachProposal,
  FxpCorridorRule,
  FxpDictionary,
  FxpMargin,
  FxpMarginDocument,
  FxpMarginDocumentLine,
  FxpPriceList,
  FxpPriceListItem,
  FxpRepricePreview,
  FxpRepriceRow,
  FxpRoundingPreview,
  FxpRoundingProfile,
} from '@core';

/** Stand-in of the translation service: keys come back unchanged so the specs can assert on them. */
export function translateSpy() {
  return {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    setLanguage: vi.fn(() => Promise.resolve({})),
  };
}

export const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

export const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 25, total: data.length, last_page: 1 },
  });

export function dictionary(changes: Partial<FxpDictionary> = {}): FxpDictionary {
  return {
    enums: {
      currencies: ['CHF', 'EUR', 'USD', 'GBP'],
      peg_sources: ['BASE_PRICE_LIST', 'LAST_PURCHASE_COST', 'STANDARD_COST'],
      fx_sources: ['SNB_BNS', 'ECB_BCE', 'ESTV_AFC', 'MANUAL'],
      rounding_strategies: [
        'SWISS_5_RAPPEN',
        'PSYCHOLOGICAL_90',
        'PSYCHOLOGICAL_95',
        'PSYCHOLOGICAL_99',
        'HALF_UP_2_DECIMALS',
        'INDUSTRIAL_4_DECIMALS',
        'CUSTOM_STEP',
      ],
      rounding_directions: ['NEAREST', 'UP', 'DOWN'],
      corridor_statuses: ['IN_CORRIDOR', 'WARNING', 'BREACH_PROPOSAL_READY'],
      breach_directions: ['ABOVE_UPPER', 'BELOW_LOWER'],
      proposal_statuses: ['PENDING', 'APPLIED', 'DISMISSED'],
      margin_document_types: ['QUOTE', 'SALES_ORDER'],
      margin_alert_statuses: ['BLOCKED', 'APPROVED_OVERRIDE', 'REJECTED'],
      margin_line_statuses: ['OK', 'BREACHED', 'UNAVAILABLE'],
    },
    defaults: {
      corridor_tolerance_pct: '2.5000',
      breach_days_threshold: 3,
      min_margin_percentage: '10.0000',
      override_reason_min_length: 10,
      clause_template_key: 'PDF.QUOTE.FX_CLAUSE.STANDARD',
    },
    company_currency: 'EUR',
    permissions: { approve_margin_override: false },
    ...changes,
  };
}

export function corridorRule(changes: Partial<FxpCorridorRule> = {}): FxpCorridorRule {
  return {
    id: 'cr-1',
    currency_price_list_id: 'pl-1',
    reference_fx_rate: '0.940000',
    lower_tolerance_pct: '2.5000',
    upper_tolerance_pct: '2.5000',
    lower_bound: '0.916500',
    upper_bound: '0.963500',
    consecutive_breach_days_threshold: 3,
    current_breach_streak_days: 0,
    last_breach_direction: null,
    last_evaluated_at: null,
    last_evaluated_rate_date: null,
    last_spot_rate: null,
    auto_propose_recalculation: true,
    is_active: true,
    ...changes,
  };
}

export function proposal(changes: Partial<FxpBreachProposal> = {}): FxpBreachProposal {
  return {
    id: 'pr-1',
    currency_price_list_id: 'pl-1',
    fx_corridor_rule_id: 'cr-1',
    detected_spot_rate: '0.980000',
    reference_rate: '0.940000',
    deviation_pct: '4.2553',
    breach_days: 4,
    status: 'PENDING',
    proposed_new_fx_rate: '0.980000',
    reviewed_by_user_id: null,
    reviewed_at: null,
    created_at: '2028-03-04T08:00:00+00:00',
    ...changes,
  };
}

export function priceList(changes: Partial<FxpPriceList> = {}): FxpPriceList {
  return {
    id: 'pl-1',
    code: 'CHF-RETAIL',
    name: 'Retail CHF',
    name_key: null,
    base_price_list_id: 'base-1',
    base_price_list_name: 'Retail EUR',
    peg_source_type: 'BASE_PRICE_LIST',
    base_currency: 'EUR',
    target_currency: 'CHF',
    pegged_fx_rate: '0.940000',
    fx_source: 'SNB_BNS',
    markup_percentage: '5.0000',
    rounding_profile_id: 'rp-1',
    min_margin_percentage: '12.0000',
    fx_clause_enabled: true,
    fx_clause_threshold_pct: '2.5000',
    fx_clause_template_key: 'PDF.QUOTE.FX_CLAUSE.STANDARD',
    valid_from: null,
    valid_to: null,
    is_active: true,
    last_repriced_at: null,
    items_count: 2,
    corridor: corridorRule(),
    corridor_status: 'IN_CORRIDOR',
    pending_proposal: null,
    created_at: '2028-03-01T08:00:00+00:00',
    ...changes,
  };
}

/** A list whose corridor was breached: the pending proposal and the red status. */
export function breachedList(changes: Partial<FxpPriceList> = {}): FxpPriceList {
  return priceList({
    corridor: corridorRule({
      current_breach_streak_days: 4,
      last_breach_direction: 'ABOVE_UPPER',
      last_spot_rate: '0.980000',
    }),
    corridor_status: 'BREACH_PROPOSAL_READY',
    pending_proposal: proposal(),
    ...changes,
  });
}

export function margin(changes: Partial<FxpMargin> = {}): FxpMargin {
  return {
    line_id: null,
    product_id: 'prod-1',
    margin_status: 'OK',
    currency: 'CHF',
    net_selling_price: '47.8500',
    purchase_cost_original: '30.0000',
    purchase_currency: 'EUR',
    spot_fx_rate: '0.9432',
    spot_fx_rate_date: '2028-03-04',
    spot_fx_rate_source: 'SNB_BNS',
    converted_purchase_cost: '28.2960',
    calculated_margin_pct: '40.8620',
    required_min_margin_pct: '12.0000',
    threshold_source: 'PRICE_LIST',
    cost_basis: 'LAST_PURCHASE_COST',
    reason: null,
    ...changes,
  };
}

export function marginLine(changes: Partial<FxpMarginDocumentLine> = {}): FxpMarginDocumentLine {
  return { ...margin({ line_id: 'l-1' }), alert_id: null, alert_status: null, ...changes };
}

export function marginDocument(changes: Partial<FxpMarginDocument> = {}): FxpMarginDocument {
  return { status: 'OK', blocking_alerts: 0, lines: [marginLine()], ...changes };
}

/** A document with a line below its minimum margin (blocked) and a line without a cost (unavailable). */
export function blockedDocument(): FxpMarginDocument {
  return {
    status: 'BREACHED',
    blocking_alerts: 1,
    lines: [
      marginLine({
        line_id: 'l-1',
        margin_status: 'BREACHED',
        calculated_margin_pct: '4.1000',
        required_min_margin_pct: '12.0000',
        alert_id: 'al-1',
        alert_status: 'BLOCKED',
      }),
      marginLine({
        line_id: 'l-2',
        margin_status: 'UNAVAILABLE',
        reason: 'no_cost',
        calculated_margin_pct: null,
        purchase_cost_original: null,
        purchase_currency: null,
        converted_purchase_cost: null,
        spot_fx_rate: null,
      }),
    ],
  };
}

export function item(changes: Partial<FxpPriceListItem> = {}): FxpPriceListItem {
  return {
    id: 'it-1',
    currency_price_list_id: 'pl-1',
    product_id: 'prod-1',
    sku: 'SKU-001',
    product_name: 'Espresso machine',
    unit_price: '47.8500',
    calculated_raw_price: '47.8300',
    is_manual_override: false,
    min_margin_override_pct: null,
    last_synced_fx_rate: '0.9400',
    last_synced_at: '2028-03-01T08:00:00+00:00',
    margin: margin(),
    ...changes,
  };
}

export function profile(changes: Partial<FxpRoundingProfile> = {}): FxpRoundingProfile {
  return {
    id: 'rp-1',
    code: 'CHF_5_RAPPEN',
    name: 'Swiss 5 Rappen CHF',
    name_key: 'FXP.ROUNDING.CHF_5_RAPPEN',
    currency_code: 'CHF',
    strategy: 'SWISS_5_RAPPEN',
    direction: 'NEAREST',
    step_value: null,
    decimal_places: 2,
    price_tiers: [],
    is_default: true,
    is_active: true,
    is_global: true,
    created_at: null,
    ...changes,
  };
}

export function repriceRow(changes: Partial<FxpRepriceRow> = {}): FxpRepriceRow {
  return {
    item_id: 'it-1',
    product_id: 'prod-1',
    sku: 'SKU-001',
    product_name: 'Espresso machine',
    is_manual_override: false,
    action: 'UPDATE',
    old_price: '47.8500',
    new_raw_price: '49.8700',
    new_price: '49.8500',
    calculated_price: '49.8500',
    delta_pct: '4.1800',
    margin_before_pct: '40.8620',
    margin_after_pct: '43.0000',
    required_min_margin_pct: '12.0000',
    margin_breach_after: false,
    ...changes,
  };
}

export function repricePreview(changes: Partial<FxpRepricePreview> = {}): FxpRepricePreview {
  const rows = [
    repriceRow(),
    repriceRow({
      item_id: 'it-2',
      sku: 'SKU-002',
      is_manual_override: true,
      action: 'KEEP_OVERRIDE',
      margin_breach_after: true,
    }),
  ];

  return {
    price_list_id: 'pl-1',
    currency_pair: 'EUR/CHF',
    current_fx_rate: '0.940000',
    new_fx_rate: '0.980000',
    deviation_pct: '4.2553',
    preserve_manual_overrides: true,
    summary: {
      total: 2,
      auto_updated: 1,
      overrides_preserved: 1,
      overrides_recalculated: 0,
      without_base: 0,
      margin_breaches_after: 1,
      average_delta_pct: '4.1800',
    },
    rows,
    ...changes,
  };
}

export function roundingPreview(changes: Partial<FxpRoundingPreview> = {}): FxpRoundingPreview {
  return {
    raw: '47.8300',
    rounded: '47.85',
    delta: '0.0200',
    delta_percent: '0.0418',
    applied_strategy: 'SWISS_5_RAPPEN',
    tier_applied: false,
    ...changes,
  };
}

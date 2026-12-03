import { HttpErrorResponse } from '@angular/common/http';
import { FxHedgeRatioStatus, FxSafeHarbourStatus } from '@core';

/** Module key of config/permissions.php that guards the treasury pages. */
export const FX_MODULE = 'treasury';

/** Values of the API enumerations: the labels are seeded as FXH.ENUM.<NAME>.<value>. */
export const FX_ENUMS = {
  INSTRUMENT_TYPE: ['fx_forward_outright', 'fx_swap', 'fx_option_collar'],
  HEDGE_PURPOSE: ['cash_flow_hedge', 'fair_value_hedge', 'speculative_non_hedge'],
  CONTRACT_STATUS: ['draft', 'active', 'partially_allocated', 'settled', 'expired', 'cancelled'],
  COMMERCIAL_ITEM: ['customer_invoice', 'supplier_invoice', 'sales_order', 'purchase_order'],
  ALLOCATION_STATUS: ['open', 'settled', 'cancelled'],
  ASSET_CLASS: ['time_deposit', 'government_bond', 'corporate_bond', 'money_market_fund', 'equity'],
  SECURITY_TRANSACTION: [
    'buy',
    'sell',
    'coupon_receipt',
    'maturity_redemption',
    'year_end_valuation',
  ],
  COUPON_FREQUENCY: ['none', 'at_maturity', 'annual', 'semiannual', 'quarterly', 'monthly'],
  POOLING_TYPE: ['physical_zero_balancing', 'target_balancing', 'notional_pooling'],
  DAY_COUNT: ['act_360', 'act_365', 'thirty_360'],
  POOL_STATUS: ['draft', 'active', 'suspended', 'closed'],
  SWEEP_DIRECTION: ['upstream', 'downstream', 'virtual', 'none'],
  SAFE_HARBOUR_STATUS: ['compliant', 'breach', 'not_applicable', 'missing_rate'],
  SAFE_HARBOUR_DIRECTION: ['loan_from_related', 'advance_to_related'],
  SAFE_HARBOUR_ENFORCEMENT: ['warn', 'block'],
  FINANCING_CATEGORY: ['operational', 'real_estate'],
  RATE_SOURCE: ['ecb', 'snb', 'manual', 'seed'],
  ENTRY_EVENT: ['valuation', 'settlement', 'recycling'],
  ENTRY_STATUS: ['proposed', 'posted'],
  HEDGE_RATIO_STATUS: [
    'no_exposure',
    'under_hedged',
    'within_policy',
    'over_hedged',
    'reporting_currency',
  ],
  HIERARCHY_LEVEL: ['level_1', 'level_2', 'level_3'],
  NOTE_TYPE: ['credit_note', 'debit_note'],
  SCALAR_SIDE: ['credit', 'debit', 'none'],
  JURISDICTION: ['CH', 'IT'],
  ACCOUNT_ROLE: [
    'derivative_asset',
    'derivative_liability',
    'cash_flow_hedge_reserve',
    'deferred_hedge_result',
    'deferred_tax_liability',
    'derivative_gain',
    'derivative_loss',
    'hedged_item_adjustment',
    'realized_fx_result',
    'bank_clearing',
    'interest_income_intercompany',
    'interest_expense_intercompany',
    'withholding_tax_receivable',
    'withholding_tax_payable',
  ],
  /** Message codes of the safe harbour verdicts and withholding bases returned by the compliance strategies. */
  COMPLIANCE_CODE: [
    'safe_harbour_compliant',
    'safe_harbour_breach_min_lending',
    'safe_harbour_breach_max_borrowing',
    'safe_harbour_rate_missing',
    'it_no_safe_harbour',
    'no_withholding',
    'it_interest_resident_no_withholding',
    'it_interest_associated_directive',
    'it_interest_non_resident_26',
    'ch_interest_intercompany_no_vt',
    'ch_securities_vt',
    'it_securities_time_deposit',
    'it_securities_government_bond',
    'it_securities_corporate_bond',
    'it_securities_money_market_fund',
    'it_securities_equity',
  ],
} as const;

export type FxEnumName = keyof typeof FX_ENUMS;

export function enumKey(name: FxEnumName, value: string): string {
  return `FXH.ENUM.${name}.${value}`;
}

export const FX_SHOCK_CURRENCIES: readonly string[] = ['EUR', 'USD', 'GBP'];
export const FX_DEFAULT_PRESETS: readonly string[] = ['-5', '-1', '1', '5'];
export const SENSITIVITY_DEBOUNCE_MS = 350;
export const CHF_WITHHOLDING_RATE = '35';

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Message key of a failed request: the stable code of the API problem, else the first validation error text. */
export function fxErrorKey(error: unknown, fallback = 'FXH.ERR.generic'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  const body = error.error as {
    code?: string;
    errors?: Record<string, string[]>;
    detail?: string;
  } | null;
  if (body?.code) {
    return `FXH.ERR.${body.code}`;
  }
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;

  return first ?? body?.detail ?? fallback;
}

export function toNumber(value: string | null | undefined): number {
  const parsed = Number(value ?? 0);

  return Number.isFinite(parsed) ? parsed : 0;
}

export function isNegative(value: string | null | undefined): boolean {
  return toNumber(value) < 0;
}

/** Colour of the tag of a hedge ratio bucket. */
export function hedgeStatusColor(status: FxHedgeRatioStatus): string {
  switch (status) {
    case 'within_policy':
      return 'green';
    case 'under_hedged':
      return 'red';
    case 'over_hedged':
      return 'orange';
    case 'reporting_currency':
      return 'blue';
    default:
      return 'default';
  }
}

/** Progress status of the hedge ratio bar. */
export function hedgeProgressStatus(
  status: FxHedgeRatioStatus,
): 'success' | 'exception' | 'normal' | 'active' {
  switch (status) {
    case 'within_policy':
      return 'success';
    case 'under_hedged':
      return 'exception';
    default:
      return 'normal';
  }
}

export function safeHarbourColor(status: FxSafeHarbourStatus): string {
  switch (status) {
    case 'compliant':
      return 'green';
    case 'breach':
      return 'red';
    case 'missing_rate':
      return 'orange';
    default:
      return 'default';
  }
}

/** Width of a progress bar for a ratio: the ratio capped to 100. */
export function progressPercent(ratio: string | null): number {
  return Math.max(0, Math.min(100, Math.round(toNumber(ratio))));
}

/** Shocks of the simulator as the API expects them: only the currencies with a shock. */
export function activeShocks(shocks: Record<string, number>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [currency, value] of Object.entries(shocks)) {
    if (Number.isFinite(value) && value !== 0) {
      result[currency] = String(value);
    }
  }

  return result;
}

export function quarterOf(date: string): { year: number; quarter: number } {
  const parsed = new Date(`${date}T00:00:00Z`);

  return { year: parsed.getUTCFullYear(), quarter: Math.floor(parsed.getUTCMonth() / 3) + 1 };
}

/** Whether a contract can be valued, allocated or settled. */
export function isLiveContract(status: string): boolean {
  return status === 'active' || status === 'partially_allocated';
}

/** Blank fields of a form become null for the API. */
export function nullable(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();

  return text === '' ? null : text;
}

/** Keys of the disclosure payload of the compliance report: the labels are seeded as FXH.REPORT.FIELD.<key>. */
export const DISCLOSURE_FIELDS = [
  'standard',
  'legal_reference',
  'year',
  'positive_fair_value_total',
  'negative_fair_value_total',
  'net_fair_value_total',
  'positive_replacement_value_total',
  'negative_replacement_value_total',
  'net_replacement_value_total',
  'unrecognised_gains',
  'deferred_hedge_result',
  'notional_by_pair',
  'contract_volume_by_pair',
  'fair_value_hierarchy',
  'cash_flow_hedge_reserve',
  'income_statement_references',
  'measurement_basis',
  'balance_sheet_reference',
  'opening',
  'increase',
  'release',
  'closing',
  'deferred_tax_rate',
  'deferred_tax_on_closing',
  'revaluations',
  'write_downs',
  'market_value',
  'lower_of_cost_or_market',
  'level_1',
  'level_2',
  'level_3',
] as const;

export interface DisclosureView {
  scalars: { key: string; value: string }[];
  maps: { key: string; entries: { key: string; value: string }[] }[];
  derivatives: Record<string, unknown>[];
}

/** Splits the disclosure of the report into what the screen shows: scalar lines, grouped lines and the derivative rows. */
export function flattenDisclosure(disclosure: Record<string, unknown>): DisclosureView {
  const view: DisclosureView = { scalars: [], maps: [], derivatives: [] };
  for (const [key, value] of Object.entries(disclosure)) {
    if (key === 'derivatives') {
      view.derivatives = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      view.maps.push({
        key,
        entries: Object.entries(value as Record<string, unknown>).map(([inner, innerValue]) => ({
          key: inner,
          value: String(innerValue),
        })),
      });
    } else if (value !== null && value !== undefined) {
      view.scalars.push({ key, value: String(value) });
    }
  }

  return view;
}

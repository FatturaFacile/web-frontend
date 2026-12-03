/** Responsibility center accounting (Mod 226): profit / investment centers, internal transfers, P&L scorecards. */

export const RC_CENTER_TYPES = ['COST', 'REVENUE', 'PROFIT', 'INVESTMENT'] as const;
export type RcCenterType = (typeof RC_CENTER_TYPES)[number];

export const RC_PRICING_RULES = ['STANDARD_COST', 'TRANSFER_PRICE', 'COST_PLUS'] as const;
export type RcPricingRule = (typeof RC_PRICING_RULES)[number];

export const RC_ERROR_CODES = [
  'center_not_found',
  'center_cycle',
  'center_has_children',
  'center_has_transfers',
  'same_center_transfer',
  'transfer_price_required',
  'invalid_parent',
  'forbidden',
] as const;

export interface RcEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface RcPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface RcPage<T> extends RcEnvelope<T[], RcPageMeta> {
  meta: RcPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `rc.error.<code>`. */
export interface RcProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export interface RcCenter {
  id: string;
  parent_id: string | null;
  company_id: string | null;
  analytical_cost_center_id: string | null;
  code: string;
  name: string;
  description: string | null;
  center_type: RcCenterType;
  manager_user_id: string | null;
  manager_name: string | null;
  currency: string;
  invested_capital: string;
  internal_transfer_pricing_rule: RcPricingRule;
  internal_markup_pct: string;
  is_active: boolean;
  valid_from: string | null;
  valid_to: string | null;
}

export type RcCenterPayload = Omit<RcCenter, 'id'>;

export interface RcCenterNode extends RcCenter {
  children: RcCenterNode[];
}

export interface RcCenterFilters {
  q?: string | null;
  center_type?: RcCenterType | null;
  is_active?: boolean | null;
  parent_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface RcDictionary {
  center_types: RcCenterType[];
  pricing_rules: RcPricingRule[];
  cost_centers: { id: string; code: string; name: string }[];
  companies: { id: string; name: string; country: string; currency: string }[];
  currencies: string[];
}

export interface RcScorecard {
  external_revenue: string;
  internal_transfers_in: string;
  direct_costs: string;
  indirect_costs: string;
  internal_transfers_out: string;
  contribution_margin: string;
  ebit: string;
  capital_employed: string;
  roce_pct: number | null;
  roi_pct: number | null;
}

export interface RcCenterRef {
  id: string;
  code: string;
  name: string;
  center_type: RcCenterType;
  currency?: string;
  parent_id?: string | null;
}

export interface RcPnl {
  center: RcCenterRef;
  period: { from: string; to: string };
  scorecard: RcScorecard;
  children: { center: RcCenterRef; scorecard: RcScorecard }[];
}

export interface RcPnlOverviewRow {
  center: RcCenterRef;
  scorecard: RcScorecard;
}

export interface RcPeriod {
  from: string;
  to: string;
}

export interface RcTransfer {
  id: string;
  from_center_id: string;
  from_center_code: string;
  from_center_name: string;
  to_center_id: string;
  to_center_code: string;
  to_center_name: string;
  transfer_date: string;
  description: string;
  quantity: string;
  unit_cost: string;
  pricing_rule: RcPricingRule;
  markup_pct: string;
  standard_cost_amount: string;
  amount: string;
  currency: string;
  reference: string | null;
}

export interface RcTransferPayload {
  from_center_id: string;
  to_center_id: string;
  transfer_date: string;
  description: string;
  quantity: number;
  unit_cost: number;
  pricing_rule?: RcPricingRule | null;
  markup_pct?: number | null;
  transfer_price?: number | null;
  reference?: string | null;
}

export interface RcTransferFilters {
  center_id?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  per_page?: number;
}

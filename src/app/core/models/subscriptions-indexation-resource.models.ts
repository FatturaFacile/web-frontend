import { ResourcePageQuery } from './resource.model';

/** DTOs of the `SUBSCRIPTIONS_INDEXATION_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SubscriptionsIndexationIndicesQuery extends ResourcePageQuery {
  index_type?: 'istat_foi' | 'lik';
}

export interface InflationIndex {
  id: string;
  index_type: string;
  reference_month: string;
  index_value: number;
  base_period: string | null;
  source: string | null;
}

export interface CreateSubscriptionsIndexationIndexRequest {
  index_type: 'istat_foi' | 'lik';
  reference_month: string;
  index_value: number | string;
  base_period?: string;
  source?: string;
}

export interface IndexationAdjustment {
  id: string;
  subscription_id: string;
  index_type: string;
  base_month: string;
  reference_month: string;
  base_index: number;
  new_index: number;
  variation_pct: number;
  applied_pct: number;
  old_recurring_amount: number;
  new_recurring_amount: number;
  old_mrr: number;
  new_mrr: number;
  effective_date: string;
  notified_at: string | null;
  calculation_sheet: unknown;
}

export interface ProcessSubscriptionsIndexationRequest {
  as_of?: string;
}

export interface IndexationProcessResult {
  applied: number;
  skipped: IndexationSkipped[];
}

export interface IndexationSkipped {
  subscription_id: string;
  reason: string;
}

export interface Subscription {
  id: string;
  tenant_id: string | null;
  subscription_number: string;
  name: string | null;
  customer_id: string;
  plan_id: string;
  plan: Plan | null;
  plan_name: string | null;
  customer_name: string | null;
  status: string;
  start_date: string;
  trial_end_date: string | null;
  billing_alignment: string;
  current_period_start: string;
  current_period_end: string;
  next_billing_date: string | null;
  term_end_date: string | null;
  contract_term_months: number;
  auto_renew: boolean;
  renewal_notice_days: number;
  cancellation_notice_days: number;
  renewal_price_increase_percent: number | null;
  cancel_at_period_end: boolean;
  indexation_type: string | null;
  indexation_ratio_pct: number | null;
  indexation_cap_pct: number | null;
  next_indexation_date: string | null;
  cancellation_type: string | null;
  cancellation_reason_code: string | null;
  cancellation_reason: string | null;
  cancellation_effective_date: string | null;
  paused_at: string | null;
  resume_on: string | null;
  payment_terms_days: number;
  payment_method: string;
  currency: string;
  mrr: number;
  arr: number;
  is_locked: boolean;
  items: SubscriptionItem[];
  versions: SubscriptionVersion[];
  created_at: string | null;
  updated_at: string | null;
}

export interface Plan {
  id: string;
  tenant_id: string | null;
  plan_code: string;
  name: string;
  description: string | null;
  billing_interval: string;
  interval_count: number;
  billing_alignment: string;
  pricing_model: string;
  currency: string;
  setup_fee: number;
  base_price: number;
  tax_rate: number | null;
  trial_period_days: number;
  renewal_price_increase_percent: number;
  revenue_account_id: string | null;
  deferred_revenue_account_id: string | null;
  is_active: boolean;
  tiers: PlanTier[];
  features: PlanFeature[];
  created_at: string | null;
}

export interface PlanTier {
  tier_number: number;
  from_quantity: number;
  to_quantity: number | null;
  unit_price: number;
  flat_fee: number;
}

export interface PlanFeature {
  feature_code: string;
  name: string;
  metric_type: string;
  included_quantity: number;
  overage_unit_price: number;
}

export interface SubscriptionItem {
  id: string;
  item_type: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  tax_rate: number | null;
  price_factor: number;
  subtotal_recurring: number;
  metric_id: string | null;
}

export interface SubscriptionVersion {
  version_number: number;
  change_type: string;
  effective_date: string;
  mrr_before: number;
  mrr_after: number;
  proration_amount: number;
  change_reason: string | null;
}

export interface UpdateSubContractIndexationRequest {
  indexation_type: 'istat_foi' | 'lik';
  indexation_ratio_pct?: number | string;
  indexation_cap_pct?: number | string;
  indexation_base_month?: string;
  next_indexation_date?: string;
}

export interface SubscriptionBillingCommonIndexationClause {
  id: string;
  indexation_type: string | null;
  indexation_ratio_pct: number;
  indexation_cap_pct: number | null;
  indexation_base_month: string | null;
  next_indexation_date: string | null;
}

export interface IndexationSheet {
  subscription_id: string;
  subscription_number: string;
  index_type: string;
  base_month: string;
  reference_month: string;
  base_index: number;
  new_index: number;
  variation_pct: number;
  ratio_pct: number;
  cap_pct: number | null;
  cap_applied: boolean;
  applied_pct: number;
  effective_date: string;
  old_recurring_amount: number;
  new_recurring_amount: number;
  old_mrr: number;
  new_mrr: number;
  items: IndexationLine[];
}

export interface IndexationLine {
  item_id: string;
  description: string;
  old_amount: number;
  new_amount: number;
  old_price_factor: number;
  new_price_factor: number;
}

export interface ApplySubContractIndexationRequest {
  effective_date?: string;
}

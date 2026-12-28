/** DTOs of the `CONTROLLING_SETUP_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface CostCenter {
  id?: string;
  parent_id?: string | null;
  code?: string;
  name?: string;
  center_type?: string;
  responsible_user_id?: string | null;
  is_active?: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
}

export interface CreateControllingCostCenterRequest {
  code: string;
  name: string;
  center_type:
    'production' | 'commercial' | 'administrative' | 'auxiliary_service' | 'profit_center';
  parent_id?: string;
  responsible_user_id?: string;
  valid_from?: string;
  valid_to?: string;
  is_active?: boolean;
}

export interface Job {
  id?: string;
  code?: string;
  name?: string;
  customer_id?: string | null;
  sales_order_id?: string | null;
  cost_center_id?: string | null;
  status?: string;
  start_date?: string | null;
  end_date?: string | null;
  contract_value?: number;
  estimated_cost_budget?: number;
}

export interface CreateControllingJobRequest {
  code: string;
  name: string;
  customer_id?: string;
  sales_order_id?: string;
  cost_center_id?: string;
  status?: 'planned' | 'in_progress' | 'completed' | 'closed';
  start_date?: string;
  end_date?: string;
  contract_value?: number | string;
  estimated_cost_budget?: number | string;
}

export interface AllocationRule {
  id?: string;
  name?: string;
  source_cost_center_id?: string;
  driver_type?: string;
  step_order?: number;
  recipients?: AllocationRecipient[];
  is_active?: boolean;
}

export interface AllocationRecipient {
  type?: string;
  id?: string;
  weight?: number | null;
}

export interface CreateControllingAllocationRuleRequest {
  name: string;
  source_cost_center_id: string;
  driver_type:
    | 'fixed_percentage'
    | 'direct_revenue_share'
    | 'direct_labor_hours'
    | 'direct_cogs_share'
    | 'machine_hours'
    | 'headcount'
    | 'square_meters';
  step_order?: number;
  recipients: { type: 'cost_center' | 'job'; id: string; weight?: number | string }[];
  is_active?: boolean;
}

export interface AnalyticsFinancialKpisQuery {
  as_of?: string;
}

export interface FinancialKpis {
  as_of?: string | null;
  current?: KpiPoint | null;
  previous?: KpiPoint | null;
  deltas?: KpiDeltas | null;
  countback_dso?: number | null;
  history?: KpiPoint[];
  formulas?: Record<string, string>;
}

export interface KpiPoint {
  snapshot_date?: string;
  fiscal_year?: number;
  fiscal_month?: number;
  days_in_period?: number;
  accounts_receivable?: number;
  accounts_payable?: number;
  inventory?: number;
  cash?: number;
  overdue_receivables?: number;
  overdue_receivables_percent?: number;
  dso?: number;
  dpo?: number;
  dio?: number;
  inventory_turnover?: number;
  ccn?: number;
  ccc?: number;
  warnings?: string[];
}

export interface KpiDeltas {
  dso?: number;
  dpo?: number;
  dio?: number;
  inventory_turnover?: number;
  ccn?: number;
  ccc?: number;
}

export interface CreateAnalyticsFinancialKpisSnapshotRequest {
  snapshot_date: string;
  mode: 'compute' | 'manual';
  accounts_receivable_balance?: number | string;
  accounts_payable_balance?: number | string;
  inventory_valuation_balance?: number | string;
  overdue_receivables_balance?: number | string;
  cash_and_bank_balance?: number | string;
  credit_sales_period?: number | string;
  credit_purchases_period?: number | string;
  cogs_period?: number | string;
}

export interface ControllingKpisFinancialSnapshot {
  id?: string;
  snapshot_date?: string;
  fiscal_year?: number;
  fiscal_month?: number;
  accounts_receivable_balance?: number;
  accounts_payable_balance?: number;
  inventory_valuation_balance?: number;
  net_working_capital?: number;
}

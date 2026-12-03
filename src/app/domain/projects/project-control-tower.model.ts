export interface ProjectControlTowerKpis {
  contracted_revenue: number;
  total_baseline: number;
  total_variations: number;
  total_revised_budget: number;
  total_committed: number;
  total_accrued: number;
  total_actual: number;
  total_exposure: number;
  total_etc: number;
  total_eac: number;
  initial_margin_pct: number;
  expected_margin_pct: number;
  cfo_red_alert: boolean;
}

export interface ProjectWbsControlRow {
  id: string;
  wbs_node_id: string;
  cost_category: string;
  baseline_cost: number;
  approved_variations: number;
  revised_budget: number;
  committed_uninvoiced: number;
  received_accrued: number;
  actual_invoiced_labor: number;
  total_exposure: number;
  etc: number;
  eac: number;
  manual_etc_override: number | null;
}

export interface ProjectPoDerogation {
  id: string;
  purchase_order_id: string;
  wbs_node_id: string;
  cost_category: string;
  requested_amount: number;
  authorized_budget: number;
  current_exposure: number;
  overrun_amount: number;
  status: string;
}

export interface EarnedValueSCurvePoint {
  as_of_date: string;
  pv_bcws: number;
  ev_bcwp: number;
  ac_acwp: number;
  eac: number;
  cpi: number;
  spi: number;
  poc_pct: number;
}

export interface WipValuationResult {
  id: string;
  as_of_date: string;
  poc_pct: number;
  accrued_wip_asset_amount: number;
  deferred_revenue_liability_amount: number;
  onerous_contract_loss_provision_amount: number;
  standard_applied: string;
  cfo_red_alert_triggered: boolean;
  tax_schedule_payload: Record<string, unknown> | null;
}

export interface ProjectControlTowerData {
  project_id: string;
  kpis: ProjectControlTowerKpis;
  wbs_rows: ProjectWbsControlRow[];
  latest_valuation: WipValuationResult | null;
  pending_derogations: ProjectPoDerogation[];
}

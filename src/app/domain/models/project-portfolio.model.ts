export type ProjectType = 'ClientBillable' | 'InternalRAndD' | 'CapexInvestment';
export type BillingModel = 'TimeAndMaterials' | 'FixedPrice' | 'SalProgress' | 'Retainer';
export type ProjectStatus = 'Planning' | 'Active' | 'OnHold' | 'Completed' | 'Cancelled';
export type PaDocumentType = 'DatiContratto' | 'DatiConvenzione';
export type WbsNodeType = 'Phase' | 'Deliverable' | 'WorkPackage' | 'Milestone';
export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';
export type KanbanStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type GanttZoomLevel = 'day' | 'week' | 'month' | 'quarter';

export interface Project {
  id: string;
  tenant_id: string;
  legal_entity_id: string | null;
  project_code: string;
  name: string;
  description: string | null;
  customer_id: string | null;
  project_manager_id: string | null;
  project_type: ProjectType;
  billing_model: BillingModel;
  cost_center_id: string | null;
  start_date: string | null;
  target_end_date: string | null;
  status: ProjectStatus;
  cup_code: string | null;
  cig_code: string | null;
  contract_number: string | null;
  convention_code: string | null;
  pa_document_type: PaDocumentType | null;
  is_template: boolean;
  template_name: string | null;
  planned_hours: number;
  actual_hours: number;
  planned_cost: number;
  actual_cost: number;
  planned_revenue: number;
  percent_complete: number;
}

export interface WbsNode {
  id: string;
  tenant_id: string;
  project_id: string;
  parent_node_id: string | null;
  wbs_code: string;
  sort_order: number;
  title: string;
  description: string | null;
  assigned_role: string | null;
  assignee_id: string | null;
  node_type: WbsNodeType;
  duration_days: number;
  planned_hours: number;
  actual_hours: number;
  planned_cost: number;
  actual_cost: number;
  planned_revenue: number;
  start_date: string | null;
  end_date: string | null;
  percent_complete: number;
  kanban_status: KanbanStatus;
  early_start: number;
  early_finish: number;
  late_start: number;
  late_finish: number;
  total_float_days: number;
  free_float_days: number;
  is_critical: boolean;
}

export interface TaskDependency {
  id: string;
  project_id: string;
  predecessor_node_id: string;
  successor_node_id: string;
  dependency_type: DependencyType;
  lag_days: number;
}

export interface ProjectBaseline {
  id: string;
  project_id: string;
  baseline_number: number;
  name: string;
  captured_at: string;
  captured_by: string | null;
  snapshot_json: {
    project: Record<string, unknown>;
    nodes: {
      id: string;
      wbs_code: string;
      title: string;
      start_date: string | null;
      end_date: string | null;
      planned_hours: number;
      planned_cost: number;
    }[];
  };
}

export interface PortfolioKpis {
  total_projects: number;
  active_projects: number;
  total_planned_revenue: number;
  total_planned_cost: number;
  total_actual_cost: number;
  average_percent_complete: number;
}

export interface BaselineVarianceRow {
  node_id: string;
  wbs_code: string;
  title: string;
  baseline_start_date: string | null;
  baseline_end_date: string | null;
  current_start_date: string | null;
  current_end_date: string | null;
  schedule_variance_days: number;
  baseline_planned_hours: number;
  current_planned_hours: number;
  hours_variance: number;
  baseline_planned_cost: number;
  current_planned_cost: number;
  cost_variance: number;
}

export interface BaselineVarianceResult {
  baseline: ProjectBaseline;
  summary: {
    total_hours_variance: number;
    total_cost_variance: number;
    nodes_compared: number;
  };
  rows: BaselineVarianceRow[];
}

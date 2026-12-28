/** DTOs of the `ANALYTICS_ADMIN_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface DesignedReport {
  id?: string;
  user_id?: string;
  name?: string;
  description?: string | null;
  dataset?: string;
  spec?: unknown | null;
  pivot?: unknown | null;
  calculated_fields?: unknown | null;
  conditional_formatting?: unknown | null;
  chart_config?: unknown | null;
  visibility?: string;
  shared_role_ids?: string[];
  is_shared?: boolean;
  shared_with?: string[];
  is_owner?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PivotResult {
  row_dimensions: PivotDimensionColumn[];
  column_dimensions: PivotDimensionColumn[];
  values: PivotValueColumn[];
  column_headers: PivotColumnHeader[];
  has_total_column: boolean;
  rows: PivotRow[];
  chart: PivotChart | null;
  meta: PivotMeta;
}

export interface PivotDimensionColumn {
  key: string;
  label: string;
  type: string;
  granularity: string | null;
}

export interface PivotValueColumn {
  key: string;
  label: string;
  unit: string;
  format: string;
  calculated: boolean;
  formula?: string | null;
}

export interface PivotColumnHeader {
  index: number;
  tuple: string[];
  label: string;
}

export interface PivotRow {
  type: string;
  level: number;
  keys: string[];
  label: string;
  cells: PivotCell[];
  total: PivotCell | null;
}

export interface PivotCell {
  values: Record<string, unknown>;
  styles: Record<string, PivotStyle>;
}

export interface PivotStyle {
  background: string;
  text: string;
}

export interface PivotChart {
  type: string;
  categories: string[];
  series: PivotSeries[];
  show_legend: boolean;
  show_data_labels: boolean;
}

export interface PivotSeries {
  name: string;
  data: unknown[];
}

export interface PivotMeta {
  dataset: string;
  truncated: boolean;
  layout: PivotLayout;
}

export interface PivotLayout {
  rows: string[];
  columns: string[];
  subtotals: boolean;
  grand_totals: boolean;
}

export interface DssReconciliation {
  variance: number;
  accounts_checked: number;
  mismatches: DssMismatch[];
  snapshot_variance: number;
}

export interface DssMismatch {
  account_id: string;
  ledger: number;
  mart: number;
  variance: number;
}

export interface DssConsolidation {
  documents_projected: number;
  reconciliation: DssReconciliation;
}

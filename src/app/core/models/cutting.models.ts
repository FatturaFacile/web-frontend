/** 1D / 2D cutting stock and nesting optimizer (Mod 359): contract of the `/api/v1/manufacturing/cutting-*` and `/api/v1/wms/reusable-remnants` endpoints. */

export const CUT_OPTIMIZATION_TYPES = ['1D_Linear', '2D_Guillotine', '2D_TrueShapeDxf'] as const;
export type CutOptimizationType = (typeof CUT_OPTIMIZATION_TYPES)[number];

export const CUT_JOB_STATUSES = [
  'Draft',
  'Solved',
  'PartiallyExecuted',
  'Executed',
  'Cancelled',
] as const;
export type CutJobStatus = (typeof CUT_JOB_STATUSES)[number];

export const CUT_SOURCE_TYPES = ['Standalone', 'ProductionOrder', 'Quote'] as const;
export type CutSourceType = (typeof CUT_SOURCE_TYPES)[number];

export const CUT_GRAIN_DIRECTIONS = ['None', 'Horizontal', 'Vertical'] as const;
export type CutGrainDirection = (typeof CUT_GRAIN_DIRECTIONS)[number];

export const CUT_REMNANT_STATUSES = ['Available', 'Reserved', 'Consumed', 'Scrapped'] as const;
export type CutRemnantStatus = (typeof CUT_REMNANT_STATUSES)[number];

export const CUT_EXECUTION_STATUSES = ['Pending', 'InProgress', 'Executed'] as const;
export type CutExecutionStatus = (typeof CUT_EXECUTION_STATUSES)[number];

export const CUT_STOCK_KINDS = ['LINEAR', 'SHEET'] as const;
export type CutStockKind = (typeof CUT_STOCK_KINDS)[number];

export const CUT_EXPORT_FORMATS = ['csv', 'xml', 'dxf', 'gcode', 'labels'] as const;
export type CutExportFormat = (typeof CUT_EXPORT_FORMATS)[number];

/** A point of a part contour, in millimetres. */
export type CutPoint = [number, number];

export interface CutPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface CutEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: CutPageMeta;
}

/** RFC 7807-like refusal: the `code` names the cause, `message` is localised by the API. */
export interface CutProblem {
  code?: string;
  message?: string;
  detail?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

export interface CutJobParameters {
  blade_kerf_mm: number;
  head_trim_mm: number;
  tail_trim_mm: number;
  clamp_grip_mm: number;
  part_spacing_mm: number;
  min_reusable_remnant_length_mm: number;
  min_reusable_remnant_width_mm: number;
  min_reusable_remnant_height_mm: number;
  remnant_priority_enabled: boolean;
  allow_90_deg_rotation: boolean;
  enforce_grain_direction: boolean;
}

export interface CutJobMetrics {
  total_stock_used: number;
  existing_remnants_used: number;
  yield_percent: number;
  scrap_percent: number;
  reusable_remnant_percent: number;
  estimated_material_cost: number;
  baseline_material_cost: number;
  unplaced_pieces: number;
}

export interface CutDemandItem {
  id: string;
  job_id: string;
  source_type: CutSourceType;
  source_id: string | null;
  source_reference: string | null;
  label: string | null;
  quantity: number;
  allocated_quantity: number;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  contour_json: CutPoint[] | null;
  left_angle_deg: number;
  right_angle_deg: number;
  grain_direction: CutGrainDirection;
  assembly_position: string | null;
  customer_reference: string | null;
}

export interface CutPlacement {
  id: string;
  demand_item_id: string;
  piece_index: number;
  x_mm: number;
  y_mm: number;
  width_mm: number;
  height_mm: number;
  length_mm: number;
  rotation_deg: number;
  left_angle_deg: number;
  right_angle_deg: number;
  step_sequence: number;
  guillotine_stage: number;
  outline: CutPoint[] | null;
  cut_confirmed: boolean;
  label_ready_at: string | null;
  label_printed_at: string | null;
  label?: string | null;
  assembly_position?: string | null;
  customer_reference?: string | null;
  source_reference?: string | null;
}

/** One cut of the machine program: `H` horizontal / `V` vertical line, `C` closed contour. */
export interface CutCutLine {
  sequence: number;
  stage: number;
  orientation: 'H' | 'V' | 'C';
  position: number;
  from: number;
  to: number;
  angle?: number;
  points?: CutPoint[];
}

export interface CutDefectZone {
  x: number;
  y: number;
  width: number;
  height: number;
  type?: string;
}

/** A free rectangle of the stock after the cuts: a reusable remnant (green) or scrap (red). */
export interface CutLeftoverZone {
  x: number;
  y: number;
  length: number;
  width: number;
  reusable: boolean;
  defects: CutDefectZone[];
}

export interface CutRemnantSpec {
  barcode: string;
  kind: CutStockKind;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  x_mm: number;
  y_mm: number;
  unit_cost: number;
  defect_zones: CutDefectZone[];
  remnant_lot_id?: string;
  location?: string | null;
}

export interface CutPattern {
  id: string;
  job_id: string;
  sequence: number;
  stock_source: 'PROFILE' | 'REMNANT';
  stock_profile_id: string | null;
  remnant_lot_id: string | null;
  stock: { length_mm: number; width_mm: number; thickness_mm: number; unit_cost: number };
  cut_sequence: CutCutLine[];
  leftover_zones: CutLeftoverZone[];
  created_remnant_specs: CutRemnantSpec[];
  defect_zones: CutDefectZone[];
  yield_percent: number;
  scrap_percent: number;
  reusable_remnant_percent: number;
  execution_status: CutExecutionStatus;
  executed_at: string | null;
  placements?: CutPlacement[];
}

export interface CutJob {
  id: string;
  job_code: string;
  name: string;
  optimization_type: CutOptimizationType;
  source_type: CutSourceType;
  source_references: string[];
  simulation: boolean;
  material: string;
  alloy: string | null;
  thickness_mm: number;
  finish: string | null;
  color: string | null;
  parameters: CutJobParameters;
  status: CutJobStatus;
  metrics: CutJobMetrics;
  solved_at: string | null;
  executed_at: string | null;
  notes: string | null;
  demand_items?: CutDemandItem[];
  patterns?: CutPattern[];
  created_at: string | null;
}

export interface CutStockProfile {
  id: string;
  code: string;
  name: string;
  kind: CutStockKind;
  material: string;
  alloy: string | null;
  thickness_mm: number;
  finish: string | null;
  color: string | null;
  length_mm: number;
  width_mm: number;
  unit_cost: number;
  available_quantity: number | null;
  product_id: string | null;
  is_active: boolean;
}

export interface CutRemnantLot {
  id: string;
  barcode: string;
  kind: CutStockKind;
  stock_profile_id: string | null;
  sku: string | null;
  material: string;
  alloy: string | null;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  finish: string | null;
  color: string | null;
  defect_zones: CutDefectZone[];
  location: string | null;
  warehouse_id: string | null;
  unit_cost: number;
  status: CutRemnantStatus;
  parent_pattern_id: string | null;
  reserved_job_id: string | null;
}

export interface CutLabel {
  placement_id: string;
  job_code: string;
  pattern_sequence: number;
  step_sequence: number;
  piece_index: number;
  label: string | null;
  customer: string | null;
  reference: string | null;
  assembly_position: string | null;
  length_mm: number;
  width_mm: number;
  thickness_mm: number;
  left_angle_deg: number;
  right_angle_deg: number;
  rotation_deg: number;
  barcode: { type: 'code128'; value: string };
  qr: { type: 'qrcode'; value: string };
}

export interface CutStepResult {
  step_number: number;
  labels: CutLabel[];
  remaining_pieces: number;
  execution_status: CutExecutionStatus;
}

export interface CutPatternResult {
  pattern: CutPattern;
  created_remnants: CutRemnantLot[];
  piece_labels: CutLabel[];
  remnant_labels: Record<string, unknown>[];
}

export interface CutDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: {
    optimization_types: CutOptimizationType[];
    job_statuses: CutJobStatus[];
    source_types: CutSourceType[];
    grain_directions: CutGrainDirection[];
    remnant_statuses: CutRemnantStatus[];
    execution_statuses: CutExecutionStatus[];
    stock_kinds: CutStockKind[];
  };
}

export interface CutDemandPayload {
  label?: string | null;
  quantity: number;
  length_mm: number;
  width_mm?: number | null;
  thickness_mm?: number | null;
  contour_json?: CutPoint[] | null;
  left_angle_deg?: number | null;
  right_angle_deg?: number | null;
  grain_direction?: CutGrainDirection | null;
  assembly_position?: string | null;
  customer_reference?: string | null;
  source_reference?: string | null;
}

export interface CutJobPayload extends Partial<CutJobParameters> {
  name: string;
  optimization_type?: CutOptimizationType;
  source_type?: CutSourceType;
  simulation?: boolean;
  material: string;
  alloy?: string | null;
  thickness_mm?: number | null;
  finish?: string | null;
  color?: string | null;
  notes?: string | null;
  demand_items?: CutDemandPayload[];
}

export interface CutImportSource {
  type: 'ProductionOrder' | 'Quote';
  id: string;
  lines: CutDemandPayload[];
}

export interface CutStockProfilePayload {
  code?: string;
  name: string;
  kind: CutStockKind;
  material: string;
  alloy?: string | null;
  thickness_mm?: number | null;
  finish?: string | null;
  color?: string | null;
  length_mm: number;
  width_mm?: number | null;
  unit_cost?: number | null;
  available_quantity?: number | null;
  is_active?: boolean;
}

export interface CutRemnantPayload {
  barcode?: string | null;
  kind: CutStockKind;
  sku?: string | null;
  material: string;
  alloy?: string | null;
  length_mm: number;
  width_mm?: number | null;
  thickness_mm?: number | null;
  finish?: string | null;
  color?: string | null;
  location?: string | null;
  unit_cost?: number | null;
  status?: CutRemnantStatus;
}

export interface CutJobFilters {
  status?: CutJobStatus;
  optimization_type?: CutOptimizationType;
  search?: string;
  per_page?: number;
}

export interface CutRemnantFilters {
  status?: CutRemnantStatus;
  kind?: CutStockKind;
  material?: string;
  location?: string;
  min_length?: number;
  search?: string;
  per_page?: number;
}

export interface CutProfileFilters {
  kind?: CutStockKind;
  material?: string;
  active?: boolean;
  search?: string;
  per_page?: number;
}

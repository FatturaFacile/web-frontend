/**
 * Wire types of the dairy and cheese manufacturing vertical (Mod 298: milk collection and quality, vat batches, aging cellar,
 * DBMilch.ch / TSM and SIAN filings, HACCP traceability), served under `/api/v1/dairy-cheese`.
 * Quantities, percentages and amounts travel as decimal strings; dates as `YYYY-MM-DD`.
 */

export const DAIRY_SESSIONS = ['morning', 'evening'] as const;
export type DairySession = (typeof DAIRY_SESSIONS)[number];

export const DAIRY_TANK_STATUSES = ['active', 'cleaning', 'out_of_service'] as const;
export type DairyTankStatus = (typeof DAIRY_TANK_STATUSES)[number];

export const DAIRY_JURISDICTIONS = ['CH', 'IT'] as const;
export type DairyJurisdiction = (typeof DAIRY_JURISDICTIONS)[number];

export const DAIRY_DELIVERY_STATUSES = [
  'registered',
  'quarantined',
  'accepted',
  'rejected',
] as const;
export type DairyDeliveryStatus = (typeof DAIRY_DELIVERY_STATUSES)[number];

export const DAIRY_INHIBITOR_RESULTS = ['negative', 'positive', 'not_tested'] as const;
export type DairyInhibitorResult = (typeof DAIRY_INHIBITOR_RESULTS)[number];

export const DAIRY_SETTLEMENT_STATUSES = ['draft', 'approved', 'invoiced', 'paid'] as const;
export type DairySettlementStatus = (typeof DAIRY_SETTLEMENT_STATUSES)[number];

export const DAIRY_VAT_BATCH_STATUSES = [
  'open',
  'in_production',
  'completed',
  'aging',
  'closed',
] as const;
export type DairyVatBatchStatus = (typeof DAIRY_VAT_BATCH_STATUSES)[number];

export const DAIRY_WHEEL_STATUSES = ['brine', 'aging', 'sold', 'recalled'] as const;
export type DairyWheelStatus = (typeof DAIRY_WHEEL_STATUSES)[number];

export const DAIRY_WHEEL_GRADES = [
  'ungraded',
  'first_category',
  'second_category',
  'discard',
] as const;
export type DairyWheelGrade = (typeof DAIRY_WHEEL_GRADES)[number];

export const DAIRY_CARE_TYPES = [
  'brining',
  'turning',
  'brushing',
  'rind_washing',
  'piercing',
  'expert_grading',
] as const;
export type DairyCareType = (typeof DAIRY_CARE_TYPES)[number];

export const DAIRY_CARE_STATUSES = ['scheduled', 'done', 'skipped'] as const;
export type DairyCareStatus = (typeof DAIRY_CARE_STATUSES)[number];

export const DAIRY_CARE_SCOPES = ['wheel', 'shelf', 'rack', 'batch'] as const;
export type DairyCareScope = (typeof DAIRY_CARE_SCOPES)[number];

export const DAIRY_BATCH_CARE_SCOPES = ['shelf', 'rack', 'batch'] as const;
export type DairyBatchCareScope = (typeof DAIRY_BATCH_CARE_SCOPES)[number];

export const DAIRY_AUTHORITIES = ['dbmilch', 'sian'] as const;
export type DairyAuthority = (typeof DAIRY_AUTHORITIES)[number];

export const DAIRY_SUBMISSION_STATUSES = ['generated', 'submitted', 'failed'] as const;
export type DairySubmissionStatus = (typeof DAIRY_SUBMISSION_STATUSES)[number];

export const DAIRY_CHEESE_TYPES = [
  'parmigiano_reggiano_dop',
  'grana_padano_dop',
  'gruyere_aop',
  'sbrinz_aop',
  'alpe_ticinese_dop',
  'generic',
] as const;
export type DairyCheeseType = (typeof DAIRY_CHEESE_TYPES)[number];

export const DAIRY_PRICING_COMPONENTS = [
  'fat',
  'protein',
  'tbc',
  'scc',
  'inhibitor',
  'freezing_point',
  'casein',
  'urea',
  'cheese_milk_supplement',
  'dop_premium',
] as const;
export type DairyPricingComponent = (typeof DAIRY_PRICING_COMPONENTS)[number];

export const DAIRY_QUALITY_FLAGS = [
  'inhibitor_positive',
  'scc_high',
  'tbc_high',
  'freezing_point_anomaly',
] as const;
export type DairyQualityFlag = (typeof DAIRY_QUALITY_FLAGS)[number];

export const DAIRY_IMPORT_FORMATS = ['suisselab', 'tsm', 'aia', 'aral', 'generic_csv'] as const;
export type DairyImportFormat = (typeof DAIRY_IMPORT_FORMATS)[number];

export const DAIRY_DOCUMENT_TYPES = ['self_billing', 'credit_note', 'invoice'] as const;
export type DairyDocumentType = (typeof DAIRY_DOCUMENT_TYPES)[number];

export const DAIRY_TRACE_NODE_TYPES = [
  'farmer',
  'delivery',
  'test',
  'tank',
  'batch',
  'wheel',
  'customer',
] as const;
export type DairyTraceNodeType = (typeof DAIRY_TRACE_NODE_TYPES)[number];

export const DAIRY_TRACE_SOURCES = ['delivery', 'test', 'batch', 'wheel'] as const;
export type DairyTraceSource = (typeof DAIRY_TRACE_SOURCES)[number];

export const DAIRY_TRACE_DIRECTIONS = ['forward', 'backward'] as const;
export type DairyTraceDirection = (typeof DAIRY_TRACE_DIRECTIONS)[number];

/** Codes of the problem the module answers with; the UI translates `DAIRY.ERROR.<CODE>`. */
export const DAIRY_ERROR_CODES = [
  'generic',
  'validation',
  'forbidden',
  'not_found',
  'tank_insufficient_volume',
  'delivery_settled',
  'period_invalid',
  'settlement_exists',
  'batch_not_open',
  'plaque_range_invalid',
  'wheel_not_sellable',
  'import_invalid',
] as const;

export interface DairyEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface DairyPageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface DairyPage<T, M = object> extends DairyEnvelope<T[], DairyPageMeta & M> {
  meta: DairyPageMeta & M;
}

/** RFC 7807 problem; `code` is the suffix of `DAIRY.ERROR.<CODE>`. */
export interface DairyProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

// --- Registry ---

export interface DairyBreeder {
  id: string;
  code: string;
  name: string;
  jurisdiction: DairyJurisdiction;
  contact_id: string | null;
  farm_code: string | null;
  tvd_number: string | null;
  bdm_number: string | null;
  asl_code: string | null;
  cuaa: string | null;
  municipality: string | null;
  canton_or_province: string | null;
  is_active: boolean;
  notes: string | null;
}

export type DairyBreederPayload = Omit<DairyBreeder, 'id'>;

export interface DairyTank {
  id: string;
  code: string;
  name: string;
  capacity_liters: string;
  current_volume_liters: string;
  current_weight_kg: string;
  status: DairyTankStatus;
  last_cleaned_at: string | null;
}

export interface DairyTankPayload {
  code: string;
  name: string;
  capacity_liters: number;
  status: DairyTankStatus;
}

// --- Milk collection and quality ---

export interface DairyDelivery {
  id: string;
  breeder_id: string;
  breeder_name: string;
  tank_id: string;
  tank_code: string;
  route_code: string | null;
  tanker_plate: string | null;
  collection_date: string;
  session: DairySession;
  liters: string;
  density: string;
  kg: string;
  temperature_c: string | null;
  status: DairyDeliveryStatus;
  monthly_settlement_id: string | null;
  notes: string | null;
}

export interface DairyDeliveryPayload {
  breeder_id: string;
  tank_id: string;
  collection_date: string;
  session: DairySession;
  liters: number;
  density?: number | null;
  temperature_c?: number | null;
  route_code?: string | null;
  tanker_plate?: string | null;
  notes?: string | null;
}

export interface DairyDeliveryFilters {
  date_from?: string | null;
  date_to?: string | null;
  breeder_id?: string | null;
  tank_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface DairyBulkResult {
  created: number;
  rejected: { index: number; errors: string[] }[];
}

export interface DairyQualityTest {
  id: string;
  breeder_id: string;
  breeder_name: string;
  delivery_id: string | null;
  sample_date: string;
  period_start: string | null;
  period_end: string | null;
  fat_pct: string | null;
  protein_pct: string | null;
  casein_pct: string | null;
  urea_mg_l: string | null;
  tbc_cfu_ml: string | null;
  scc_cells_ml: string | null;
  freezing_point_c: string | null;
  inhibitors: DairyInhibitorResult;
  laboratory: string | null;
  source_format: string | null;
  flags: DairyQualityFlag[];
}

export interface DairyQualityTestPayload {
  breeder_id: string;
  delivery_id?: string | null;
  sample_date: string;
  period_start?: string | null;
  period_end?: string | null;
  fat_pct?: number | null;
  protein_pct?: number | null;
  casein_pct?: number | null;
  urea_mg_l?: number | null;
  tbc_cfu_ml?: number | null;
  scc_cells_ml?: number | null;
  freezing_point_c?: number | null;
  inhibitors: DairyInhibitorResult;
  laboratory?: string | null;
}

export interface DairyImportRow {
  line: number;
  parsed: Partial<DairyQualityTest>;
  anomalies: string[];
  errors: string[];
}

export interface DairyImportResult {
  rows: DairyImportRow[];
  summary: { total: number; valid: number; anomalous: number; rejected: number };
  committed: boolean;
}

export interface DairyPricingTier {
  component: DairyPricingComponent;
  from_value: string | number;
  to_value: string | number | null;
  adjustment_per_kg: string | number;
}

export interface DairyPricingGrid {
  id: string;
  name: string;
  jurisdiction: DairyJurisdiction;
  cheese_type: DairyCheeseType | null;
  base_price_per_kg: string;
  cheese_milk_supplement_per_kg: string;
  dop_premium_per_kg: string;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
  tiers: DairyPricingTier[];
}

export type DairyPricingGridPayload = Omit<DairyPricingGrid, 'id'>;

export interface DairySettlementLine {
  component: string;
  label_key: string;
  quantity_kg: string;
  rate: string;
  amount: string;
}

export interface DairySettlement {
  id: string;
  breeder_id: string;
  breeder_name: string;
  period: string;
  grid_id: string;
  status: DairySettlementStatus;
  total_kg: string;
  total_liters: string;
  avg_fat_pct: string;
  avg_protein_pct: string;
  base_amount: string;
  quality_adjustment: string;
  supplement_amount: string;
  penalty_amount: string;
  gross_amount: string;
  vat_amount: string;
  net_amount: string;
  currency: string;
  document_id: string | null;
  lines: DairySettlementLine[];
}

export interface DairySettlementFilters {
  period?: string | null;
  breeder_id?: string | null;
}

export interface DairyGenerateSettlementsPayload {
  period: string;
  grid_id: string;
  breeder_ids?: string[];
}

// --- Vat batches ---

export interface DairyPhPoint {
  at: string;
  ph: number;
  temperature_c: number;
}

export interface DairyTankUsage {
  tank_id: string;
  tank_code: string;
  liters: string;
  kg: string;
}

export interface DairyCompositionEntry {
  breeder_id: string;
  breeder_name: string;
  kg: string;
  pct: string;
}

export interface DairyVatBatch {
  id: string;
  code: string;
  cheese_type: DairyCheeseType;
  status: DairyVatBatchStatus;
  production_date: string;
  vat_number: string;
  milk_kg: string;
  starter_culture: string | null;
  starter_amount: string | null;
  rennet_type: string | null;
  rennet_ml: string | null;
  ph_log: DairyPhPoint[];
  curd_yield_kg: string | null;
  fresh_yield_24h_kg: string | null;
  fresh_yield_24h_pct: string | null;
  final_aged_yield_kg: string | null;
  final_aged_yield_pct: string | null;
  plaque_prefix: string | null;
  plaque_from: number | null;
  plaque_to: number | null;
  wheels_count: number;
  tank_usages: DairyTankUsage[];
  composition: DairyCompositionEntry[];
}

export interface DairyCreateBatchPayload {
  cheese_type: DairyCheeseType;
  production_date: string;
  vat_number: string;
  tank_usages: { tank_id: string; liters: number }[];
}

export interface DairyProcessBatchPayload {
  starter_culture: string | null;
  starter_amount: number | null;
  rennet_type: string | null;
  rennet_ml: number | null;
  ph_log: DairyPhPoint[];
  curd_yield_kg: number | null;
}

export interface DairyCompleteBatchPayload {
  fresh_yield_24h_kg: number;
  plaque_prefix: string;
  plaque_from: number;
  plaque_to: number;
  wheels_count: number;
  initial_weight_kg: number;
  rack_id?: string | null;
}

// --- Aging cellar ---

export interface DairyRack {
  id: string;
  room: string;
  rack: string;
  shelf: string;
  level: number | null;
  capacity_wheels: number;
  occupied_wheels: number;
  overdue_care_count: number;
}

export type DairyRackPayload = Omit<DairyRack, 'id' | 'occupied_wheels' | 'overdue_care_count'>;

export interface DairyRackCellWheel {
  id: string;
  serial: string;
  age_months: number;
  status: DairyWheelStatus;
  vat_batch_code: string;
  overdue: boolean;
}

export interface DairyRackCell {
  rack_id: string;
  wheels: DairyRackCellWheel[];
}

export interface DairyRackMap {
  racks: DairyRack[];
  cells: DairyRackCell[];
}

export interface DairyWheel {
  id: string;
  serial: string;
  vat_batch_id: string;
  vat_batch_code: string;
  cheese_type: DairyCheeseType;
  rack_id: string | null;
  room: string | null;
  rack: string | null;
  shelf: string | null;
  position: string | null;
  status: DairyWheelStatus;
  grade: DairyWheelGrade;
  branded: boolean;
  branded_at: string | null;
  production_date: string;
  age_months: number;
  initial_weight_kg: string;
  current_weight_kg: string;
  theoretical_weight_kg: string;
  weight_loss_pct: string;
  theoretical_weight_loss_pct: string;
  sold_at: string | null;
  sold_weight_kg: string | null;
  sale_variance_kg: string | null;
  customer_name: string | null;
  customer_id: string | null;
  invoice_ref: string | null;
}

export interface DairyWheelFilters {
  status?: DairyWheelStatus | null;
  grade?: DairyWheelGrade | null;
  cheese_type?: DairyCheeseType | null;
  age_min?: number | null;
  age_max?: number | null;
  vat_batch_id?: string | null;
  rack_id?: string | null;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export interface DairyWheelTotals {
  wheels: number;
  initial_kg: string;
  current_kg: string;
  theoretical_kg: string;
  loss_pct: string;
}

export interface DairySellPayload {
  wheel_ids: string[];
  customer_id?: string | null;
  customer_name: string;
  weights: Record<string, number>;
  invoice_ref?: string | null;
}

export interface DairySellResult {
  sold: DairyWheel[];
  total_kg: string;
  total_variance_kg: string;
}

export interface DairyGradePayload {
  grade: DairyWheelGrade;
  branded: boolean;
  notes?: string | null;
}

export interface DairyCurvePoint {
  age_months: number;
  loss_pct: string | number;
}

export interface DairyWeightLossCurve {
  id: string;
  cheese_type: DairyCheeseType;
  name: string;
  points: DairyCurvePoint[];
}

export type DairyCurvePayload = Omit<DairyWeightLossCurve, 'id'>;

export interface DairyCareLog {
  id: string;
  care_type: DairyCareType;
  status: DairyCareStatus;
  scope: DairyCareScope;
  target_id: string;
  scheduled_for: string;
  executed_at: string | null;
  wheels_affected: number;
  performed_by: string | null;
  notes: string | null;
  is_overdue: boolean;
}

export interface DairyCareFilters {
  status?: DairyCareStatus | null;
  overdue?: boolean | null;
  care_type?: DairyCareType | null;
  from?: string | null;
  to?: string | null;
}

export interface DairySchedulePayload {
  care_type: DairyCareType;
  scope: DairyCareScope;
  target_id: string;
  scheduled_for: string;
  notes?: string | null;
}

export interface DairyBatchCarePayload {
  care_type: DairyCareType;
  scope: DairyBatchCareScope;
  target_id: string;
  notes?: string | null;
}

// --- Regulatory and traceability ---

export interface DairyMovement {
  date: string;
  type: string;
  description: string;
  quantity_kg: string;
  reference: string;
}

export interface DairyRegulatoryPreview {
  authority: DairyAuthority;
  period: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  movements: DairyMovement[];
  totals: Record<string, string | number>;
}

export interface DairySubmission {
  id: string;
  authority: DairyAuthority;
  period: string;
  status: DairySubmissionStatus;
  format: 'xml' | 'csv';
  record_count: number;
  checksum: string;
  generated_at: string;
  submitted_at: string | null;
  file_name: string;
  validation_errors: string[];
}

export interface DairyRegulatoryPayload {
  authority: DairyAuthority;
  period: string;
  format?: 'xml' | 'csv';
}

export interface DairyTraceNode {
  type: DairyTraceNodeType;
  id: string;
  label: string;
  meta: Record<string, unknown>;
  children: DairyTraceNode[];
}

export interface DairyTraceSummary {
  farmers: number;
  deliveries: number;
  tanks: number;
  batches: number;
  wheels: number;
  customers: number;
  wheels_kg: string;
}

export interface DairyTraceResult {
  root: DairyTraceNode;
  summary: DairyTraceSummary;
}

export interface DairyTraceQuery {
  direction: DairyTraceDirection;
  type: DairyTraceSource;
  id?: string | null;
  serial?: string | null;
}

export interface DairyRecallPayload {
  type: DairyTraceSource;
  id: string;
  reason: string;
  apply?: boolean;
}

export interface DairyRecallReport {
  report_id: string;
  generated_at: string;
  summary: DairyTraceSummary;
  affected_wheels: DairyWheel[];
  affected_batches: DairyVatBatch[];
  customers: { name: string; wheels: number; kg: string }[];
}

// --- Lookups and dashboard ---

export interface DairyEnumOption {
  value: string;
  label_key: string;
}

export interface DairyLookups {
  enums: Record<string, DairyEnumOption[]>;
  cheese_types: DairyEnumOption[] | string[];
  tanks: DairyTank[];
  breeders: { id: string; code: string; name: string }[];
  racks: DairyRack[];
  grids: { id: string; name: string }[];
}

export interface DairyDashboardKpis {
  milk_today_liters: string;
  milk_today_kg: string;
  deliveries_today: number;
  avg_fat_pct: string;
  avg_protein_pct: string;
  avg_scc: string;
  active_vat_batches: number;
  cellar_wheels: number;
  cellar_current_kg: string;
  cellar_capacity_wheels: number;
  occupancy_pct: string;
  positive_inhibitor_alerts: number;
}

export interface DairyTrendPoint {
  date: string;
  liters: string;
  fat_pct: string;
  protein_pct: string;
  scc: string;
}

export interface DairyFilingDeadline {
  authority: DairyAuthority;
  period: string;
  due_date: string;
  status: string;
  days_left: number;
}

export interface DairyDashboard {
  kpis: DairyDashboardKpis;
  trends: DairyTrendPoint[];
  upcoming_care: DairyCareLog[];
  overdue_care_count: number;
  filing_deadlines: DairyFilingDeadline[];
}

/** Shelf-life monitoring, customer minimum residual shelf-life rules, FEFO / FIFO allocation and the override audit (Mod 054). */

export type ShelfLifeTrafficLight = 'green' | 'yellow' | 'red' | 'black';

export const SHELF_LIFE_TRAFFIC_LIGHTS: readonly ShelfLifeTrafficLight[] = [
  'green',
  'yellow',
  'red',
  'black',
];

export type ShelfLifeLotStatus = 'released' | 'quarantine' | 'blocked' | 'expired' | 'recalled';

export const SHELF_LIFE_LOT_STATUSES: readonly ShelfLifeLotStatus[] = [
  'released',
  'quarantine',
  'blocked',
  'expired',
  'recalled',
];

export type ShelfLifeSalesChannel = 'GDO' | 'PHARMA' | 'HORECA' | 'B2B' | 'RETAIL';

export const SHELF_LIFE_SALES_CHANNELS: readonly ShelfLifeSalesChannel[] = [
  'GDO',
  'PHARMA',
  'HORECA',
  'B2B',
  'RETAIL',
];

export type ShelfLifeEnforcementMode = 'hard_block' | 'warn_with_override';

export const SHELF_LIFE_ENFORCEMENT_MODES: readonly ShelfLifeEnforcementMode[] = [
  'hard_block',
  'warn_with_override',
];

export type ShelfLifeReferenceDateType = 'order_date' | 'shipment_date' | 'delivery_date';

export const SHELF_LIFE_REFERENCE_DATE_TYPES: readonly ShelfLifeReferenceDateType[] = [
  'order_date',
  'shipment_date',
  'delivery_date',
];

export type ShelfLifeTrackingMode = 'none' | 'fifo' | 'fefo' | 'fefo_strict';

export type ShelfLifeExpiryBasis = 'expiry_date' | 'best_before_date';

export type ShelfLifeOverrideReason =
  | 'customer_agreement'
  | 'damaged_packaging'
  | 'accessibility'
  | 'sample_request'
  | 'manager_exception';

export const SHELF_LIFE_OVERRIDE_REASONS: readonly ShelfLifeOverrideReason[] = [
  'customer_agreement',
  'damaged_packaging',
  'accessibility',
  'sample_request',
  'manager_exception',
];

export type ShelfLifeViolationType = 'shelf_life' | 'fefo_sequence';

export const SHELF_LIFE_VIOLATION_TYPES: readonly ShelfLifeViolationType[] = [
  'shelf_life',
  'fefo_sequence',
];

/** Plain list answer of the inventory module (`{data, meta}`, no success envelope). */
export interface ShelfLifePageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface ShelfLifeList<T> {
  data: T[];
  meta?: ShelfLifePageMeta;
}

// --- Dashboard ---

export interface ShelfLifeBucket {
  lots: number;
  /** Decimal string. */
  quantity: string;
  /** Decimal string. */
  value: string;
}

export interface ShelfLifeKpis {
  buckets: Record<ShelfLifeTrafficLight, ShelfLifeBucket>;
  expiring_soon_value: string;
  quarantine_value: string;
  total_value: string;
  /** `YYYY-MM-DD`. */
  as_of: string;
}

export interface ShelfLifeRow {
  quant_id: string;
  lot_id: string;
  lot_number: string;
  stock_item_id: string;
  sku: string | null;
  item_name: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  bin_id: string | null;
  bin_code: string | null;
  zone_type: string | null;
  quantity_on_hand: string;
  quantity_reserved: string;
  stock_value: string;
  production_date: string | null;
  best_before_date: string | null;
  expiration_date: string | null;
  removal_alert_date: string | null;
  compliance_status: ShelfLifeLotStatus;
  is_quarantined_location: boolean;
  remaining_days: number | null;
  total_days: number | null;
  residual_percent: number | null;
  traffic_light: ShelfLifeTrafficLight;
}

export interface ShelfLifeDashboard extends ShelfLifeList<ShelfLifeRow> {
  kpis: ShelfLifeKpis;
}

export interface ShelfLifeDashboardFilters {
  traffic_light?: ShelfLifeTrafficLight | null;
  warehouse_id?: string | null;
  stock_item_id?: string | null;
  status?: ShelfLifeLotStatus | null;
  search?: string | null;
  page?: number;
  per_page?: number;
}

export interface ShelfLifeSweepResult {
  lots: number;
  quantity_moved: string;
  reservations_released: number;
  pick_lines_released: number;
}

export interface QuarantineLotPayload {
  reason?: string;
  compliance_status?: 'quarantine' | 'blocked';
  move_stock?: boolean;
}

// --- Customer rules ---

export interface ShelfLifeRule {
  id: string;
  customer_id: string | null;
  customer_name: string | null;
  sales_channel: ShelfLifeSalesChannel | null;
  stock_item_id: string | null;
  stock_item_name: string | null;
  stock_item_category_id: string | null;
  stock_item_category_name: string | null;
  min_residual_days: number | null;
  min_residual_percent: number | null;
  enforcement_mode: ShelfLifeEnforcementMode;
  reference_date_type: ShelfLifeReferenceDateType;
  priority: number;
  is_active: boolean;
  notes: string | null;
  /** 1 (most specific) to 6. */
  specificity_tier: number;
  created_at: string;
  updated_at: string;
}

export interface ShelfLifeRulePayload {
  customer_id: string | null;
  sales_channel: ShelfLifeSalesChannel | null;
  stock_item_id: string | null;
  stock_item_category_id: string | null;
  min_residual_days: number | null;
  min_residual_percent: number | null;
  enforcement_mode: ShelfLifeEnforcementMode;
  reference_date_type: ShelfLifeReferenceDateType;
  priority: number;
  is_active: boolean;
  notes: string | null;
}

export interface ShelfLifeRuleFilters {
  customer_id?: string | null;
  sales_channel?: ShelfLifeSalesChannel | null;
  stock_item_id?: string | null;
  is_active?: boolean | null;
  page?: number;
  per_page?: number;
}

// --- FEFO / FIFO allocation ---

export type ShelfLifeStrategy = 'fefo' | 'fifo' | 'lifo';

export type ShelfLifeAllocationMode = 'simulate' | 'execute';

export interface ShelfLifeAllocationItemInput {
  stock_item_id: string;
  quantity: number;
}

export interface ShelfLifeAllocationRequest {
  warehouse_id: string;
  mode?: ShelfLifeAllocationMode;
  sales_order_id?: string;
  pick_list_id?: string;
  items?: ShelfLifeAllocationItemInput[];
  customer_id?: string;
  sales_channel?: ShelfLifeSalesChannel;
  reference_date?: string;
  assigned_picker_user_id?: string;
}

export interface ShelfLifeRequirement {
  source: 'rule' | 'item_default' | 'none';
  rule_id: string | null;
  min_residual_days: number | null;
  min_residual_percent: number | null;
  enforcement_mode: ShelfLifeEnforcementMode | null;
  reference_date_type: ShelfLifeReferenceDateType | null;
}

export interface ShelfLifeAllocatedLine {
  quant_id: string;
  warehouse_bin_id: string;
  bin_code: string | null;
  lot_id: string | null;
  lot_number: string | null;
  quantity: string;
  expiration_date: string | null;
  best_before_date: string | null;
  governing_date: string | null;
  remaining_days: number | null;
  total_days: number | null;
  residual_percent: number | null;
  traffic_light: ShelfLifeTrafficLight | null;
}

export interface ShelfLifeExcluded {
  bin_locked: string;
  restricted_zone: string;
  lot_blocked: string;
  expired: string;
  below_min_shelf_life: string;
}

export type ShelfLifeExcludedReason = keyof ShelfLifeExcluded;

export const SHELF_LIFE_EXCLUDED_REASONS: readonly ShelfLifeExcludedReason[] = [
  'bin_locked',
  'restricted_zone',
  'lot_blocked',
  'expired',
  'below_min_shelf_life',
];

export interface ShelfLifeShortfall {
  requested: string;
  short: string;
  physical_available: string;
  compliant_available: string;
  excluded: ShelfLifeExcluded;
  blocked_by_shelf_life: boolean;
}

export interface ShelfLifeAllocationItem {
  stock_item_id: string;
  sku: string | null;
  name: string | null;
  strategy: ShelfLifeStrategy;
  requirement: ShelfLifeRequirement;
  reference_date: string | null;
  requested: string;
  allocated: string;
  short: string;
  lines: ShelfLifeAllocatedLine[];
  shortfall: ShelfLifeShortfall | null;
}

export interface ShelfLifeAllocationWarning {
  stock_item_id: string;
  code: 'stock_fails_shelf_life' | 'insufficient_stock';
  short: string;
}

export interface ShelfLifeAllocation {
  mode: ShelfLifeAllocationMode;
  warehouse_id: string;
  sales_order_id: string | null;
  customer_id: string | null;
  pick_list_id: string | null;
  warnings: ShelfLifeAllocationWarning[];
  items: ShelfLifeAllocationItem[];
}

// --- Pick confirmation with the shelf-life check ---

export interface ShelfLifeOverridePayload {
  reason_code: ShelfLifeOverrideReason;
  justification_notes: string;
  authorizer_id?: string;
  authorizer_password?: string;
}

export interface ShelfLifeConfirmPayload {
  quantity: number;
  destination_bin_id?: string;
  sales_channel?: ShelfLifeSalesChannel;
  override?: ShelfLifeOverridePayload;
}

/** A pick line as the confirm endpoint answers it. */
export interface ShelfLifePickLine {
  id: string;
  stock_pick_list_id: string;
  stock_item_id: string;
  warehouse_bin_id: string;
  lot_id: string | null;
  quantity_to_pick: string;
  quantity_picked: string;
  status: string;
  sequence_number?: number;
  item?: { id: string; sku: string | null; name: string | null } | null;
  bin?: { id: string; code: string | null } | null;
}

export interface ShelfLifePickList {
  id: string;
  pick_list_number: string;
  warehouse_id: string;
  status: string;
  lines?: ShelfLifePickLine[];
}

export interface ShelfLifeLotSummary {
  lot_id: string;
  lot_number: string;
  expiration_date: string | null;
  best_before_date: string | null;
  governing_date: string | null;
  remaining_days: number | null;
  residual_percent: number | null;
  traffic_light: ShelfLifeTrafficLight | null;
}

export interface ShelfLifeViolation {
  type: ShelfLifeViolationType;
  severity: ShelfLifeEnforcementMode | string;
  failed_on: 'days' | 'percent' | null;
  remaining_days: number | null;
  residual_percent: number | null;
  required_days: number | null;
  required_percent: number | null;
  recommended_lot_id: string | null;
  recommended_expiry: string | null;
  selected_expiry: string | null;
}

export type ShelfLifeProblemCode =
  | 'shelf_life.hard_block'
  | 'shelf_life.confirmation_required'
  | 'shelf_life.override_not_authorized';

/** RFC 7807 body of a refused pick confirmation. */
export interface ShelfLifeProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  message?: string;
  code?: string;
  severity?: ShelfLifeEnforcementMode | string;
  requires_override?: boolean;
  violations?: ShelfLifeViolation[];
  selected_lot?: ShelfLifeLotSummary | null;
  recommended_lot?: ShelfLifeLotSummary | null;
  requirement?: ShelfLifeRequirement | null;
}

/** What the confirmation screens act on: the override flow, a refusal for authorization or a plain failure. */
export type ShelfLifeConfirmOutcome =
  | { kind: 'confirmed'; line: ShelfLifePickLine; withOverride: boolean }
  | { kind: 'hard_block'; problem: ShelfLifeProblem }
  | { kind: 'confirmation_required'; problem: ShelfLifeProblem }
  | { kind: 'not_authorized'; problem: ShelfLifeProblem | null }
  | { kind: 'invalid'; errors: Record<string, string[]> }
  | { kind: 'failed'; status: number };

// --- Override audit log ---

export interface ShelfLifeOverrideLog {
  id: string;
  authorized_at: string;
  sales_order_id: string | null;
  sales_order_line_id: string | null;
  pick_list_id: string | null;
  pick_list_number: string | null;
  pick_line_id: string | null;
  stock_item_id: string;
  sku: string | null;
  item_name: string | null;
  selected_lot_id: string | null;
  selected_lot_number: string | null;
  recommended_fefo_lot_id: string | null;
  recommended_lot_number: string | null;
  violation_type: ShelfLifeViolationType;
  enforcement_mode: ShelfLifeEnforcementMode;
  override_reason_code: ShelfLifeOverrideReason;
  justification_notes: string;
  calculated_residual_days: number | null;
  calculated_residual_percent: number | null;
  required_residual_days: number | null;
  required_residual_percent: number | null;
  residual_percent_delta: number | null;
  requested_by_user_id: string | null;
  requested_by_name: string | null;
  authorized_by_user_id: string | null;
  authorized_by_name: string | null;
  ip_address: string | null;
}

export interface ShelfLifeOverrideLogFilters {
  from?: string | null;
  to?: string | null;
  stock_item_id?: string | null;
  override_reason_code?: ShelfLifeOverrideReason | null;
  violation_type?: ShelfLifeViolationType | null;
  authorized_by_user_id?: string | null;
  sales_order_id?: string | null;
  pick_list_id?: string | null;
  page?: number;
  per_page?: number;
}

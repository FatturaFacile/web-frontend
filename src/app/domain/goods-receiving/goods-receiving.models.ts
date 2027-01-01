/**
 * Goods receipt & incoming quality control (Mod 047): the wire shapes of `/goods-receipts`.
 * Field names follow the API contract (snake_case); quantities are numbers (the data-access layer normalises decimal strings).
 */

export const GR_STATUSES = [
  'draft',
  'pending_tolerance_approval',
  'in_quality_inspection',
  'posted',
  'cancelled',
] as const;
export type GrStatus = (typeof GR_STATUSES)[number];

export const GR_PACKAGE_CONDITIONS = [
  'intact',
  'damaged',
  'partially_damaged',
  'wet',
  'tampered',
] as const;
export type GrPackageCondition = (typeof GR_PACKAGE_CONDITIONS)[number];

export const GR_TOLERANCE_STATUSES = [
  'within_tolerance',
  'over_tolerance_warning',
  'over_tolerance_blocked',
  'under_tolerance_warning',
  'under_tolerance_blocked',
  'approved_override',
] as const;
export type GrToleranceStatus = (typeof GR_TOLERANCE_STATUSES)[number];

export const GR_QUALITY_STATUSES = [
  'not_required',
  'pending_inspection',
  'passed',
  'downgraded',
  'rejected_to_return',
] as const;
export type GrQualityStatus = (typeof GR_QUALITY_STATUSES)[number];

export const GR_ENFORCEMENT_MODES = ['warn', 'block_require_buyer_approval'] as const;
export type GrEnforcementMode = (typeof GR_ENFORCEMENT_MODES)[number];

export const GR_QUALITY_OUTCOMES = ['approve', 'downgrade', 'reject_return'] as const;
export type GrQualityOutcome = (typeof GR_QUALITY_OUTCOMES)[number];

export const GR_TOLERANCE_SCOPES = ['tenant', 'supplier', 'item', 'purchase_order_line'] as const;
export type GrToleranceScope = (typeof GR_TOLERANCE_SCOPES)[number];

export const GR_QC_SCOPES = ['item', 'item_category', 'supplier'] as const;
export type GrQcScope = (typeof GR_QC_SCOPES)[number];

export const GR_TOLERANCE_DECISIONS = ['approved', 'rejected'] as const;
export type GrToleranceDecision = (typeof GR_TOLERANCE_DECISIONS)[number];

/** Stable API error codes; the UI text is `GR.ERR.<code>`. */
export const GR_ERROR_CODES = [
  'po_not_receivable',
  'line_not_in_order',
  'quantity_invalid',
  'lot_required',
  'serial_required',
  'expiry_required',
  'tracking_quantity_mismatch',
  'serial_duplicate',
  'serial_quantity_must_be_one',
  'location_required',
  'location_wrong_warehouse',
  'warehouse_required',
  'package_notes_required',
  'receipt_not_draft',
  'receipt_not_pending_tolerance',
  'receipt_has_no_lines',
  'tolerance_self_approval',
  'tolerance_blocked',
  'qc_not_pending',
  'qc_inspection_blocking',
  'resolution_quantity_invalid',
  'ncr_receipt_status',
  'ncr_already_raised',
  'ncr_quantity_invalid',
  'destination_required_for_downgrade',
  'scope_invalid',
  'tenant_default_not_removable',
  'receiver_not_allowed',
] as const;
export type GrErrorCode = (typeof GR_ERROR_CODES)[number];

export interface GrAbilities {
  update: boolean;
  delete: boolean;
  post: boolean;
  approve_tolerance: boolean;
  reject_tolerance: boolean;
  resolve_quality: boolean;
  raise_ncr?: boolean;
  cancel: boolean;
  download_voucher: boolean;
}

export interface GrToleranceWarning {
  purchase_order_line_id: string;
  line_number: number | null;
  status: GrToleranceStatus;
  variance_pct: number;
  allowed_pct: number;
}

export interface GrTrackingRequirements {
  lot_required: boolean;
  serial_required: boolean;
  expiry_required: boolean;
}

export interface GrTrackingRow {
  id?: string;
  lot_number: string | null;
  serial_number: string | null;
  expiration_date: string | null;
  manufacturing_date: string | null;
  quantity: number;
  storage_location_id: string | null;
  storage_location_code?: string | null;
}

export interface GrLine {
  id: string;
  purchase_order_line_id: string;
  line_number: number | null;
  item_id: string | null;
  item_sku: string | null;
  description: string;
  ordered_quantity: number;
  previously_received_quantity: number;
  received_quantity: number;
  accepted_quantity: number;
  quarantined_quantity: number;
  rejected_quantity: number;
  unit_of_measure: string | null;
  remaining_quantity: number;
  tolerance_status: GrToleranceStatus;
  variance_pct: number | null;
  over_delivery_pct_applied: number | null;
  under_delivery_pct_applied: number | null;
  enforcement_mode: GrEnforcementMode | null;
  is_final_delivery: boolean;
  requires_quality_control: boolean;
  quality_status: GrQualityStatus;
  quality_inspection_id: string | null;
  quality_inspection_status: string | null;
  ncr_id?: string | null;
  ncr_number?: string | null;
  ncr_severity?: GrNcrSeverity | null;
  ncr_raised_at?: string | null;
  destination_location_id: string | null;
  destination_location_code: string | null;
  notes: string | null;
  tracking_requirements: GrTrackingRequirements;
  tracking: GrTrackingRow[];
}

export interface GoodsReceipt {
  id: string;
  receipt_number: string;
  status: GrStatus;
  purchase_order_id: string;
  purchase_order_number: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  supplier_ddt_number: string | null;
  supplier_ddt_date: string | null;
  physical_arrival_date: string | null;
  carrier_name: string | null;
  tracking_number: string | null;
  package_count: number | null;
  package_condition: GrPackageCondition;
  package_condition_notes: string | null;
  tolerance_decision: GrToleranceDecision | null;
  tolerance_approved_by_name: string | null;
  tolerance_approved_at: string | null;
  tolerance_approval_notes: string | null;
  tolerance_rejected_at: string | null;
  internal_voucher_generated_at: string | null;
  notes: string | null;
  lines_count: number;
  has_quality_control: boolean;
  tolerance_warnings: GrToleranceWarning[];
  abilities: GrAbilities;
  created_at: string | null;
  updated_at: string | null;
  /** Detail only. */
  lines?: GrLine[];
}

export interface GrPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface GrPage<T> {
  items: T[];
  meta: GrPageMeta;
}

export const GR_EMPTY_META: GrPageMeta = { current_page: 1, per_page: 25, total: 0, last_page: 1 };

export interface GrListQuery {
  receipt_number?: string;
  po_number?: string;
  supplier_ddt_number?: string;
  supplier_id?: string;
  warehouse_id?: string;
  status?: GrStatus | null;
  package_condition?: GrPackageCondition | null;
  arrival_from?: string;
  arrival_to?: string;
  sort?: string;
  page?: number;
  per_page?: number;
}

/** Receipt payload line (create / update). */
export interface GrLinePayload {
  purchase_order_line_id: string;
  received_quantity: number;
  rejected_quantity: number;
  is_final_delivery: boolean;
  destination_location_id: string | null;
  notes: string | null;
  tracking: GrTrackingRow[];
}

/** Receipt payload (create / update). */
export interface GrReceiptPayload {
  purchase_order_id: string;
  warehouse_id: string;
  supplier_ddt_number: string | null;
  supplier_ddt_date: string | null;
  physical_arrival_date: string | null;
  carrier_name: string | null;
  tracking_number: string | null;
  package_count: number | null;
  package_condition: GrPackageCondition;
  package_condition_notes: string | null;
  notes: string | null;
  lines: GrLinePayload[];
}

export interface PoLookupLine {
  purchase_order_line_id: string;
  line_number: number | null;
  item_id: string | null;
  sku: string | null;
  barcode: string | null;
  description: string;
  uom: string | null;
  ordered_quantity: number;
  received_quantity: number;
  remaining_quantity: number;
  requires_quality_control: boolean;
  tracking_requirements: GrTrackingRequirements;
  over_delivery_tolerance_pct: number;
  under_delivery_tolerance_pct: number;
  enforcement_mode: GrEnforcementMode;
}

export interface PoLookupResult {
  purchase_order_id: string;
  po_number: string;
  status: string;
  supplier_id: string | null;
  supplier_name: string | null;
  supplier_code: string | null;
  order_date: string | null;
  expected_delivery_date: string | null;
  warehouse_id?: string | null;
  lines: PoLookupLine[];
}

export interface PoLookupQuery {
  q?: string;
  barcode?: string;
  supplier_id?: string;
}

export interface GrLookupOption {
  id: string;
  code: string;
  name: string;
}

export interface GrLocationOption {
  id: string;
  code: string;
  path: string | null;
  zone_type: string | null;
  is_quarantine: boolean;
}

export interface GrItemOption {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
}

export interface ToleranceSetting {
  id: string;
  scope_type: GrToleranceScope;
  scope_id: string | null;
  scope_label?: string | null;
  over_delivery_tolerance_pct: number;
  under_delivery_tolerance_pct: number;
  enforcement_mode: GrEnforcementMode;
}

/** The company default in force (`meta.effective_tenant_default`): a stored setting or the built-in one, named by `source`. */
export interface EffectiveTolerance {
  over_delivery_tolerance_pct: number;
  under_delivery_tolerance_pct: number;
  enforcement_mode: GrEnforcementMode;
  source: string;
}

export interface ToleranceSettingsData {
  settings: ToleranceSetting[];
  effective_tenant_default: EffectiveTolerance | null;
}

export interface ToleranceSettingPayload {
  scope_type: GrToleranceScope;
  scope_id: string | null;
  over_delivery_tolerance_pct: number;
  under_delivery_tolerance_pct: number;
  enforcement_mode: GrEnforcementMode;
}

export interface QcRule {
  id: string;
  scope_type: GrQcScope;
  scope_id: string;
  scope_label?: string | null;
  is_required: boolean;
  notes: string | null;
}

export interface QcRulePayload {
  scope_type: GrQcScope;
  scope_id: string;
  is_required: boolean;
  notes?: string | null;
}

export interface QualityResolutionPayload {
  outcome: GrQualityOutcome;
  quantity?: number;
  destination_location_id?: string | null;
  notes?: string | null;
}

/** Internal voucher as JSON (`GET /{id}/voucher`): header plus lines, the keys beyond the receipt vary with the backend. */
export interface GrVoucher {
  generated_at: string | null;
  [key: string]: unknown;
}

export const GR_NCR_SEVERITIES = ['minor', 'major', 'critical'] as const;
export type GrNcrSeverity = (typeof GR_NCR_SEVERITIES)[number];

/** Non-Conformity Report raised from a receipt line (`POST /{id}/lines/{lineId}/ncr`). */
export interface RaiseNcrPayload {
  severity: GrNcrSeverity;
  title?: string | null;
  description?: string | null;
  quantity?: number;
}

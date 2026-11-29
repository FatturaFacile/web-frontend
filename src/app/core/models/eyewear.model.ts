/** Eyewear manufacturing, subcontracting, sample bags and UDI (Mod 378): contract of the `/api/v1/eyewear` endpoints. */

export interface EwEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: EwPageMeta;
}

export interface EwPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

/** RFC 7807 problem of a refusal: the `code` picks the translation. */
export interface EwProblem {
  title?: string;
  detail?: string;
  code?: string;
  context?: Record<string, string | number | null>;
  errors?: Record<string, string[]>;
}

export const EW_REGULATORY_CLASSES = [
  'MEDICAL_DEVICE_CLASS_I_MDR',
  'PPE_SUNGLASSES_ISO12312',
] as const;
export type EwRegulatoryClass = (typeof EW_REGULATORY_CLASSES)[number];

export const EW_MATERIALS = ['CELLULOSE_ACETATE', 'METAL', 'TITANIUM', 'INJECTION'] as const;
export type EwMaterial = (typeof EW_MATERIALS)[number];

export const EW_LENS_TYPES = [
  'DEMO_LENS',
  'SUN_CAT_0',
  'SUN_CAT_1',
  'SUN_CAT_2',
  'SUN_CAT_3',
  'SUN_CAT_4',
  'POLARIZED',
  'CR39',
  'POLYCARBONATE',
  'NYLON',
] as const;
export type EwLensType = (typeof EW_LENS_TYPES)[number];

export const EW_BOM_TYPES = [
  'ACETATE_SHEET',
  'METAL_PART',
  'HINGE',
  'CORE_WIRE',
  'NOSE_PAD',
  'GALVANIC_FINISH',
  'LENS',
  'CASE',
  'CLOTH',
  'PACKAGING',
] as const;
export type EwBomType = (typeof EW_BOM_TYPES)[number];

export const EW_FINISHES = [
  'GOLD_24K',
  'RUTHENIUM',
  'PALLADIUM',
  'ROSE_GOLD',
  'BLACK_PVD',
  'NONE',
] as const;
export type EwFinish = (typeof EW_FINISHES)[number];

export const EW_STAGES = [
  'CNC_MILLING',
  'TUMBLING',
  'CORE_WIRE_INSERTION',
  'SOLDERING',
  'PLATING_COLORING',
  'LENS_EDGING_ASSEMBLY',
  'LASER_MARKING_QC',
] as const;
export type EwStage = (typeof EW_STAGES)[number];

export const EW_STAGE_STATUSES = ['PENDING', 'IN_PROGRESS', 'DONE'] as const;
export type EwStageStatus = (typeof EW_STAGE_STATUSES)[number];

export const EW_LOT_STATUSES = ['PLANNED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED'] as const;
export type EwLotStatus = (typeof EW_LOT_STATUSES)[number];

export const EW_TRANSFER_TYPES = ['NONE', 'TRIANGULATION', 'RETURN_TO_HOUSE'] as const;
export type EwTransferType = (typeof EW_TRANSFER_TYPES)[number];

export const EW_BAG_STATUSES = ['OPEN', 'RECONCILED'] as const;
export type EwBagStatus = (typeof EW_BAG_STATUSES)[number];

export const EW_ITEM_STATUSES = [
  'IN_CONSIGNMENT',
  'RETURNED_GOOD',
  'RETURNED_OUTLET_SECOND_CHOICE',
  'SOLD_TO_OPTICIAN',
  'GIFTED',
  'MISSING_UNACCOUNTED',
] as const;
export type EwItemStatus = (typeof EW_ITEM_STATUSES)[number];

export const EW_MISSING_RESOLUTIONS = ['INVOICE', 'COMMISSION_DEDUCTION'] as const;
export type EwMissingResolution = (typeof EW_MISSING_RESOLUTIONS)[number];

export const EW_POP_TYPES = ['COUVETTE', 'WINDOW_DISPLAY', 'BRANDED_CASE'] as const;
export type EwPopType = (typeof EW_POP_TYPES)[number];

export const EW_FRAMEWORKS = ['MDR_2017_745', 'PPE_2016_425'] as const;
export type EwFramework = (typeof EW_FRAMEWORKS)[number];

export const EW_ORIGINS = ['MADE_IN_ITALY', 'SWISS_MADE', 'MADE_IN_EU', 'OTHER'] as const;
export type EwOrigin = (typeof EW_ORIGINS)[number];

export const EW_CAMPAIGNS = ['MIDO', 'SILMO', 'OPTI', 'DATE', 'SEASON'] as const;
export const EW_LASER_FORMATS = ['CSV', 'JSON', 'XML'] as const;
export type EwLaserFormat = (typeof EW_LASER_FORMATS)[number];
export const EW_AVAILABILITIES = ['READY_TO_SHIP', 'IN_PRODUCTION', 'OUT_OF_STOCK'] as const;
export type EwAvailability = (typeof EW_AVAILABILITIES)[number];
export const EW_LOCALES = ['it', 'en', 'de', 'fr'] as const;

/** Codes of `errors` in `lang/*\/eyewear.php`: the client shows `eyewear.error.<code>`. */
export const EW_ERROR_CODES = [
  'model_not_found',
  'model_code_taken',
  'model_in_use',
  'caliber_not_found',
  'caliber_invalid',
  'caliber_out_of_range',
  'caliber_exists',
  'caliber_in_use',
  'colorway_not_found',
  'colorway_code_taken',
  'colorway_in_use',
  'bom_rule_not_found',
  'bom_empty',
  'pop_rule_not_found',
  'pop_rule_global',
  'pop_rule_code_taken',
  'variant_not_found',
  'no_colorways',
  'no_calibers',
  'lens_not_allowed',
  'gs1_prefix_invalid',
  'gs1_reference_overflow',
  'lot_not_found',
  'lot_closed',
  'stage_not_found',
  'stage_not_active',
  'quantity_mismatch',
  'invalid_stage',
  'material_shortfall',
  'laser_format_invalid',
  'lot_without_variants',
  'bag_not_found',
  'bag_closed',
  'bag_empty',
  'bag_item_not_found',
  'bag_item_not_in_consignment',
  'insufficient_stock',
  'missing_resolution_required',
  'customer_contact_required',
  'barcode_not_found',
  'order_empty',
  'order_not_found',
  'transfer_not_found',
  'compliance_not_found',
  'basic_udi_di_required',
  'filter_category_required',
  'no_variants',
  'locale_not_supported',
  'leaflet_not_available',
  'unknown',
] as const;

export interface EwLensReference {
  code: EwLensType;
  filter_category: number | null;
}

export interface EwStageReference {
  code: EwStage;
  order: number;
  expected_scrap_percent: number;
  days: number;
}

export interface EwReference {
  regulatory_classes: EwRegulatoryClass[];
  materials: EwMaterial[];
  lens_types: EwLensReference[];
  bom_component_types: EwBomType[];
  galvanic_finishes: EwFinish[];
  stages: EwStageReference[];
  bag_item_statuses: EwItemStatus[];
  pop_display_types: EwPopType[];
  frameworks: EwFramework[];
  campaigns: string[];
  origins: EwOrigin[];
  filter_categories: Record<string, { min: number; max: number }>;
  leaflet_locales: string[];
  laser_templates: { left: string; right: string };
  scrap_variance_alert_points: number;
}

export interface EwStats {
  models: number;
  variants: number;
  ready_variants: number;
  in_production_variants: number;
  open_lots: number;
  pieces_in_progress: number;
  over_scrap_stages: number;
  open_bags: number;
  frames_in_consignment: number;
  orders: number;
  compliance_records: number;
}

export interface EwWipStage {
  lot_id: string;
  lot_reference: string | null;
  stage: EwStage;
  quantity: number;
  expected_end: string | null;
}

export interface EwWipRow {
  subcontractor_id: string | null;
  subcontractor_name: string | null;
  pieces: number;
  stages: EwWipStage[];
}

export interface EwCaliber {
  id: string;
  model_id: string;
  lens_width: number;
  bridge: number;
  temple_length: number;
  base_curve: string | null;
  label: string;
}

export interface EwColorway {
  id: string;
  model_id: string;
  code: string;
  name: string;
  front_color: string | null;
  temple_color: string | null;
  front_image_url: string | null;
  three_quarter_image_url: string | null;
  is_active: boolean;
}

export interface EwModel {
  id: string;
  code: string;
  name: string;
  brand: string;
  collection: string | null;
  regulatory_class: EwRegulatoryClass;
  material: EwMaterial;
  basic_udi_di: string | null;
  eudamed_reference: string | null;
  iso_standard: string | null;
  country_of_origin: EwOrigin;
  laser_template_left: string | null;
  laser_template_right: string | null;
  product_id: string | null;
  is_active: boolean;
  notes: string | null;
  calibers_count: number | null;
  colorways_count: number | null;
  variants_count: number | null;
  calibers: EwCaliber[];
  colorways: EwColorway[];
}

export interface EwModelPayload {
  code: string;
  name: string;
  brand: string;
  collection?: string | null;
  regulatory_class: EwRegulatoryClass;
  material: EwMaterial;
  basic_udi_di?: string | null;
  eudamed_reference?: string | null;
  iso_standard?: string | null;
  country_of_origin?: EwOrigin;
  laser_template_left?: string | null;
  laser_template_right?: string | null;
  is_active?: boolean;
  notes?: string | null;
}

export interface EwModelFilters {
  search?: string;
  regulatory_class?: string;
  material?: string;
  is_active?: boolean;
  per_page?: number;
}

export interface EwCaliberPayload {
  label?: string;
  lens_width?: number;
  bridge?: number;
  temple_length?: number;
  base_curve?: number | null;
}

export interface EwColorwayPayload {
  code: string;
  name: string;
  front_color?: string | null;
  temple_color?: string | null;
  front_image_url?: string | null;
  three_quarter_image_url?: string | null;
  is_active?: boolean;
}

export interface EwVariant {
  id: string;
  model_id: string;
  colorway_id: string;
  caliber_id: string;
  colorway_code: string | null;
  colorway_name: string | null;
  caliber_label: string | null;
  lens_type: EwLensType;
  filter_category: number | null;
  sku: string;
  ean13: string | null;
  udi_di: string | null;
  udi_payload: string | null;
  hangtag_barcode: string | null;
  laser_left: string | null;
  laser_right: string | null;
  front_image_url: string | null;
  three_quarter_image_url: string | null;
  stock_on_hand: number;
  outlet_stock: number;
  next_lot_eta: string | null;
  unit_price: string;
  availability: EwAvailability;
  is_active: boolean;
}

export interface EwVariantFilters {
  model_id?: string;
  colorway_id?: string;
  caliber_id?: string;
  lens_type?: string;
  availability?: string;
  search?: string;
  per_page?: number;
}

export interface EwVariantPatch {
  stock_on_hand?: number;
  outlet_stock?: number;
  unit_price?: number;
  next_lot_eta?: string | null;
}

export interface EwMatrixPayload {
  colorway_ids?: string[];
  caliber_ids?: string[];
  lens_types?: EwLensType[];
  unit_price?: number;
}

export interface EwMatrixResult {
  created: number;
  existing: number;
  variants: EwVariant[];
}

export interface EwLaserPreview {
  left: string;
  right: string;
  caliber: string;
  sku: string;
}

export interface EwLaserPreviewPayload {
  colorway_id: string;
  caliber_id: string;
  lens_type?: EwLensType | null;
}

export interface EwBomRule {
  id: string;
  model_id: string;
  colorway_id: string | null;
  caliber_id: string | null;
  component_type: EwBomType;
  component_code: string;
  description: string | null;
  product_id: string | null;
  thickness_mm: string | null;
  quantity_per_unit: string;
  yield_factor: string;
  unit: string;
  galvanic_finish: EwFinish | null;
  surface_treatment_ref: string | null;
  stock_on_hand: number | null;
}

export interface EwBomRulePayload {
  colorway_id?: string | null;
  caliber_id?: string | null;
  component_type: EwBomType;
  component_code: string;
  description?: string | null;
  thickness_mm?: number | null;
  quantity_per_unit: number;
  yield_factor?: number | null;
  unit?: string | null;
  galvanic_finish?: EwFinish | null;
  stock_on_hand?: number | null;
}

export interface EwBomMatrixComponent {
  rule_id: string;
  component_type: EwBomType;
  component_code: string;
  thickness_mm: string | null;
  yield_factor: string;
  galvanic_finish: EwFinish | null;
  mapped: boolean;
}

export interface EwBomMatrix {
  colorways: { id: string; code: string; name: string }[];
  calibers: { id: string; label: string }[];
  cells: { colorway_id: string; caliber_id: string; components: EwBomMatrixComponent[] }[];
}

export interface EwRequirement {
  component_type: EwBomType;
  component_code: string;
  description: string | null;
  thickness_mm: number | null;
  unit: string;
  galvanic_finish: EwFinish | null;
  required: number;
  available: number | null;
  shortfall: number;
}

export interface EwStagePlan {
  stage: EwStage;
  subcontractor_contact_id: string | null;
  expected_scrap_percent: number;
  expected_end: string;
  quantity_in: number;
}

export interface EwLotStage {
  id: string;
  lot_id: string;
  sequence: number;
  stage: EwStage;
  status: EwStageStatus;
  subcontractor_contact_id: string | null;
  subcontractor_name: string | null;
  quantity_in: number;
  quantity_out: number;
  scrap_quantity: number;
  scrap_percent: string;
  expected_scrap_percent: string;
  scrap_variance: number;
  scrap_alert: boolean;
  expected_end: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface EwTransfer {
  id: string;
  lot_id: string;
  from_stage_id: string;
  to_stage_id: string | null;
  from_contact_id: string | null;
  to_contact_id: string | null;
  from_name: string | null;
  to_name: string | null;
  quantity: number;
  scrap_quantity: number;
  ddt_type: EwTransferType;
  ddt_number: string | null;
  issued_at: string | null;
  notes: string | null;
}

export interface EwLot {
  id: string;
  reference: string;
  model_id: string;
  colorway_id: string;
  caliber_id: string;
  model_name: string | null;
  colorway_code: string | null;
  caliber_label: string | null;
  lens_type: EwLensType | null;
  quantity_planned: number;
  quantity_start: number;
  quantity_good: number;
  quantity_scrap: number;
  status: EwLotStatus;
  current_stage: EwStage | null;
  planned_start: string | null;
  eta: string | null;
  requirements: EwRequirement[];
  shortfalls: EwRequirement[];
  stages: EwLotStage[];
  transfers: EwTransfer[];
}

export interface EwLotFilters {
  status?: string;
  model_id?: string;
  search?: string;
  per_page?: number;
}

export interface EwLotPayload {
  model_id: string;
  colorway_id: string;
  caliber_id: string;
  quantity: number;
  lens_type?: EwLensType | null;
  planned_start?: string | null;
  allow_shortfall?: boolean;
  stages?: { stage: EwStage; subcontractor_contact_id: string | null }[];
}

export interface EwExplodeResult {
  lot: EwLot | null;
  quantity_start: number;
  requirements: EwRequirement[];
  shortfalls: EwRequirement[];
  eta: string;
  stages: EwStagePlan[];
}

export interface EwTransferPayload {
  stage_id: string;
  quantity_out: number;
  scrap_quantity?: number | null;
  next_subcontractor_contact_id?: string | null;
  direct?: boolean;
  notes?: string | null;
}

export interface EwTransferResult {
  transfer: EwTransfer;
  stage: EwLotStage;
  next_stage: EwLotStage | null;
  lot: EwLot;
  over_scrap: boolean;
}

export interface EwBagItem {
  id: string;
  bag_id: string;
  variant_id: string;
  sku: string | null;
  tray_number: number;
  barcode: string;
  status: EwItemStatus;
  unit_price: string;
  resolved_at: string | null;
}

export interface EwBag {
  id: string;
  reference: string;
  agent_contact_id: string | null;
  agent_name: string;
  campaign: string;
  campaign_year: number;
  status: EwBagStatus;
  assigned_at: string | null;
  reconciled_at: string | null;
  outlet_warehouse_id: string | null;
  missing_resolution: EwMissingResolution | null;
  invoice_id: string | null;
  missing_amount: string;
  commission_deduction: string;
  items_count: number | null;
  open_items_count: number | null;
  items: EwBagItem[];
}

export interface EwBagFilters {
  status?: string;
  campaign?: string;
  search?: string;
  per_page?: number;
}

export interface EwBagPayload {
  agent_name: string;
  agent_contact_id?: string | null;
  campaign: string;
  campaign_year: number;
  items: { variant_id: string; tray_number?: number; quantity?: number }[];
}

export interface EwReconcilePayload {
  resolutions?: { barcode: string; status: EwItemStatus }[];
  close?: boolean;
  outlet_warehouse_id?: string | null;
  missing_resolution?: EwMissingResolution | null;
  customer_contact_id?: string | null;
  jurisdiction?: 'IT' | 'CH';
}

export interface EwReconcileSummary {
  counts: Record<string, number>;
  returned: number;
  outlet: number;
  missing: number;
  missing_cents: number;
  sold: number;
  open: number;
}

export interface EwReconcileResult {
  bag: EwBag;
  summary: EwReconcileSummary;
  invoice_id: string | null;
}

export interface EwCatalogVariant {
  id: string;
  sku: string;
  caliber_id: string;
  caliber_label: string;
  lens_type: EwLensType;
  ean13: string | null;
  hangtag_barcode: string | null;
  unit_price: string;
  ready_stock: number;
  next_lot_eta: string | null;
  availability: EwAvailability;
}

export interface EwCatalogColorway {
  id: string;
  code: string;
  name: string;
  front_image_url: string | null;
  three_quarter_image_url: string | null;
  variants: EwCatalogVariant[];
}

export interface EwCatalogModel {
  model_id: string;
  code: string;
  name: string;
  brand: string;
  regulatory_class: EwRegulatoryClass;
  calibers: { id: string; label: string }[];
  colorways: EwCatalogColorway[];
}

export interface EwCatalogFilters {
  model_id?: string;
  search?: string;
  lens_type?: string;
  only_available?: boolean;
}

export interface EwOrderLineInput {
  variant_id?: string;
  barcode?: string;
  quantity: number;
}

export interface EwPreviewLine extends EwCatalogVariant {
  quantity: number;
  ready_quantity: number;
  production_quantity: number;
  eta: string | null;
}

export interface EwPopProgress {
  rule_id: string;
  code: string;
  display_type: EwPopType;
  free_units: number;
  earned: boolean;
  progress: number;
  missing_quantity: number;
  missing_amount: number;
  missing_models: number;
}

export interface EwOrderPreview {
  lines: EwPreviewLine[];
  total_quantity: number;
  total_amount: number;
  distinct_models: number;
  pop: EwPopProgress[];
}

export interface EwOrderLine {
  id: string;
  variant_id: string | null;
  sku: string | null;
  pop_rule_id: string | null;
  description: string | null;
  quantity: number;
  ready_quantity: number;
  production_quantity: number;
  eta: string | null;
  unit_price: string;
  is_free: boolean;
}

export interface EwOrder {
  id: string;
  reference: string;
  customer_contact_id: string | null;
  customer_name: string | null;
  campaign: string | null;
  status: string;
  total_quantity: number;
  total_amount: string;
  pop_assignments: EwPopProgress[];
  lines_count: number | null;
  lines: EwOrderLine[];
  created_at: string | null;
}

export interface EwOrderPayload {
  customer_contact_id?: string | null;
  campaign?: string | null;
  lines: EwOrderLineInput[];
}

export interface EwPopRule {
  id: string;
  code: string;
  display_type: EwPopType;
  min_quantity: number;
  min_amount: string | null;
  min_distinct_models: number | null;
  free_units: number;
  product_id: string | null;
  is_active: boolean;
  is_global: boolean;
}

export interface EwPopRulePayload {
  code: string;
  display_type: EwPopType;
  min_quantity?: number;
  min_amount?: number | null;
  min_distinct_models?: number | null;
  free_units?: number;
  is_active?: boolean;
}

export interface EwUdiLabel {
  sku: string;
  ean13: string | null;
  gtin14: string;
  human_readable: string;
  data: string;
  hangtag: string | null;
  caliber: string | null;
  colorway: string | null;
  lens: string;
  laser_left: string | null;
}

export interface EwLeafletContent {
  title: string;
  intro: string;
  categories: { category: number; transmission: string; name: string; usage: string }[];
  warnings: string[];
}

export interface EwComplianceRecord {
  id: string;
  model_id: string;
  model_name: string | null;
  framework: EwFramework;
  standard: string;
  filter_category: number | null;
  declaration_number: string;
  issued_on: string;
  declaration: Record<string, unknown>;
  udi_labels_count: number;
  leaflet_locales: string[];
  udi_labels?: EwUdiLabel[];
  leaflet?: Record<string, EwLeafletContent> | null;
}

export interface EwCompliancePayload {
  model_id: string;
  issued_on?: string | null;
  locales?: string[];
}

export interface EwComplianceFilters {
  model_id?: string;
  framework?: string;
}

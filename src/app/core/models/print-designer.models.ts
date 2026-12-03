/** Print engine and visual document designer (issue 388): wire models of the `/print-templates` endpoints. */

export const PD_DOCUMENT_TYPES = [
  'invoice',
  'quote',
  'delivery_note_ddt',
  'dunning_letter',
  'payslip',
  'zpl_label',
  'funeral_poster',
] as const;
export type PdDocumentType = (typeof PD_DOCUMENT_TYPES)[number];

export const PD_PAGE_SIZES = ['a4', 'a5', 'thermal_80mm', 'custom_label'] as const;
export type PdPageSize = (typeof PD_PAGE_SIZES)[number];

export const PD_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type PdOrientation = (typeof PD_ORIENTATIONS)[number];

export const PD_ZONE_TYPES = [
  'swiss_qr_bill_bottom_105mm',
  'italian_fattura_pa_courtesy_footer',
] as const;
export type PdZoneType = (typeof PD_ZONE_TYPES)[number];

export const PD_DATA_TYPES = [
  'string',
  'currency',
  'date',
  'number',
  'qr_code',
  'barcode',
  'image',
  'html_rich_text',
  'boolean',
] as const;
export type PdDataType = (typeof PD_DATA_TYPES)[number];

export const PD_OUTPUT_FORMATS = ['pdf', 'zpl', 'escpos'] as const;
export type PdOutputFormat = (typeof PD_OUTPUT_FORMATS)[number];

export const PD_LANGUAGES = ['it', 'de', 'fr', 'en'] as const;
export type PdLanguage = (typeof PD_LANGUAGES)[number];

export const PD_ELEMENT_TYPES = [
  'text',
  'rich_text',
  'field',
  'table',
  'image',
  'barcode',
  'qr_code',
  'container',
  'divider',
  'page_number',
  'swiss_qr_bill',
  'signature_box',
  'legal_footer',
] as const;
export type PdElementType = (typeof PD_ELEMENT_TYPES)[number];

/** Fonts a SIX certified payment part accepts. */
export const PD_SWISS_FONTS = ['Liberation Sans', 'Arial', 'Helvetica'] as const;
export const PD_FONTS = [
  ...PD_SWISS_FONTS,
  'Times New Roman',
  'Courier New',
  'DejaVu Sans',
] as const;

export interface PdEnvelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: PdPageMeta;
}

export interface PdPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface PdStyle {
  font_family?: string;
  font_size_pt?: number;
  font_weight?: 'normal' | 'bold';
  font_style?: 'normal' | 'italic';
  text_align?: 'left' | 'center' | 'right' | 'justify';
  line_height?: number;
  color?: string;
  background?: string | null;
  border_width_mm?: number;
  border_color?: string;
}

export interface PdFormat {
  type?: 'currency' | 'date' | 'number' | 'text';
  decimals?: number;
  rule?: Record<string, unknown>;
}

export interface PdTableColumn {
  key: string;
  label_key: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  format?: PdFormat;
}

export interface PdTableConfig {
  source: 'Lines' | 'VatRows';
  columns: PdTableColumn[];
  repeat_header: boolean;
  carry_forward: boolean;
  row_height: number;
  header_height?: number;
  carry_forward_height?: number;
}

export interface PdQrBillConfig {
  perforation_scissors_line: boolean;
  font_family: string;
  title_pt: number;
  receipt_heading_pt: number;
  receipt_value_pt: number;
  payment_heading_pt: number;
  payment_value_pt: number;
  receipt: { width: number; height: number };
  payment: { width: number; height: number };
  qr: { size: number; cross: number };
  reference_type: 'QRR' | 'SCOR' | 'NON';
  fields: string[];
}

export interface PdElement {
  id: string;
  type: PdElementType;
  /** Millimetres from the top left corner of the page. */
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  region?: 'header' | 'body' | 'footer';
  repeat?: 'first' | 'all' | 'last';
  flow?: 'fixed' | 'after_table';
  visible_if?: string | null;
  content?: string;
  binding?: string;
  format?: PdFormat;
  style?: PdStyle;
  image?: {
    source: 'letterhead_logo' | 'letterhead_secondary_logo' | 'url';
    url?: string | null;
    fit?: 'contain' | 'cover';
  };
  barcode?: { symbology: 'code128' | 'ean13' | 'qr' | 'datamatrix'; value: string };
  table?: PdTableConfig;
  children?: PdElement[];
  divider?: { orientation: 'horizontal' | 'vertical' };
  role?: 'carrier' | 'driver' | 'recipient';
  qr_bill?: PdQrBillConfig;
}

export interface PdLayoutSchema {
  schema_version: number;
  elements: PdElement[];
}

export interface PdProtectedZoneWrite {
  zone_type: PdZoneType;
  perforation_scissors_line_enabled?: boolean;
  enforced_font_family?: string | null;
  is_locked?: boolean;
}

export interface PdProtectedZone {
  id: string;
  zone_type: PdZoneType;
  locked_dimensions_mm: { width: number; height: number; anchor: string };
  enforced_font_family: string | null;
  perforation_scissors_line_enabled: boolean;
  is_locked: boolean;
}

export interface PdVersionSummary {
  id: string;
  version_number: number;
  change_summary: string | null;
  created_by: string | null;
  created_at: string;
  diff?: { added: number; removed: number; changed: number };
}

export interface PdVersionDetail extends PdVersionSummary {
  layout_schema_json: PdLayoutSchema;
  css_print_styles: string | null;
}

export interface PdTemplateSummary {
  id: string;
  name: string;
  description: string | null;
  document_type: PdDocumentType;
  page_size: PdPageSize;
  custom_width_mm: number | null;
  custom_height_mm: number | null;
  orientation: PdOrientation;
  letterhead_profile_id: string | null;
  is_default_for_tenant: boolean;
  is_active: boolean;
  is_system: boolean;
  version_number: number;
  updated_at: string;
}

export interface PdTemplateDetail extends PdTemplateSummary {
  layout_schema_json: PdLayoutSchema;
  css_print_styles: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  compliance: { six_certified: boolean; fattura_pa_compliant: boolean };
  protected_zones: PdProtectedZone[];
  versions: PdVersionSummary[];
}

export interface PdTemplateWrite {
  name: string;
  description?: string | null;
  document_type: PdDocumentType;
  page_size: PdPageSize;
  custom_width_mm?: number | null;
  custom_height_mm?: number | null;
  orientation: PdOrientation;
  letterhead_profile_id?: string | null;
  layout_schema_json: PdLayoutSchema;
  css_print_styles?: string | null;
  is_default_for_tenant?: boolean;
  is_active?: boolean;
  change_summary?: string | null;
  protected_zones?: PdProtectedZoneWrite[];
}

export interface PdTemplateFilters {
  document_type?: PdDocumentType;
  page_size?: PdPageSize;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface PdViolation {
  code: string;
  severity: 'error' | 'warning';
  message_key: string;
  message: string;
  params: Record<string, string | number>;
  element_id?: string;
  zone?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  bottom?: number;
  limit?: number;
}

export interface PdValidationResult {
  valid: boolean;
  violations: PdViolation[];
  warnings: PdViolation[];
  compliance: { six_certified: boolean; fattura_pa_compliant: boolean };
}

export interface PdBindingField {
  id: string;
  field_path: string;
  path: string;
  category: string;
  translation_key: string;
  data_type: PdDataType;
  is_system: boolean;
  calculation_formula: string | null;
  conditional_visibility_expression: string | null;
  localized_format_rule: Record<string, unknown> | null;
}

export interface PdBindingCategory {
  key: string;
  translation_key: string;
  children: PdBindingField[];
}

export interface PdPreviewRequest {
  document_id?: string | null;
  language?: PdLanguage;
  format?: PdOutputFormat;
  draft?: Partial<PdTemplateWrite>;
}

export interface PdPreviewResult {
  format: PdOutputFormat;
  mime_type: string;
  filename: string;
  language: PdLanguage;
  encoding: 'base64' | 'text';
  content: string;
  page_count: number;
  formats: { currency: string; date: string; number: string };
}

export interface PdDocumentLookup {
  id: string;
  number: string;
  label: string;
  language: PdLanguage | null;
}

export interface PdLetterheadProfile {
  id: string;
  brand_name: string;
  logo_asset_path: string | null;
  secondary_logo_path: string | null;
  header_html_json: unknown;
  footer_html_json: unknown;
  primary_color_hex: string | null;
  accent_color_hex: string | null;
  iban_chf: string | null;
  iban_eur: string | null;
  qr_iban: string | null;
  is_default: boolean;
}

export type PdLetterheadProfileWrite = Partial<Omit<PdLetterheadProfile, 'id'>> & {
  brand_name: string;
};

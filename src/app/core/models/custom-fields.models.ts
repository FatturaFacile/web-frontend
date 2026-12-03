/** Custom fields, form builder and print / PDF template designer (Mod 010, Issue #254). Every text shown to the user comes from the seeded CUSTOM_FIELDS dictionary. */

export const CF_ENTITIES = ['customer', 'product', 'quote', 'invoice', 'delivery_note'] as const;
export type CfEntity = (typeof CF_ENTITIES)[number];

export const CF_FIELD_TYPES = [
  'text',
  'number',
  'date',
  'boolean',
  'select',
  'multiselect',
  'formula',
  'entity_reference',
] as const;
export type CfFieldType = (typeof CF_FIELD_TYPES)[number];

export const CF_OPERATORS = [
  'eq',
  'neq',
  'in',
  'not_in',
  'gt',
  'gte',
  'lt',
  'lte',
  'empty',
  'not_empty',
  'contains',
] as const;
export type CfOperator = (typeof CF_OPERATORS)[number];

export type CfCombinator = 'and' | 'or';

export interface CfCondition {
  field: string;
  operator: CfOperator;
  value?: unknown;
}

export interface CfRuleGroup {
  combinator: CfCombinator;
  conditions: (CfCondition | CfRuleGroup)[];
}

export interface CfOption {
  value: string;
  label: string;
}

export interface CfFieldConfig {
  options?: CfOption[];
  min?: number | null;
  max?: number | null;
  precision?: number | null;
  min_length?: number | null;
  max_length?: number | null;
  pattern?: string | null;
  multiline?: boolean;
  include_time?: boolean;
  expression?: string;
  target_entity?: string;
  placeholder?: string;
  help_text?: string;
}

export interface CfDefinition {
  id: string;
  entity_type: CfEntity;
  key: string;
  label: string;
  type: CfFieldType;
  config: CfFieldConfig;
  default_value: unknown;
  is_required: boolean;
  required_rule: CfRuleGroup | null;
  visibility_rule: CfRuleGroup | null;
  tab_key: string | null;
  section_key: string | null;
  position: number;
  grid_span: number;
  is_active: boolean;
  show_in_grid: boolean;
  archived_at: string | null;
}

export interface CfDefinitionPayload {
  entity_type?: CfEntity;
  key?: string;
  label: string;
  type?: CfFieldType;
  config: CfFieldConfig;
  default_value?: unknown;
  is_required: boolean;
  required_rule: CfRuleGroup | null;
  visibility_rule: CfRuleGroup | null;
  tab_key?: string | null;
  section_key?: string | null;
  position?: number;
  grid_span: number;
  is_active?: boolean;
  show_in_grid: boolean;
}

export interface CfLayoutSection {
  key: string;
  label: string | null;
  collapsible: boolean;
  collapsed: boolean;
  columns: number;
  fields: string[];
}

export interface CfLayoutTab {
  key: string;
  label: string;
  sections: CfLayoutSection[];
}

export interface CfLayout {
  tabs: CfLayoutTab[];
}

export interface CfForm {
  entity_type: CfEntity;
  standard_fields: string[];
  fields: CfDefinition[];
  layout: CfLayout;
}

export type CfBlockType =
  | 'company_header'
  | 'customer_details'
  | 'document_meta'
  | 'line_items'
  | 'totals'
  | 'vat_summary'
  | 'pension_withholding'
  | 'bank_details'
  | 'swiss_qr_bill'
  | 'rich_text'
  | 'custom_html'
  | 'divider'
  | 'spacer'
  | 'footer';

export type CfDocumentType = 'invoice' | 'quote' | 'delivery_note';

export interface CfBlockCatalogEntry {
  props: Record<string, unknown>;
  documents: CfDocumentType[];
}

export interface CfDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: {
    entities: { value: CfEntity; standard_fields: string[] }[];
    field_types: CfFieldType[];
    reference_targets: string[];
    condition_operators: CfOperator[];
    filter_operators: string[];
    formula_functions: string[];
    document_types: CfDocumentType[];
    blocks: Record<CfBlockType, CfBlockCatalogEntry>;
    variables: Record<string, string[]>;
    page_formats: string[];
    languages: string[];
  };
}

export interface CfRecordValues {
  custom_fields: Record<string, unknown>;
  custom_fields_display: Record<string, unknown>;
}

export interface CfReferenceOption {
  id: string;
  label: string;
}

export interface CfBlock {
  id: string;
  type: CfBlockType;
  props?: Record<string, unknown>;
  style?: Record<string, unknown>;
  visibility?: CfRuleGroup | null;
}

export interface CfTemplateMargins {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface CfTemplateFonts {
  body?: string;
  heading?: string;
  size?: number;
  source?: 'system' | 'google';
}

export interface CfTemplatePalette {
  primary?: string;
  secondary?: string;
  accent?: string;
}

export interface CfPrintTemplate {
  id: string;
  document_type: CfDocumentType;
  code: string;
  name: string;
  description: string | null;
  language: string | null;
  brand: string | null;
  product_line: string | null;
  page_format: string;
  orientation: 'portrait' | 'landscape';
  is_default: boolean;
  is_system: boolean;
  is_active: boolean;
  version: number;
  margins: CfTemplateMargins;
  fonts: CfTemplateFonts;
  palette: CfTemplatePalette;
  blocks: CfBlock[] | null;
  custom_css: string | null;
  updated_at: string | null;
}

export interface CfPrintTemplatePayload {
  document_type: CfDocumentType;
  code?: string | null;
  name: string;
  description: string | null;
  language: string | null;
  brand: string | null;
  product_line: string | null;
  page_format: string;
  orientation: 'portrait' | 'landscape';
  margins: CfTemplateMargins;
  fonts: CfTemplateFonts;
  palette: CfTemplatePalette;
  blocks: CfBlock[];
  custom_css: string | null;
  is_default?: boolean;
  is_active?: boolean;
}

export interface CfTemplateEnvelope {
  format: string;
  schema_version: number;
  exported_at?: string;
  template: Partial<CfPrintTemplatePayload>;
  custom_field_bindings: {
    scope: string;
    key: string;
    label: string | null;
    type: string | null;
  }[];
}

export type CfImportStrategy = 'skip' | 'rename' | 'replace';

export interface CfImportResult {
  status: 'created' | 'skipped' | 'replaced';
  template: CfPrintTemplate;
  warnings: { code: string; entity: string; key: string }[];
}

export interface CfPreviewRequest {
  document_type: CfDocumentType;
  template?: Partial<CfPrintTemplatePayload>;
  template_id?: string | null;
  document_id?: string | null;
  locale?: string | null;
  format?: 'pdf' | 'html';
}

export interface CfGridFilter {
  key: string;
  operator:
    'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'contains' | 'in' | 'empty' | 'not_empty';
  value: string;
}

export interface CfEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

/** Official Statistical Surveys Center (Mod 360, UST/BFS Switzerland and ISTAT Italy): contract of `/api/v1/statistical-surveys`. */

// --- Enumerations (string values of the API) ---

export const SVY_AUTHORITIES = ['UST_BFS_CH', 'ISTAT_IT'] as const;
export type SvyAuthority = (typeof SVY_AUTHORITIES)[number];

export const SVY_SURVEY_CODES = [
  'LSE_RSS',
  'BESTA',
  'WS',
  'HESTA',
  'ISTAT_SCI_PMI',
  'ISTAT_VELA',
  'ISTAT_FOI',
  'ISTAT_DETT',
] as const;
export type SvySurveyCode = (typeof SVY_SURVEY_CODES)[number];

export const SVY_PERIODICITIES = ['MONTHLY', 'QUARTERLY', 'ANNUAL', 'BIENNIAL_EVEN_YEARS'] as const;
export type SvyPeriodicity = (typeof SVY_PERIODICITIES)[number];

export const SVY_STATUSES = [
  'PENDING',
  'DRAFT_COMPILED',
  'PLAUSIBILITY_WARNING',
  'VALIDATED',
  'SUBMITTED',
  'ACKNOWLEDGED',
] as const;
export type SvyStatus = (typeof SVY_STATUSES)[number];

export const SVY_EXPORT_FORMATS = [
  'SWISSDEC_ELM_XML',
  'UST_ESURVEY_XML',
  'UST_CSV',
  'ISTAT_INDATA_XML',
  'ISTAT_CSV',
  'ISTAT_XLSX',
] as const;
export type SvyExportFormat = (typeof SVY_EXPORT_FORMATS)[number];

export const SVY_SOURCE_DOMAINS = [
  'ACCOUNTING_GL',
  'FIXED_ASSETS',
  'HR_PAYROLL',
  'HR_TIME_ATTENDANCE',
  'HR_ATS_VACANCIES',
  'SALES_INVOICES',
  'SALES_ORDERS',
  'POS_RETAIL',
  'HOSPITALITY_FRONT_DESK',
] as const;
export type SvySourceDomain = (typeof SVY_SOURCE_DOMAINS)[number];

export const SVY_AGGREGATIONS = [
  'SUM_DEBIT',
  'SUM_CREDIT',
  'NET_BALANCE',
  'HEADCOUNT',
  'FTE_ETP',
  'HOURS_SUM',
  'COUNT_DISTINCT',
] as const;
export type SvyAggregation = (typeof SVY_AGGREGATIONS)[number];

export const SVY_ROUNDING_RULES = [
  'EXACT_2_DECIMALS',
  'NEAREST_INTEGER',
  'THOUSANDS_CHF',
  'THOUSANDS_EUR',
  'PERCENTAGE_1_DECIMAL',
] as const;
export type SvyRoundingRule = (typeof SVY_ROUNDING_RULES)[number];

export const SVY_PLAUSIBILITY_STATUSES = ['PASSED', 'WARNINGS', 'FAILED'] as const;
export type SvyPlausibilityStatus = (typeof SVY_PLAUSIBILITY_STATUSES)[number];

/** Severity of a plausibility check: only the failed checks carry ERROR or WARNING, a passed check is OK. */
export type SvyCheckSeverity = 'ERROR' | 'WARNING' | 'OK';

export const SVY_UNITS = [
  'CHF',
  'EUR',
  'COUNT',
  'PERCENT',
  'HOURS',
  'FTE',
  'YEARS',
  'TEXT',
] as const;
export type SvyUnit = (typeof SVY_UNITS)[number];

export const SVY_LINEAGE_KINDS = [
  'GL_LINES',
  'PAYSLIPS',
  'ASSETS',
  'INVOICES',
  'ORDERS',
  'VACANCIES',
  'STAYS',
  'POS_SALES',
  'TIME',
] as const;
export type SvyLineageKind = (typeof SVY_LINEAGE_KINDS)[number];

export type SvyColumnType = 'text' | 'number' | 'date' | 'money';

// --- Envelope and paging ---

export interface SvyPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface SvyEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: SvyPageMeta;
}

/** A page of a list: the items and the pagination meta of the envelope. */
export interface SvyPage<T> {
  items: T[];
  meta: SvyPageMeta | null;
}

/** RFC 7807 problem details (422 for validation); `code` and `message` are tolerated for the older envelope errors. */
export interface SvyProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

// --- Catalog and dashboard ---

export interface SvyCatalogSurvey {
  survey_code: SvySurveyCode;
  authority: SvyAuthority;
  periodicity: SvyPeriodicity;
  export_formats: SvyExportFormat[];
  sections: string[];
}

export interface SvyCatalog {
  surveys: SvyCatalogSurvey[];
  authorities: SvyAuthority[];
  enums?: Record<string, string[]>;
}

export interface SvyDashboard {
  active: number;
  upcoming_30_days: number;
  sanctionable_alerts: number;
  submitted: number;
  overdue: number;
}

// --- Obligations ---

export interface SvyLatestRun {
  id: string;
  run_number: number;
  plausibility_status: SvyPlausibilityStatus;
  export_format: SvyExportFormat;
  has_file: boolean;
  submitted_at: string | null;
  protocol_receipt_number: string | null;
}

export interface SvyObligation {
  id: string;
  legal_entity_id: string | null;
  authority: SvyAuthority;
  survey_code: SvySurveyCode;
  periodicity: SvyPeriodicity;
  reference_year: number;
  reference_period: string;
  mandatory_deadline: string;
  is_sanctionable: boolean;
  status: SvyStatus;
  notes: string | null;
  days_to_deadline: number;
  is_overdue: boolean;
  latest_run: SvyLatestRun | null;
  created_at: string;
}

export interface SvyObligationFilters {
  authority?: SvyAuthority | '';
  survey_code?: SvySurveyCode | '';
  reference_year?: number | null;
  status?: SvyStatus | '';
  alert?: 'overdue' | 'upcoming' | '';
  page?: number;
  per_page?: number;
}

export interface SvyObligationPayload {
  legal_entity_id?: string | null;
  authority: SvyAuthority;
  survey_code: SvySurveyCode;
  periodicity: SvyPeriodicity;
  reference_year: number;
  reference_period: string;
  /** Y-m-d. */
  mandatory_deadline: string;
  is_sanctionable?: boolean;
  notes?: string | null;
}

export interface SvySeedCalendarPayload {
  year: number;
  authorities?: SvyAuthority[];
  legal_entity_id?: string | null;
}

export interface SvySeedCalendarResult {
  created: SvyObligation[];
  skipped: number;
}

// --- Mapping rules ---

export interface SvyMapping {
  id: string;
  authority: SvyAuthority;
  survey_code: SvySurveyCode;
  section_code: string;
  field_code: string;
  source_domain: SvySourceDomain;
  source_filter_criteria: Record<string, unknown>;
  aggregation_method: SvyAggregation;
  rounding_rule: SvyRoundingRule;
  sign_multiplier: 1 | -1;
  is_system_default: boolean;
  created_at: string;
}

export interface SvyMappingFilters {
  authority?: SvyAuthority | '';
  survey_code?: SvySurveyCode | '';
  page?: number;
  per_page?: number;
}

export interface SvyMappingPayload {
  authority: SvyAuthority;
  survey_code: SvySurveyCode;
  section_code: string;
  field_code: string;
  source_domain: SvySourceDomain;
  source_filter_criteria: Record<string, unknown>;
  aggregation_method: SvyAggregation;
  rounding_rule: SvyRoundingRule;
  sign_multiplier: 1 | -1;
}

// --- Runs, sections and fields ---

export interface SvyField {
  id: string;
  section_code: string;
  field_code: string;
  field_label_key: string;
  unit: SvyUnit;
  computed_raw_value: number | null;
  rounded_official_value: number | null;
  manual_override_value: number | null;
  effective_value: number | null;
  override_reason: string | null;
  is_overridden: boolean;
  has_plausibility_flag: boolean;
  has_drilldown: boolean;
  mapping: SvyMapping | null;
}

export interface SvySection {
  section_code: string;
  label_key: string;
  fields: SvyField[];
}

export interface SvyPlausibilityResult {
  code: string;
  severity: SvyCheckSeverity;
  message_key: string;
  /** Message already localised by the API. */
  message: string | null;
  expected: number | string | null;
  actual: number | string | null;
  field_codes: string[];
  hint_key: string | null;
}

export interface SvyRun {
  id: string;
  obligation_id: string;
  run_number: number;
  compiled_at: string;
  compiled_by_user_id: string | null;
  export_format: SvyExportFormat;
  plausibility_status: SvyPlausibilityStatus;
  plausibility_results: SvyPlausibilityResult[];
  export_blocked: boolean;
  has_file: boolean;
  generated_file_checksum: string | null;
  submitted_at: string | null;
  protocol_receipt_number: string | null;
  has_receipt_attachment: boolean;
  obligation: SvyObligation;
  /** Present on GET run, compile, override and submit only. */
  sections?: SvySection[];
}

export interface SvyCompilePayload {
  export_format?: SvyExportFormat;
}

export interface SvyOverridePayload {
  manual_override_value: number | null;
  override_reason: string | null;
}

export interface SvyReceiptPayload {
  protocol_receipt_number: string;
  /** ISO 8601 instant. */
  submitted_at?: string | null;
  acknowledged?: boolean;
  receipt_file?: File | null;
}

/** What the submission modal needs of a run: the full run and the latest run of an obligation both satisfy it. */
export interface SvySubmissionTarget {
  id: string;
  plausibility_status: SvyPlausibilityStatus;
  has_file: boolean;
  submitted_at: string | null;
  protocol_receipt_number: string | null;
  has_receipt_attachment?: boolean;
}

// --- Drill-down ---

export interface SvyDrilldownColumn {
  key: string;
  label_key: string;
  type: SvyColumnType;
}

export interface SvyDrilldown {
  field: SvyField;
  mapping: SvyMapping | null;
  lineage_kind: SvyLineageKind;
  lineage_summary: Record<string, unknown>;
  formula_key: string;
  columns: SvyDrilldownColumn[];
  rows: Record<string, unknown>[];
}

/** A downloaded file: the content and the name the API sent in Content-Disposition. */
export interface SvyDownload {
  blob: Blob;
  filename: string;
}

/** Transfer pricing (Mod 226): OECD intercompany agreements, cost plus runs, arm's length corridor monitor and the country file dossier. */

export const TP_SERVICE_CATEGORIES = [
  'MANAGEMENT_FEES',
  'IT',
  'HR',
  'R_AND_D',
  'ROYALTIES',
  'LOGISTICS',
  'COMMERCIAL',
] as const;
export type TpServiceCategory = (typeof TP_SERVICE_CATEGORIES)[number];

export const TP_METHODS = ['CUP', 'COST_PLUS', 'RESALE_MINUS', 'TNMM', 'PROFIT_SPLIT'] as const;
export type TpMethod = (typeof TP_METHODS)[number];

export const TP_DRIVERS = [
  'IT_USERS',
  'HEADCOUNT',
  'REVENUE',
  'HOURS_LOGGED',
  'CUSTOM_KEY',
] as const;
export type TpDriver = (typeof TP_DRIVERS)[number];

export const TP_AGREEMENT_STATUSES = ['DRAFT', 'ACTIVE', 'SUSPENDED', 'EXPIRED'] as const;
export type TpAgreementStatus = (typeof TP_AGREEMENT_STATUSES)[number];

export const TP_INDICATORS = ['ROS', 'NET_COST_PLUS', 'BERRY_RATIO', 'ROCE'] as const;
export type TpIndicator = (typeof TP_INDICATORS)[number];

export const TP_AXES = ['CH_IT', 'IT_CH', 'DOMESTIC'] as const;
export type TpAxis = (typeof TP_AXES)[number];

export const TP_RUN_TYPES = ['REGULAR', 'YEAR_END_ADJUSTMENT'] as const;
export type TpRunType = (typeof TP_RUN_TYPES)[number];

export const TP_RUN_STATUSES = ['DRAFT', 'SIMULATED', 'APPROVED', 'INVOICED', 'REVERSED'] as const;
export type TpRunStatus = (typeof TP_RUN_STATUSES)[number];

export const TP_COST_CLASSIFICATIONS = [
  'ELIGIBLE_DIRECT',
  'ELIGIBLE_INDIRECT',
  'SHAREHOLDER_COST_EXCLUDED',
  'PASS_THROUGH_NO_MARKUP',
] as const;
export type TpCostClassification = (typeof TP_COST_CLASSIFICATIONS)[number];

export const TP_CORRIDOR_STATUSES = [
  'WITHIN_IQR',
  'WARNING_NEAR_BOUNDARY',
  'OUT_OF_RANGE_BELOW_Q1',
  'OUT_OF_RANGE_ABOVE_Q3',
  'NO_BENCHMARK',
  'NO_DATA',
] as const;
export type TpCorridorStatus = (typeof TP_CORRIDOR_STATUSES)[number];

export const TP_DOSSIER_STATUSES = ['GENERATED', 'VERIFIED', 'LOCKED'] as const;
export type TpDossierStatus = (typeof TP_DOSSIER_STATUSES)[number];

export const TP_PERIOD_KINDS = ['MONTHLY', 'QUARTERLY', 'ANNUAL', 'YEAR_END'] as const;
export type TpPeriodKind = (typeof TP_PERIOD_KINDS)[number];

export const TP_INVOICE_STATUSES = ['PENDING', 'ISSUED', 'FAILED', 'CREDITED'] as const;
export type TpInvoiceStatus = (typeof TP_INVOICE_STATUSES)[number];

export const TP_DOSSIER_SCOPES = ['RUN', 'FISCAL_YEAR'] as const;

export const TP_EXPORT_FORMATS = ['csv', 'xlsx', 'pdf', 'json'] as const;
export type TpExportFormat = (typeof TP_EXPORT_FORMATS)[number];

/** Fixed benefit test checklist the agreement drawer renders. */
export const TP_BENEFIT_CHECKS = [
  'service_actually_rendered',
  'commercial_benefit_demonstrated',
  'no_duplicate_service',
  'no_shareholder_activity',
  'cost_base_documented',
  'driver_certified',
  'arm_length_markup_documented',
] as const;

export const TP_WATERFALL_KEYS = [
  'total_raw_costs',
  'excluded_shareholder_costs',
  'passthrough_costs',
  'eligible_cost_base',
  'applied_markup_amount',
  'total_recharge_amount',
] as const;
export type TpWaterfallKey = (typeof TP_WATERFALL_KEYS)[number];

export const TP_ERROR_CODES = [
  'agreements_required',
  'mixed_drivers',
  'driver_value_missing',
  'driver_not_certified',
  'custom_key_not_100',
  'agreement_not_found',
  'agreement_not_active',
  'agreement_period_not_covered',
  'currency_mismatch',
  'shared_centers_required',
  'benefit_test_not_verified',
  'party_link_missing',
  'mirror_failed',
  'run_not_found',
  'run_empty',
  'run_not_editable',
  'run_not_simulated',
  'override_note_required',
  'invalid_classification',
  'source_not_in_run',
  'reason_required',
  'no_invoice_to_credit',
  'no_corridor',
  'no_adjustment_needed',
  'no_ledger_data',
  'global_read_only',
  'dossier_locked',
  'dossier_not_found',
  'forbidden',
  'agreement_in_use',
  'adjustment_exists',
  'invalid_export',
] as const;

export interface TpEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface TpPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface TpPage<T> extends TpEnvelope<T[], TpPageMeta> {
  meta: TpPageMeta;
}

/** RFC 7807 problem; `code` is the suffix of `tp.error.<code>`. */
export interface TpProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

export interface TpDictionary {
  service_categories: TpServiceCategory[];
  tp_methods: TpMethod[];
  allocation_drivers: TpDriver[];
  agreement_statuses: TpAgreementStatus[];
  profit_level_indicators: TpIndicator[];
  jurisdiction_axes: TpAxis[];
  run_types: TpRunType[];
  run_statuses: TpRunStatus[];
  cost_classifications: TpCostClassification[];
  corridor_statuses: TpCorridorStatus[];
  dossier_statuses: TpDossierStatus[];
  period_kinds: TpPeriodKind[];
  defaults: { corridor_buffer_pct: number; default_markup_pct: number };
  entities: {
    tenant_id: string;
    name: string;
    group_id: string | null;
    group_name: string | null;
  }[];
  cost_centers: { id: string; code: string; name: string }[];
  contacts: { id: string; name: string }[];
  currencies: string[];
  pli_by_method: Record<string, TpIndicator>;
}

export interface TpDriverValue {
  value: number | string;
  certified_by: string | null;
  certified_at: string | null;
  period?: string | null;
  source?: string | null;
}

export interface TpChecklistItem {
  key: string;
  checked: boolean;
  evidence_note?: string | null;
}

export interface TpClassificationRule {
  match: {
    cost_center_id?: string;
    nature_type?: string;
    source_type?: string;
    account_code?: string;
    keyword?: string;
  };
  classification: TpCostClassification;
}

export interface TpAgreement {
  id: string;
  group_id: string | null;
  provider_company_id: string | null;
  provider_tenant_id: string;
  provider_name: string | null;
  recipient_company_id: string | null;
  recipient_tenant_id: string;
  recipient_name: string | null;
  recipient_contact_id: string | null;
  contract_code: string;
  title: string;
  service_category: TpServiceCategory;
  tp_method: TpMethod;
  markup_percentage: string;
  allocation_driver: TpDriver;
  driver_certified_values: TpDriverValue | null;
  benefit_test_description: string | null;
  benefit_test_verified: boolean;
  benefit_test_checklist: TpChecklistItem[] | null;
  shared_cost_center_ids: string[];
  classification_rules: TpClassificationRule[] | null;
  currency: string;
  vat_rate: string;
  jurisdiction_axis: TpAxis;
  effective_from: string;
  effective_to: string | null;
  status: TpAgreementStatus;
  contract_attachment_path: string | null;
  notes: string | null;
}

export type TpAgreementPayload = Omit<
  TpAgreement,
  | 'id'
  | 'provider_name'
  | 'recipient_name'
  | 'status'
  | 'contract_attachment_path'
  | 'benefit_test_verified'
> & { group_id?: string | null };

export interface TpAgreementFilters {
  status?: TpAgreementStatus | null;
  service_category?: TpServiceCategory | null;
  recipient_tenant_id?: string | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

export interface TpBenefitTestPayload {
  verified: boolean;
  checklist: TpChecklistItem[];
  description?: string | null;
}

export interface TpBenchmark {
  id: string;
  is_global: boolean;
  service_category: TpServiceCategory;
  tp_method: TpMethod;
  profit_level_indicator: TpIndicator;
  fiscal_year: number;
  jurisdiction_axis: TpAxis;
  study_reference: string;
  sample_size: number;
  min_value: string;
  q1_value: string;
  median_value: string;
  q3_value: string;
  max_value: string;
  notes: string | null;
  is_active: boolean;
}

export type TpBenchmarkPayload = Omit<TpBenchmark, 'id' | 'is_global'>;

export interface TpBenchmarkFilters {
  fiscal_year?: number | null;
  service_category?: TpServiceCategory | null;
  profit_level_indicator?: TpIndicator | null;
  jurisdiction_axis?: TpAxis | null;
  page?: number;
  per_page?: number;
}

export interface TpRun {
  id: string;
  run_code: string;
  period_start: string;
  period_end: string;
  fiscal_year: number;
  period_kind: TpPeriodKind;
  run_type: TpRunType;
  status: TpRunStatus;
  agreement_ids: string[];
  provider_tenant_id: string;
  total_raw_costs: string;
  excluded_shareholder_costs: string;
  passthrough_costs: string;
  eligible_cost_base: string;
  applied_markup_amount: string;
  total_recharge_amount: string;
  currency: string;
  exchange_rate: string;
  notes: string | null;
  reversal_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface TpWaterfallStep {
  key: TpWaterfallKey;
  amount: string;
}

export interface TpByAgreement {
  agreement_id: string;
  contract_code: string;
  title: string;
  recipient_tenant_id: string;
  recipient_name: string | null;
  share_pct: number | string;
  markup_pct: number | string;
  excluded: string;
  passthrough: string;
  eligible: string;
  markup: string;
  recharge: string;
}

export interface TpInvoicePreview {
  agreement_id: string;
  recipient_name: string | null;
  net_amount: string;
  currency: string;
  items: { kind: 'eligible' | 'passthrough' | 'markup'; description: string; amount: string }[];
}

export interface TpCostSource {
  source_reference_id: string;
  source_description: string | null;
  posting_date: string;
  account_code: string | null;
  cost_center_id: string | null;
  classification: TpCostClassification;
  original_classification: TpCostClassification | null;
  override_note: string | null;
  raw_amount: string;
}

export interface TpRunHeader {
  period_start: string;
  period_end: string;
  period_kind: TpPeriodKind;
  currency: string;
  exchange_rate: string | number;
  total_raw_costs: string;
  excluded_shareholder_costs: string;
  passthrough_costs: string;
  eligible_cost_base: string;
  applied_markup_amount: string;
  total_recharge_amount: string;
}

export interface TpRunPreview {
  header: TpRunHeader;
  waterfall: TpWaterfallStep[];
  by_agreement: TpByAgreement[];
  invoices_preview: TpInvoicePreview[];
  cost_sources: TpCostSource[];
}

export interface TpRunInvoice {
  id: string;
  run_id: string;
  agreement_id: string;
  recipient_tenant_id: string;
  recipient_name: string | null;
  active_invoice_id: string | null;
  active_invoice_number: string | null;
  passive_invoice_id: string | null;
  transaction_link_id: string | null;
  credit_note_id: string | null;
  status: TpInvoiceStatus;
  net_amount: string;
  currency: string;
  error_message: string | null;
}

export interface TpRunDetail extends TpRun {
  by_agreement: TpByAgreement[];
  waterfall: TpWaterfallStep[];
  invoices: TpRunInvoice[];
  dossier: TpDossier | null;
  cost_sources: TpCostSource[];
}

export interface TpRunLine {
  id: string;
  agreement_id: string;
  recipient_tenant_id: string;
  cost_classification: TpCostClassification;
  original_classification: TpCostClassification | null;
  override_note: string | null;
  raw_amount: string;
  driver_share_pct: string;
  allocated_base_amount: string;
  markup_pct: string;
  markup_amount: string;
  total_line_amount: string;
  source_reference_type: string | null;
  source_reference_id: string | null;
  source_description: string | null;
  account_code: string | null;
  cost_center_id: string | null;
  posting_date: string | null;
  benefit_test_evidence: Record<string, unknown> | null;
}

export interface TpRunFilters {
  status?: TpRunStatus | null;
  fiscal_year?: number | null;
  run_type?: TpRunType | null;
  page?: number;
  per_page?: number;
}

export interface TpLineFilters {
  agreement_id?: string | null;
  cost_classification?: TpCostClassification | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

export interface TpOverride {
  source_reference_id: string;
  classification: TpCostClassification;
  note: string;
}

export interface TpRunPayload {
  period_start: string;
  period_end: string;
  period_kind: TpPeriodKind;
  agreement_ids: string[];
  exchange_rate?: number | null;
  currency?: string | null;
  overrides?: TpOverride[];
}

export interface TpReclassifyPayload {
  source_reference_id: string;
  classification: TpCostClassification;
  note: string;
}

export interface TpCorridor {
  id: string;
  study_reference: string;
  sample_size: number;
  min_value: string;
  q1_value: string;
  median_value: string;
  q3_value: string;
  max_value: string;
}

export interface TpPosition {
  revenue: string;
  eligible_cost: string;
  passthrough_cost: string;
  operating_profit: string;
  value: number | null;
  status: TpCorridorStatus;
}

export interface TpAdjustment {
  target: number | string;
  required_revenue: string;
  adjustment_amount: string;
  direction: 'TRUE_UP' | 'TRUE_DOWN' | 'NONE';
}

export interface TpIndicatorResult {
  indicator: TpIndicator;
  primary: boolean;
  corridor: TpCorridor | null;
  ytd: TpPosition;
  projected: TpPosition;
  adjustment: TpAdjustment | null;
  agreement_id?: string;
  fiscal_year?: number;
}

export interface TpMonitorEntry {
  agreement_id: string;
  contract_code: string;
  title: string;
  recipient_tenant_id: string;
  recipient_name: string | null;
  service_category: TpServiceCategory;
  tp_method: TpMethod;
  currency: string;
  primary_indicator: TpIndicator;
  alert: boolean;
  indicators: TpIndicatorResult[];
}

export interface TpMonitor {
  fiscal_year: number;
  as_of: string;
  months_elapsed: number;
  buffer_pct: number;
  entries: TpMonitorEntry[];
}

export interface TpMonitorFilters {
  fiscal_year?: number | null;
  as_of?: string | null;
  buffer_pct?: number | null;
}

export interface TpYearEndPayload {
  fiscal_year: number;
  indicator?: TpIndicator | null;
  notes?: string | null;
}

export interface TpReconciliationRow {
  agreement_id: string;
  contract_code: string;
  total_costs: string;
  excluded_shareholder: string;
  pass_through: string;
  eligible_base: string;
  markup: string;
  recharge: string;
  driver: string;
  driver_share_pct: number | string;
}

export interface TpDossier {
  id: string;
  run_id: string | null;
  run_code: string | null;
  fiscal_year: number;
  scope: 'RUN' | 'FISCAL_YEAR';
  status: TpDossierStatus;
  it_country_file: {
    entity_structure: {
      role: 'provider' | 'recipient';
      tenant_id: string;
      name: string;
      country: string | null;
      currency: string | null;
      vat_number: string | null;
    }[];
    transactions: {
      agreement_id: string;
      contract_code: string;
      title: string;
      service_category: TpServiceCategory;
      tp_method: TpMethod;
      jurisdiction_axis: TpAxis;
      markup_percentage: string;
      recharge_amount: string;
      currency: string;
    }[];
    cost_base_reconciliation: TpReconciliationRow[];
    pli_benchmarks: {
      agreement_id: string;
      contract_code: string;
      indicator: TpIndicator;
      value: number | null;
      q1: number | null;
      median: number | null;
      q3: number | null;
      status: TpCorridorStatus;
    }[];
  };
  ch_estv_dossier: {
    benefit_test: {
      agreement_id: string;
      contract_code: string;
      description: string | null;
      verified: boolean;
      checklist: TpChecklistItem[];
    }[];
    service_delivery: {
      agreement_id: string;
      contract_code: string;
      cost_entries: number;
      cost_sources: string[];
      period_start: string;
      period_end: string;
      total_costs: string;
    }[];
    duplicate_services: {
      agreement_id: string;
      contract_code: string;
      source_reference_id: string;
      other_run_code: string;
    }[];
    arm_length_defense: {
      agreement_id: string;
      contract_code: string;
      indicator: TpIndicator;
      value: number | null;
      q1: number | null;
      median: number | null;
      q3: number | null;
      status: TpCorridorStatus;
      markup_percentage: string;
    }[];
    withholding_tax_risk: {
      rate: number;
      at_risk_amount: string;
      exposure_amount: string;
      currency: string;
      reasons: string[];
    };
  };
  cost_base_reconciliation: TpReconciliationRow[] | Record<string, unknown>;
  checksum: string;
  generated_at: string;
  verified_by: string | null;
  verified_at: string | null;
  verification_note: string | null;
  locked_at: string | null;
}

export interface TpDossierFilters {
  fiscal_year?: number | null;
  status?: TpDossierStatus | null;
  page?: number;
  per_page?: number;
}

export type TpExportSection = 'all' | 'it' | 'ch' | 'schedule';

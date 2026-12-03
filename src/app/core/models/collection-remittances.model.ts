/**
 * Wire types of the collection remittances module (Mod 146: Ri.Ba. CBI, SEPA SDD, LSV+ / BDD, SBF invoice advance, factoring, mandates, credit lines,
 * unpaid returns), served under `/api/v1/collection-remittances`. Amounts and rates travel as decimal strings; dates as `YYYY-MM-DD`.
 */

export const CR_BATCH_TYPES = [
  'CBI_RIBA',
  'SEPA_SDD_PAIN_008',
  'CH_LSV_PLUS',
  'CH_POSTFINANCE_BDD',
  'INVOICE_ADVANCE_SBF',
  'FACTORING_PRO_SOLUTO',
  'FACTORING_PRO_SOLVENDO',
] as const;
export type CrBatchType = (typeof CR_BATCH_TYPES)[number];

export const CR_SCHEME_TYPES = [
  'SEPA_SDD_CORE',
  'SEPA_SDD_B2B',
  'CH_LSV_PLUS',
  'CH_POSTFINANCE_BDD',
] as const;
export type CrSchemeType = (typeof CR_SCHEME_TYPES)[number];

export const CR_SEQUENCE_TYPES = ['FRST', 'RCUR', 'OOFF', 'FNAL'] as const;
export type CrSequenceType = (typeof CR_SEQUENCE_TYPES)[number];

export const CR_MANDATE_STATUSES = [
  'DRAFT',
  'PENDING_SIGNATURE',
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
  'EXPIRED',
] as const;
export type CrMandateStatus = (typeof CR_MANDATE_STATUSES)[number];

export const CR_FACILITY_TYPES = [
  'SBF_RIBA',
  'INVOICE_ADVANCE',
  'FACTORING_PRO_SOLUTO',
  'FACTORING_PRO_SOLVENDO',
] as const;
export type CrFacilityType = (typeof CR_FACILITY_TYPES)[number];

export const CR_ACCOUNTING_MODES = [
  'AFTER_COLLECTION',
  'SUBJECT_TO_COLLECTION',
  'PRO_SOLUTO',
  'PRO_SOLVENDO',
] as const;
export type CrAccountingMode = (typeof CR_ACCOUNTING_MODES)[number];

export const CR_BATCH_STATUSES = [
  'DRAFT',
  'VALIDATED',
  'FILE_GENERATED',
  'SUBMITTED_TO_BANK',
  'PARTIALLY_SETTLED',
  'SETTLED',
  'CLOSED_WITH_UNPAIDS',
] as const;
export type CrBatchStatus = (typeof CR_BATCH_STATUSES)[number];

export const CR_ITEM_STATUSES = [
  'PENDING',
  'PRESENTED',
  'COLLECTED',
  'UNPAID_RETURNED',
  'RECALLED',
] as const;
export type CrItemStatus = (typeof CR_ITEM_STATUSES)[number];

export const CR_RETURN_TYPES = ['UNPAID_RIBA', 'SDD_R_TRANSACTION', 'CH_LSV_REJECTION'] as const;
export type CrReturnType = (typeof CR_RETURN_TYPES)[number];

export const CR_R_TRANSACTIONS = ['REJECT', 'RETURN', 'REFUND', 'REVERSAL', 'REVOCATION'] as const;
export type CrRTransaction = (typeof CR_R_TRANSACTIONS)[number];

export const CR_RISK_STATUSES = ['LOW', 'MEDIUM', 'HIGH', 'BLOCKED'] as const;
export type CrRiskStatus = (typeof CR_RISK_STATUSES)[number];

export const CR_TRAFFIC_LIGHTS = ['GREEN', 'AMBER', 'RED'] as const;
export type CrTrafficLight = (typeof CR_TRAFFIC_LIGHTS)[number];

export const CR_RETURN_FORMATS = ['cbi', 'lsv', 'camt054', 'pain002'] as const;
export type CrReturnFormat = (typeof CR_RETURN_FORMATS)[number];

export const CR_REASON_CODES = [
  'AM04',
  'MS02',
  'MS03',
  'MD01',
  'MD02',
  'MD06',
  'MD07',
  'AC01',
  'AC04',
  'AC06',
  'AG01',
  'AG02',
  'AM05',
  'BE05',
  'FF01',
  'RR01',
  'SL01',
  'SP01',
  'SP02',
  'NARR',
] as const;
export type CrReasonCode = (typeof CR_REASON_CODES)[number];

/** Codes of a receivable that cannot be remitted (`collections.validation.<code>`). */
export const CR_VALIDATION_CODES = [
  'missing_debtor_bank_coordinates',
  'missing_debtor_fiscal_id',
  'missing_active_mandate',
  'mandate_not_signed',
  'scheme_not_sepa',
  'invalid_debtor_iban',
  'invalid_qrr_reference',
  'ebill_direct_debit_active',
  'b2b_requires_business_debtor',
  'b2b_bank_mandate_not_registered',
  'mandate_single_use',
  'currency_mismatch',
] as const;

/** API error codes the UI translates (`collections.error.<code>`). */
export const CR_ERROR_CODES = [
  'generic',
  'empty_batch',
  'unsupported_batch_for_country',
  'unsupported_return_format',
  'invalid_return_file',
  'unsupported_return_file',
  'invalid_creditor_identifier',
  'mandate_incomplete',
  'unsupported_currency',
  'costs_exceed_residual',
  'pro_soluto_no_recourse',
  'fiscal_period',
  'tenant_missing',
  'bank_account_not_found',
  'invalid_accounting_mode',
  'installment_not_eligible',
  'remittance_validation_failed',
  'credit_line_not_found',
  'limit_below_utilization',
  'credit_line_missing',
  'credit_line_exceeded',
  'batch_not_found',
  'not_a_financing_batch',
  'factor_required',
  'item_not_found',
  'no_returns_found',
  'batch_not_submittable',
  'item_not_recallable',
  'file_not_found',
  'mandate_not_found',
  'mandate_not_editable',
  'mandate_not_activatable',
  'mandate_document_required',
  'mandate_not_suspendable',
  'mandate_not_revocable',
  'invalid_iban',
  'invalid_bic',
  'swiss_debtor_iban_required',
  'penalty_note_not_found',
  'penalty_note_invalid_status',
  ...CR_VALIDATION_CODES,
] as const;

// --- Envelopes ---

export interface CrEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface CrPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface CrPage<T> extends CrEnvelope<T[], CrPageMeta> {
  meta: CrPageMeta;
}

/** RFC 7807 problem the module answers with; `code` is the suffix of `collections.error.<code>`. */
export interface CrProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

// --- Dictionary ---

export interface CrReasonCodeRow {
  code: string;
  source: 'ISO' | 'CBI' | 'LSV';
  iso_equivalent: string | null;
  label_key: string;
  is_customer_fault: boolean;
  is_retryable: boolean;
}

export interface CrDictionary {
  country: string;
  batch_types: CrBatchType[];
  scheme_types: CrSchemeType[];
  sequence_types: CrSequenceType[];
  mandate_statuses: CrMandateStatus[];
  facility_types: CrFacilityType[];
  accounting_modes: CrAccountingMode[];
  batch_statuses: CrBatchStatus[];
  item_statuses: CrItemStatus[];
  return_types: CrReturnType[];
  r_transactions: CrRTransaction[];
  risk_statuses: CrRiskStatus[];
  traffic_lights: CrTrafficLight[];
  return_formats: CrReturnFormat[];
  reason_codes: CrReasonCodeRow[];
}

// --- Eligible installments and simulation ---

export interface CrEligibleFilters {
  batch_type?: CrBatchType | null;
  bank_account_id?: string | null;
  due_from?: string | null;
  due_to?: string | null;
  payment_method?: string | null;
  customer_id?: string | null;
  currency?: string | null;
  execution_date?: string | null;
}

export interface CrEligibleInstallment {
  installment_id: string;
  invoice_id: string;
  invoice_number: string;
  invoice_date: string;
  customer_id: string;
  customer_name: string | null;
  due_date: string;
  sequence: number;
  amount: string;
  open_amount: string;
  currency: string;
  payment_method: string | null;
  valid: boolean;
  errors: string[];
  mandate_id: string | null;
  mandate_reference: string | null;
}

export interface CrRemittancePayload {
  company_bank_account_id: string;
  batch_type: CrBatchType;
  accounting_mode?: CrAccountingMode | null;
  installment_ids: string[];
  remittance_date: string;
  execution_date: string;
  advance_percentage?: number | null;
  bank_credit_line_id?: string | null;
  grace_days?: number | null;
  pain008_version?: '001.02' | '001.08' | null;
  sia_code?: string | null;
  factor_name?: string | null;
  factor_iban?: string | null;
}

export interface CrCreditLineImpact {
  credit_line_id: string;
  granted: string;
  utilized_before: string;
  utilized_after: string;
  available_after: string;
  percentage_after: number;
  traffic_light: CrTrafficLight;
  exceeds: boolean;
}

export interface CrSimulation {
  accounting_mode: CrAccountingMode;
  currency: string;
  items: number;
  total_amount: string;
  advance_percentage: string;
  advance_amount: string;
  accrued_interest_estimate: string;
  commission_amount: string;
  credit_line: CrCreditLineImpact | null;
  errors: Record<string, string[]>;
  valid: boolean;
}

// --- Batches ---

export interface CrBatchItem {
  id: string;
  batch_id: string;
  installment_id: string;
  customer_id: string;
  customer_name: string | null;
  mandate_id: string | null;
  mandate_reference: string | null;
  sequence_type: CrSequenceType | null;
  amount: string;
  advance_amount: string;
  due_date: string;
  debtor_iban: string | null;
  debtor_abi: string | null;
  debtor_cab: string | null;
  qrr_reference: string | null;
  end_to_end_id: string;
  refund_window_ends_at: string | null;
  status: CrItemStatus;
  settlement_journal_entry_id: string | null;
  settled_at: string | null;
}

export type CrFileKind = 'main' | 'assifact' | 'fatturapa_cession' | 'cession_bordereau';

export interface CrBatch {
  id: string;
  company_bank_account_id: string;
  bank_name: string | null;
  bank_credit_line_id: string | null;
  batch_number: number;
  remittance_date: string;
  execution_date: string;
  batch_type: CrBatchType;
  accounting_mode: CrAccountingMode;
  status: CrBatchStatus;
  currency: string;
  total_amount: string;
  advance_percentage: string;
  advance_amount: string;
  credit_line_limit_used: string;
  accrued_interest_estimate: string;
  commission_amount: string;
  grace_days: number;
  items_count?: number;
  has_file: boolean;
  file_name: string | null;
  files: Record<CrFileKind, boolean>;
  presentation_journal_entry_id: string | null;
  items?: CrBatchItem[];
  unpaid_returns?: CrUnpaidReturn[];
  created_at: string | null;
}

export interface CrBatchFilters {
  batch_type?: CrBatchType | null;
  accounting_mode?: CrAccountingMode | null;
  status?: CrBatchStatus | null;
  bank_account_id?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  per_page?: number;
}

export interface CrSettleSummary {
  batches: number;
  items: number;
  amount: string;
}

// --- Credit lines ---

export interface CrCreditLine {
  id: string;
  company_bank_account_id: string;
  facility_type: CrFacilityType;
  granted_limit_amount: string;
  utilized_amount: string;
  available_amount: string;
  utilization_percentage: number;
  traffic_light: CrTrafficLight;
  interest_rate_percentage: string;
  commission_fee_amount: string;
  advance_percentage: string;
  currency: string;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
}

export interface CrCreditLinePayload {
  company_bank_account_id?: string;
  facility_type?: CrFacilityType;
  granted_limit_amount: number;
  interest_rate_percentage?: number | null;
  commission_fee_amount?: number | null;
  advance_percentage?: number | null;
  currency: string;
  valid_from?: string | null;
  valid_to?: string | null;
  is_active?: boolean;
}

export interface CrDashboardLine {
  id: string;
  facility_type: CrFacilityType;
  currency: string;
  granted_limit_amount: string;
  utilized_amount: string;
  available_amount: string;
  utilization_percentage: number;
  traffic_light: CrTrafficLight;
  interest_rate_percentage: string;
  advance_percentage: string;
  valid_to: string | null;
}

export interface CrDashboardBank {
  bank_account_id: string;
  bank_name: string | null;
  iban: string | null;
  currency: string | null;
  lines: CrDashboardLine[];
  worst_traffic_light: CrTrafficLight;
  active_batches: {
    id: string;
    batch_number: number;
    batch_type: CrBatchType;
    accounting_mode: CrAccountingMode;
    status: CrBatchStatus;
    total_amount: string;
    advance_amount: string;
  }[];
}

// --- Mandates ---

export interface CrMandate {
  id: string;
  customer_id: string;
  customer_name: string | null;
  company_bank_account_id: string | null;
  scheme_type: CrSchemeType;
  unique_mandate_reference: string;
  creditor_identifier: string;
  debtor_iban: string;
  debtor_bic: string | null;
  debtor_name: string;
  debtor_address: string | null;
  sequence_type: CrSequenceType;
  status: CrMandateStatus;
  signed_at: string | null;
  has_signed_document: boolean;
  revoked_at: string | null;
  revocation_reason: string | null;
  last_collection_date: string | null;
  esr_qrr_reference_prefix: string | null;
  bank_mandate_registered: boolean;
  debtor_is_business: boolean;
  ebill_direct_debit_active: boolean;
  ebill_transition_status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | null;
  is_collectable: boolean;
  created_at: string | null;
}

export interface CrMandatePayload {
  customer_id: string;
  company_bank_account_id?: string | null;
  scheme_type: CrSchemeType;
  unique_mandate_reference?: string | null;
  creditor_identifier: string;
  debtor_iban: string;
  debtor_bic?: string | null;
  debtor_name: string;
  debtor_address?: string | null;
  sequence_type?: CrSequenceType | null;
  signed_at?: string | null;
  esr_qrr_reference_prefix?: string | null;
  bank_mandate_registered?: boolean;
  debtor_is_business?: boolean;
  ebill_direct_debit_active?: boolean;
  ebill_transition_status?: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | null;
}

export interface CrMandateFilters {
  q?: string | null;
  scheme_type?: CrSchemeType | null;
  status?: CrMandateStatus | null;
  sequence_type?: CrSequenceType | null;
  customer_id?: string | null;
  page?: number;
  per_page?: number;
}

// --- Unpaid returns ---

export interface CrUnpaidReturn {
  id: string;
  remittance_batch_id: string;
  batch_number: number | null;
  remittance_item_id: string;
  original_installment_id: string;
  customer_id: string;
  customer_name: string | null;
  return_type: CrReturnType;
  r_transaction: CrRTransaction | null;
  return_reason_code_iso: string;
  return_reason_source: string;
  return_date: string;
  original_amount: string;
  bank_unpaid_charges_amount: string;
  customer_penalty_rebill_amount: string;
  reopened_installment_id: string | null;
  reopened_due_date: string | null;
  reopened_status: string | null;
  penalty_debit_note_id: string | null;
  penalty_debit_note_number: string | null;
  penalty_debit_note_status: 'DRAFT' | 'ISSUED' | 'PAID' | null;
  journal_entry_id: string | null;
  input_channel: string;
  rating: { score: number; unpaid_count: number; risk_status: CrRiskStatus } | null;
}

export interface CrUnpaidKpis {
  total_unpaid_amount: string;
  unpaid_count: number;
  bank_charges_incurred: string;
  penalties_billed: string;
  penalties_recovered: string;
  high_risk_customers: number;
}

export interface CrReasonBreakdown {
  reason_code: string;
  count: number;
  amount: string;
}

export interface CrUnpaidDashboard {
  kpis: CrUnpaidKpis;
  reasons: CrReasonBreakdown[];
  returns: CrUnpaidReturn[];
}

export interface CrUnpaidFilters {
  from?: string | null;
  to?: string | null;
  customer_id?: string | null;
  reason_code?: string | null;
  return_type?: CrReturnType | null;
  page?: number;
  per_page?: number;
}

export interface CrManualUnpaidEntry {
  /** One of the two identifies the remittance item. */
  item_id?: string;
  end_to_end_id?: string;
  reason_code: string;
  reason_source?: 'ISO' | 'CBI' | 'LSV';
  return_date?: string | null;
  bank_charges?: number | null;
  penalty_rebill?: number | null;
  r_transaction?: CrRTransaction | null;
}

export interface CrProcessUnpaidPayload {
  preview: boolean;
  format?: CrReturnFormat | null;
  file?: File | null;
  entries?: CrManualUnpaidEntry[];
  return_date?: string | null;
  default_bank_charges?: number | null;
  default_penalty_rebill?: number | null;
}

export interface CrMatchedReturn {
  end_to_end_id: string;
  remittance_item_id: string;
  batch_id: string;
  batch_number: number;
  installment_id: string;
  customer_id: string;
  amount: string;
  reason_code: string;
  reason_source: string;
  bank_charges: string;
  customer_fault: boolean;
}

export interface CrProcessResult {
  preview: boolean;
  matched: CrMatchedReturn[];
  unmatched: { end_to_end_id: string; reason: string }[];
  processed: CrUnpaidReturn[];
}

export interface CrPenaltyNote {
  id: string;
  note_number: string;
  status: 'DRAFT' | 'ISSUED' | 'PAID';
  amount: string;
  issue_date: string;
}

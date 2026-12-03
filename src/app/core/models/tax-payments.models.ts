/**
 * Tax payment compliance (Mod 165): contract of the `/api/v1/tax-payments` endpoints. Decimal amounts are JSON strings with two decimals; dates are ISO
 * strings. Every label comes from the API dictionary (`TAXPAY.*` keys): no text of this contract is translated in the frontend files.
 */

// --- Enumerations (string values of the API) ---

export const F24_MODEL_TYPES = ['ordinario', 'semplificato', 'accise'] as const;
export type F24ModelType = (typeof F24_MODEL_TYPES)[number];

export const F24_SECTIONS = ['erario', 'inps', 'regioni', 'imu_local', 'inail'] as const;
export type TaxF24Section = (typeof F24_SECTIONS)[number];

export const F24_STATUSES = ['draft', 'validated', 'exported', 'paid_reconciled'] as const;
export type TaxF24Status = (typeof F24_STATUSES)[number];

export const TRANSMISSION_CHANNELS = ['cbi_home_banking', 'ade_f24_entratel'] as const;
export type TransmissionChannel = (typeof TRANSMISSION_CHANNELS)[number];

export const F24_SOURCES = ['vat', 'withholding', 'recipients', 'payroll'] as const;
export type F24CompileSource = (typeof F24_SOURCES)[number];

export const RAVVEDIMENTO_TIERS = [
  'sprint_within_14_days',
  'breve_15_30_days',
  'intermedio_31_90_days',
  'lungo_within_1_year',
  'lunghissimo_over_1_year',
] as const;
export type RavvedimentoTier = (typeof RAVVEDIMENTO_TIERS)[number];

export const TAX_CREDIT_TYPES = [
  'vat_annual',
  'vat_quarterly',
  'income_advance',
  'research_development',
  'tax_bonus',
  'other',
] as const;
export type TaxCreditType = (typeof TAX_CREDIT_TYPES)[number];

export const SWISS_AUTHORITY_LEVELS = [
  'federal_direct_tax_ifd',
  'cantonal_and_municipal_tax',
  'estv_mwst',
  'withholding_tax_verrechnungssteuer_35',
] as const;
export type SwissAuthorityLevel = (typeof SWISS_AUTHORITY_LEVELS)[number];

export const SWISS_VAT_METHODS = [
  'effective_quarterly',
  'saldo_net_tax_rate_semi_annual',
  'not_applicable',
] as const;
export type TaxSwissVatMethod = (typeof SWISS_VAT_METHODS)[number];

export const SWISS_INSTALLMENT_STATUSES = [
  'planned',
  'billed',
  'partially_paid',
  'paid',
  'overdue',
] as const;
export type SwissInstallmentStatus = (typeof SWISS_INSTALLMENT_STATUSES)[number];

export const SWISS_CANTONS = ['TI', 'ZH', 'GE', 'VD', 'ZG', 'BS', 'BE', 'LU', 'SG', 'AG'] as const;

// --- Envelope ---

export interface TaxPaymentsPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface TaxPaymentsEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: TaxPaymentsPageMeta;
}

/** A check of the API: the text is `TAXPAY.ISSUE.<code>` of the dictionary. */
export interface TaxPaymentIssue {
  path: string;
  code: string;
  params: Record<string, string | number>;
}

// --- F24 ---

export interface TaxF24Line {
  id?: string;
  section: TaxF24Section;
  tax_code: string;
  entity_code: string | null;
  installment: string | null;
  reference_number: string | null;
  reference_year: string | null;
  debit_amount: string;
  credit_amount: string;
  source?: string;
  source_id?: string | null;
  tax_credit_id: string | null;
  ravvedimento_reference_id?: string | null;
  position?: number;
}

export interface F24SectionSubtotal {
  debit: string;
  credit: string;
}

export interface TaxF24Delegation {
  id: string;
  reference: string;
  model_type: F24ModelType;
  payment_due_date: string;
  taxpayer_fiscal_code: string;
  vat_number: string | null;
  taxpayer_name: string | null;
  sections: TaxF24Section[];
  section_subtotals: Partial<Record<TaxF24Section, F24SectionSubtotal>>;
  total_debit: string;
  total_credit_offset: string;
  final_net_balance: string;
  transmission_channel: TransmissionChannel;
  status: TaxF24Status;
  compile_sources: {
    year: number;
    period_type: string;
    period: number;
    sources: F24CompileSource[];
  } | null;
  has_pdf: boolean;
  telematic_file_name: string | null;
  telematic_file_hash: string | null;
  exported_at: string | null;
  has_quietanza: boolean;
  quietanza_protocol_number: string | null;
  quietanza_paid_on: string | null;
  bank_account_id: string | null;
  accounting_journal_entry_id: string | null;
  payment_journal_entry_id: string | null;
  lines: TaxF24Line[];
  created_at: string;
}

export interface F24Filters {
  status?: TaxF24Status;
  transmission_channel?: TransmissionChannel;
  from?: string;
  to?: string;
  per_page?: number;
  page?: number;
}

export interface TaxF24Payload {
  model_type?: F24ModelType;
  payment_due_date: string;
  taxpayer_fiscal_code?: string | null;
  vat_number?: string | null;
  taxpayer_name?: string | null;
  transmission_channel?: TransmissionChannel | null;
  bank_account_id?: string | null;
  lines: TaxF24Line[];
}

export interface F24CompilePayload {
  year: number;
  period_type: 'month' | 'quarter';
  period: number;
  sources: F24CompileSource[];
  apply_credits: boolean;
  payment_due_date?: string | null;
  model_type?: F24ModelType;
}

export interface F24CompileResult {
  f24: TaxF24Delegation;
  warnings: string[];
}

export interface F24Detail {
  f24: TaxF24Delegation;
  issues: TaxPaymentIssue[];
}

export interface TaxF24ValidationResult extends F24Detail {
  valid: boolean;
}

export interface F24QuietanzaPayload {
  protocol_number?: string | null;
  paid_on?: string | null;
  receipt?: File | null;
}

// --- Catalogue and credits ---

export interface TaxCode {
  id: string;
  code: string;
  section: TaxF24Section;
  tax_group: string;
  translation_key: string;
  requires_rateazione: boolean;
  requires_mese: boolean;
  requires_anno: boolean;
  requires_codice_ente: boolean;
  requires_matricola: boolean;
  allowed_debit: boolean;
  allowed_credit: boolean;
  penalty_tax_code: string | null;
  interest_tax_code: string | null;
  is_ravvedimento_code: boolean;
}

export interface TaxCredit {
  id: string;
  tax_code: string;
  credit_type: TaxCreditType;
  credit_year: number;
  description: string | null;
  original_amount: string;
  used_amount: string;
  residual_amount: string;
  available_from: string | null;
  expires_on: string | null;
  source: string;
}

export interface TaxCreditPayload {
  tax_code: string;
  credit_type: TaxCreditType;
  credit_year: number;
  description?: string | null;
  original_amount: string;
  available_from?: string | null;
  expires_on?: string | null;
}

export interface TaxCreditDrawer {
  credits: TaxCredit[];
  totals: { original: string; used: string; residual: string };
}

export interface LegalInterestRate {
  valid_from: string;
  valid_to: string | null;
  annual_percent: number;
  legal_reference: string;
}

// --- Ravvedimento operoso ---

export interface RavvedimentoInput {
  original_tax_code: string;
  original_tax_amount: string;
  original_due_date: string;
  planned_late_payment_date: string;
  entity_code?: string | null;
  installment?: string | null;
  reference_number?: string | null;
  reference_year?: string | null;
}

export interface RavvedimentoSegment {
  year: number;
  from: string;
  to: string;
  days: number;
  days_in_year: number;
  annual_percent: number;
  amount: string;
}

export interface RavvedimentoYear {
  year: number;
  days: number;
  amount: string;
  segments: RavvedimentoSegment[];
}

export interface RavvedimentoSimulation {
  original_tax_code: string;
  original_tax_amount: string;
  original_due_date: string;
  planned_late_payment_date: string;
  delay_days_count: number;
  regime: string;
  base_sanction_percent: number;
  ravvedimento_tier: RavvedimentoTier;
  tier_rule_code: string;
  reduced_penalty_percentage: number;
  calculated_penalty_amount: string;
  penalty_tax_code: string;
  interest_breakdown_by_year: RavvedimentoYear[];
  calculated_interest_amount: string;
  interest_tax_code: string | null;
  interest_added_to_tax: boolean;
  total_to_pay: string;
}

// --- Fiscal profile ---

export interface TaxpayerProfile {
  country: 'IT' | 'CH';
  fiscal_code: string | null;
  vat_number: string | null;
  taxpayer_name: string | null;
  canton_code: string | null;
  swiss_vat_method: TaxSwissVatMethod;
  swiss_uid: string | null;
  overdue_tax_rolls_amount: string;
  debtor_iban: string | null;
  inps_matricola: string | null;
  inps_office_code: string | null;
  inail_office_code: string | null;
  inail_position: string | null;
}

// --- Swiss installments ---

export interface SwissInstallment {
  id: string;
  installment_number: number;
  due_date: string;
  billed_amount: string;
  paid_amount: string;
  payment_date: string | null;
  status: SwissInstallmentStatus;
  qr_bill_reference: string | null;
  has_qr_bill: boolean;
  qr_bill_creditor: string | null;
  qr_bill_iban: string | null;
}

export interface SwissSchedule {
  id: string;
  tax_year: number;
  canton_code: string;
  authority_level: SwissAuthorityLevel;
  vat_method: TaxSwissVatMethod;
  ytd_profit: string;
  ytd_capital: string;
  paid_advances_total: string;
  estimated_final_tax_liability: string;
  estimated_balance_delta: string;
  compensatory_interest_rate: number;
  default_interest_rate: number;
  remunerative_interest: string;
  default_interest: string;
  calculated_interest_delta: string;
  synced_on: string | null;
  pain001_export_id: string | null;
  installments: SwissInstallment[];
}

export interface SwissScheduleDetail {
  schedule: SwissSchedule;
  issues: TaxPaymentIssue[];
}

export interface SwissScheduleFilters {
  tax_year?: number;
  authority_level?: SwissAuthorityLevel;
  canton_code?: string;
  per_page?: number;
}

export interface SwissSyncPayload {
  tax_year: number;
  authority_level: SwissAuthorityLevel;
  canton_code?: string | null;
  vat_method?: TaxSwissVatMethod | null;
  ytd_profit?: string | null;
  ytd_capital?: string | null;
  estimated_amount?: string | null;
}

export interface SwissPaymentPayload {
  installment_id: string;
  paid_amount: string;
  payment_date: string;
  qr_payload?: string | null;
}

export interface TaxPain001Export {
  id: string;
  schedule_id: string;
  message_id: string;
  schema_version: string;
  transactions_count: number;
  control_sum: string;
  installment_ids: string[];
  xml_hash: string;
  created_at: string;
}

export interface TaxPain001Payload {
  version: '03' | '09';
  installment_ids?: string[];
  execution_date?: string | null;
}

/**
 * Wire types of the bills of exchange and checks portfolio (Mod 229: cheques, pagherò, accepted drafts, payable bills, bank presentation lists, castelletto,
 * recalls, unpaid returns and protests), served under `/api/v1/bills-portfolio`. Amounts and rates travel as decimal strings; dates as `YYYY-MM-DD`.
 */

export const BP_EFFECT_TYPES = [
  'ASSEGNO_BANCARIO',
  'ASSEGNO_CIRCOLARE',
  'PAGHERO',
  'TRATTA_ACCETTATA',
  'CAMBIALE_PASSIVA',
] as const;
export type BpEffectType = (typeof BP_EFFECT_TYPES)[number];

export const BP_DIRECTIONS = ['ATTIVO', 'PASSIVO'] as const;
export type BpDirection = (typeof BP_DIRECTIONS)[number];

export const BP_STATUSES = [
  'IN_PORTAFOGLIO',
  'GIRATO_A_FORNITORE',
  'PRESENTATO_ALLO_SCONTO',
  'PRESENTATO_AL_SBF',
  'PRESENTATO_AL_DOPO_INCASSO',
  'VERSATO_IN_BANCA',
  'RINNOVATO',
  'INCASSATO',
  'PAGATO',
  'RICHIAMATO',
  'INSOLUTO',
  'PROTESTATO',
] as const;
export type BpStatus = (typeof BP_STATUSES)[number];

export const BP_LIST_TYPES = [
  'DISTINTA_SCONTO',
  'DISTINTA_SBF',
  'DISTINTA_DOPO_INCASSO',
  'DISTINTA_VERSAMENTO_ASSEGNI',
] as const;
export type BpListType = (typeof BP_LIST_TYPES)[number];

export const BP_LIST_STATUSES = ['BOZZA', 'PRESENTATA', 'ACCREDITATA', 'CHIUSA'] as const;
export type BpListStatus = (typeof BP_LIST_STATUSES)[number];

export const BP_DOSSIER_KINDS = ['RICHIAMO', 'INSOLUTO', 'PROTESTATO'] as const;
export type BpDossierKind = (typeof BP_DOSSIER_KINDS)[number];

export const BP_RECOVERY_STATUSES = [
  'APERTO',
  'RIADDEBITATO',
  'IN_RECUPERO_LEGALE',
  'CHIUSO',
] as const;
export type BpRecoveryStatus = (typeof BP_RECOVERY_STATUSES)[number];

export const BP_STAMP_STATUSES = ['REGOLARE', 'INSUFFICIENTE', 'NON_DOVUTO'] as const;
export type BpStampStatus = (typeof BP_STAMP_STATUSES)[number];

export const BP_TRAFFIC_LIGHTS = ['GREEN', 'AMBER', 'RED'] as const;
export type BpTrafficLight = (typeof BP_TRAFFIC_LIGHTS)[number];

export const BP_SCAN_SIDES = ['FRONT', 'BACK'] as const;
export type BpScanSide = (typeof BP_SCAN_SIDES)[number];

/** Posting roles of the ledger accounts of the portfolio (`portfolio.role.<role>`). */
export const BP_ACCOUNT_ROLES = [
  'bills_in_portfolio',
  'checks_on_hand',
  'bills_sbf',
  'bills_after_collection',
  'checks_deposited',
  'payable_bills',
  'sbf_advances',
  'discount_interest',
  'bank_fees',
  'deferral_cost',
  'deferral_income',
  'default_interest_income',
  'risk_discounted',
  'risk_discounted_counter',
  'risk_endorsed',
  'risk_endorsed_counter',
] as const;
export type BpAccountRole = (typeof BP_ACCOUNT_ROLES)[number];

/** API error codes the UI translates (`portfolio.error.<code>`). */
export const BP_ERROR_CODES = [
  'generic',
  'illegal_transition',
  'lifecycle_event_immutable',
  'fiscal_period',
  'unbalanced_entry',
  'unknown_account_role',
  'stamp_rule_not_found',
  'global_rule_read_only',
  'bank_account_not_found',
  'effect_not_found',
  'effect_not_editable',
  'attachment_not_found',
  'customer_required',
  'supplier_required',
  'duplicate_effect_number',
  'duplicate_allocation',
  'installment_not_open',
  'installment_customer_mismatch',
  'installment_currency_mismatch',
  'allocation_exceeds_open',
  'allocation_exceeds_effect',
  'open_item_not_found',
  'open_item_supplier_mismatch',
  'open_item_not_payable',
  'only_receivable_effects',
  'endorsement_amount_mismatch',
  'settle_through_list',
  'payment_exceeds_balance',
  'renewal_nothing_left',
  'bank_account_required',
  'ceiling_below_utilization',
  'castelletto_exceeded',
  'list_not_found',
  'list_not_draft',
  'list_not_presented',
  'credit_not_applicable',
  'value_date_not_reached',
  'nothing_to_settle',
  'effect_not_with_bank',
  'effect_not_in_portfolio',
  'effect_type_not_accepted',
  'effect_in_other_list',
  'effect_already_matured',
  'mixed_currency',
  'dossier_not_found',
  'recall_has_no_protest_costs',
  'protest_fees_require_protest',
  'recovery_transition_not_allowed',
  'nothing_to_recharge',
  'print_only_bills',
] as const;

export interface BpEnvelope<T, M = Record<string, unknown>> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface BpPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface BpPage<T> extends BpEnvelope<T[], BpPageMeta> {
  meta: BpPageMeta;
}

/** RFC 7807 problem the module answers with; `code` is the suffix of `portfolio.error.<code>`. */
export interface BpProblem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  context?: Record<string, unknown>;
  errors?: Record<string, string[]>;
}

// --- Dictionary ---

export interface BpEffectTypeInfo {
  value: BpEffectType;
  direction: BpDirection;
  is_check: boolean;
  bears_stamp_duty: boolean;
}

export interface BpListTypeInfo {
  value: BpListType;
  effect_status: BpStatus;
  uses_castelletto: boolean;
  accepts: BpEffectType[];
}

export interface BpDictionary {
  effect_types: BpEffectTypeInfo[];
  directions: BpDirection[];
  statuses: BpStatus[];
  /** Next statuses per direction and status. */
  transitions: Record<BpDirection, Record<BpStatus, BpStatus[]>>;
  list_types: BpListTypeInfo[];
  list_statuses: BpListStatus[];
  dossier_kinds: BpDossierKind[];
  recovery_statuses: BpRecoveryStatus[];
  stamp_statuses: BpStampStatus[];
  traffic_lights: BpTrafficLight[];
  stamp_country: string;
  countries: string[];
}

// --- Effects ---

export interface BpContactRef {
  id: string;
  name: string;
  vat_number: string | null;
}

export interface BpAttachment {
  id: string;
  effect_id: string;
  side: BpScanSide;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  created_at: string | null;
}

export interface BpAllocation {
  id: string;
  kind: 'COVERS_RECEIVABLE' | 'COVERS_PAYABLE' | 'ENDORSEMENT_OFFSET';
  invoice_installment_id: string | null;
  invoice_id: string | null;
  ap_open_item_id: string | null;
  amount: string;
  covered: boolean;
  reversed_at: string | null;
}

export interface BpEvent {
  id: string;
  event_type: string;
  from_status: BpStatus | null;
  to_status: BpStatus;
  amount: string | null;
  financials: Record<string, unknown> | null;
  prima_nota_id: string | null;
  bill_discount_list_id: string | null;
  protest_dossier_id: string | null;
  user_id: string | null;
  occurred_at: string;
  notes: string | null;
}

export interface BpRenewalRef {
  id: string;
  protocol_number: string;
  effect_number: string;
  amount: string;
  due_date: string;
  status: BpStatus;
}

export interface BpEffect {
  id: string;
  protocol_number: string;
  effect_type: BpEffectType;
  direction: BpDirection;
  status: BpStatus;
  /** Statuses the state machine allows next for this effect. */
  allowed_transitions: BpStatus[];
  effect_number: string;
  issue_date: string;
  due_date: string;
  amount: string;
  currency: string;
  payment_place: string | null;
  domicile_bank_name: string | null;
  abi: string | null;
  cab: string | null;
  iban: string | null;
  swiss_iid: string | null;
  bic: string | null;
  customer_id: string | null;
  supplier_id: string | null;
  customer?: BpContactRef | null;
  supplier?: BpContactRef | null;
  endorsed_to?: BpContactRef | null;
  drawer_name: string | null;
  drawee_name: string | null;
  payee_name: string | null;
  stamp_rate_per_mille: string;
  stamp_duty_expected: string;
  stamp_duty_declared: string | null;
  stamp_duty_status: BpStampStatus;
  value_days: number;
  renewed_from_effect_id: string | null;
  renewal_interest_amount: string;
  current_list_id: string | null;
  endorsed_to_supplier_id: string | null;
  endorsed_at: string | null;
  bank_account_id: string | null;
  settled_at: string | null;
  registration_journal_entry_id: string | null;
  notes: string | null;
  attachments_count?: number;
  attachments?: BpAttachment[];
  allocations?: BpAllocation[];
  events?: BpEvent[];
  dossiers?: BpDossier[];
  renewals?: BpRenewalRef[];
  created_at: string | null;
}

export interface BpEffectFilters {
  status?: string | null;
  effect_type?: BpEffectType | null;
  direction?: BpDirection | null;
  customer_id?: string | null;
  supplier_id?: string | null;
  stamp_status?: BpStampStatus | null;
  due_from?: string | null;
  due_to?: string | null;
  q?: string | null;
  page?: number;
  per_page?: number;
}

export interface BpReceivableAllocationPayload {
  invoice_installment_id: string;
  amount: number | string;
}

export interface BpPayableAllocationPayload {
  ap_open_item_id: string;
  amount: number | string;
}

export interface BpEffectPayload {
  effect_type: BpEffectType;
  effect_number: string;
  issue_date: string;
  due_date: string;
  received_on?: string | null;
  amount: number | string;
  currency?: string;
  payment_place?: string | null;
  domicile_bank_name?: string | null;
  abi?: string | null;
  cab?: string | null;
  iban?: string | null;
  swiss_iid?: string | null;
  bic?: string | null;
  customer_id?: string | null;
  supplier_id?: string | null;
  drawer_name?: string | null;
  drawee_name?: string | null;
  payee_name?: string | null;
  stamp_duty_declared?: number | string | null;
  value_days?: number;
  bank_account_id?: string | null;
  notes?: string | null;
  allocations?: (BpReceivableAllocationPayload | BpPayableAllocationPayload)[];
}

/** Details that can change while the effect is in the vault (`PUT bills-portfolio/effects/{id}`). */
export type BpEffectDetailsPayload = Partial<
  Pick<
    BpEffectPayload,
    | 'payment_place'
    | 'domicile_bank_name'
    | 'abi'
    | 'cab'
    | 'iban'
    | 'swiss_iid'
    | 'bic'
    | 'drawer_name'
    | 'drawee_name'
    | 'payee_name'
    | 'stamp_duty_declared'
    | 'value_days'
    | 'bank_account_id'
    | 'notes'
  >
>;

export interface BpStampAssessment {
  country: string;
  rate_per_mille: string;
  rounding_unit: string;
  expected: string;
  declared: string | null;
  status: BpStampStatus;
  shortfall: string;
  rule_id: string | null;
}

export interface BpStampPayload {
  effect_type: BpEffectType;
  amount: number | string;
  stamp_duty_declared?: number | string | null;
  issue_date?: string | null;
  country?: string | null;
}

export interface BpEndorsePayload {
  supplier_id: string;
  endorsed_at?: string | null;
  allocations?: BpPayableAllocationPayload[];
  notes?: string | null;
}

export interface BpSettlePayload {
  bank_account_id: string;
  settled_at?: string | null;
  notes?: string | null;
}

export interface BpRenewPayload {
  new_due_date: string;
  new_effect_number?: string | null;
  interest_rate_percentage?: number | string | null;
  deferral_days?: number | null;
  partial_payment_amount?: number | string | null;
  bank_account_id?: string | null;
  stamp_duty_declared?: number | string | null;
  renewed_at?: string | null;
  notes?: string | null;
}

export interface BpRenewalFigures {
  original_amount: string;
  charges_amount: string;
  balance_amount: string;
  partial_payment_amount: string;
  residual_amount: string;
  interest_rate_percentage: string;
  deferral_days: number;
  interest_amount: string;
  new_amount: string;
  new_due_date: string;
  stamp: BpStampAssessment;
}

export interface BpRenewResult {
  original: BpEffect;
  renewal: BpEffect;
}

export interface BpEligibleInstallment {
  installment_id: string;
  invoice_id: string;
  invoice_number: string;
  customer_id: string;
  sequence: number;
  due_date: string;
  amount: string;
  open_amount: string;
  currency: string;
}

export interface BpSupplierOpenItem {
  ap_open_item_id: string;
  supplier_id: string;
  document_number: string;
  due_date: string;
  open_amount: string;
  currency: string;
}

// --- Castelletto, lists ---

export interface BpCastelletto {
  bank_account_id: string;
  bank_name: string | null;
  iban: string | null;
  currency: string | null;
  ceiling_amount: string;
  used_amount: string;
  available_amount: string;
  utilization_percentage: number;
  traffic_light: BpTrafficLight;
}

export interface BpListItem {
  id: string;
  effect_id: string;
  protocol_number: string | null;
  effect_number: string | null;
  effect_type: BpEffectType | null;
  drawee_name: string | null;
  due_date: string;
  nominal_amount: string;
  exposure_amount: string;
  bank_days: number;
  interest_amount: string;
  commission_amount: string;
  net_amount: string;
  status: 'OPEN' | 'SETTLED' | 'RETURNED';
}

export interface BpList {
  id: string;
  batch_number: number;
  list_number: string;
  list_type: BpListType;
  status: BpListStatus;
  company_bank_account_id: string;
  bank?: { id: string; bank_name: string | null; iban: string | null } | null;
  presentation_date: string;
  value_date: string | null;
  currency: string;
  effects_count: number;
  total_nominal_amount: string;
  advance_percentage: string;
  discount_rate_percentage: string;
  value_days: number;
  average_bank_days: string;
  commission_percentage: string;
  commission_fixed_per_effect: string;
  discount_interest_amount: string;
  collection_commission_amount: string;
  bank_exposure_amount: string;
  net_proceeds_amount: string;
  credited_at: string | null;
  closed_at: string | null;
  presentation_journal_entry_id: string | null;
  settlement_journal_entry_id: string | null;
  notes: string | null;
  items?: BpListItem[];
}

export interface BpListFilters {
  list_type?: BpListType | null;
  status?: BpListStatus | null;
  bank_account_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface BpListPayload {
  list_type?: BpListType;
  company_bank_account_id: string;
  effect_ids: string[];
  presentation_date?: string | null;
  discount_rate_percentage?: number | string | null;
  advance_percentage?: number | string | null;
  value_days?: number | null;
  commission_percentage?: number | string | null;
  commission_fixed_per_effect?: number | string | null;
  notes?: string | null;
}

export interface BpQuoteRow {
  effect_id: string;
  protocol_number: string;
  effect_number: string;
  effect_type: BpEffectType;
  customer_id: string | null;
  drawee_name: string | null;
  due_date: string;
  nominal_amount: string;
  exposure_amount: string;
  bank_days: number;
  interest_amount: string;
  commission_amount: string;
  net_amount: string;
}

export interface BpQuote {
  list_type: BpListType;
  presentation_date: string;
  value_date: string | null;
  currency: string;
  terms: {
    presentation_date: string;
    discount_rate_percentage: string;
    advance_percentage: string;
    value_days: number;
    commission_percentage: string;
    commission_fixed_per_effect: string;
  };
  totals: {
    nominal: string;
    exposure: string;
    interest: string;
    commission: string;
    net: string;
    average_bank_days: string;
  };
  items: BpQuoteRow[];
  castelletto: BpCastelletto & { requested_amount: string; fits: boolean };
}

// --- Dossiers ---

export interface BpDossier {
  id: string;
  case_number: string;
  portfolio_effect_id: string;
  effect?: {
    id: string;
    protocol_number: string;
    effect_number: string;
    effect_type: BpEffectType;
    status: BpStatus;
    due_date: string;
    drawee_name: string | null;
  };
  customer_id: string | null;
  customer_name?: string | null;
  kind: BpDossierKind;
  reason_code: string | null;
  reason: string | null;
  event_date: string;
  notary_name: string | null;
  nominal_amount: string;
  bank_fees_amount: string;
  protest_fees_amount: string;
  default_interest_amount: string;
  total_recharged_amount: string;
  fees_vat_exempt: boolean;
  credit_block_applied: boolean;
  recovery_status: BpRecoveryStatus;
  journal_entry_id: string | null;
  reopened_installment_ids: string[];
  penalty_debit_note_id: string | null;
  previous_status: BpStatus | null;
  closed_at: string | null;
  notes: string | null;
}

export interface BpDossierFilters {
  kind?: BpDossierKind | null;
  recovery_status?: BpRecoveryStatus | null;
  customer_id?: string | null;
  effect_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface BpReturnPayload {
  kind: BpDossierKind;
  event_date?: string | null;
  reason_code?: string | null;
  reason?: string | null;
  notary_name?: string | null;
  bank_fees_amount?: number | string | null;
  protest_fees_amount?: number | string | null;
  default_interest_amount?: number | string | null;
  bank_account_id?: string | null;
  notes?: string | null;
}

export interface BpAccountingLine {
  account_code: string;
  account_name: string;
  debit_amount: string;
  credit_amount: string;
  description: string;
}

export interface BpAccountingPreview {
  description: string;
  date: string;
  lines: BpAccountingLine[];
  total_debit: string;
  total_credit: string;
  balanced: boolean;
}

export interface BpReturnPreview {
  kind: BpDossierKind;
  from_status: BpStatus;
  to_status: BpStatus;
  nominal_amount: string;
  bank_fees_amount: string;
  protest_fees_amount: string;
  default_interest_amount: string;
  total_recharged_amount: string;
  reopened_receivable_amount: string;
  fees_vat_exempt: boolean;
  accounting: BpAccountingPreview;
  reopened_installments: {
    installment_id: string | null;
    invoice_id: string | null;
    amount: string;
  }[];
  castelletto_released_amount: string;
  supplier_items_reopened: boolean;
  credit_block: boolean;
}

export interface BpDossierUpdatePayload {
  recovery_status?: BpRecoveryStatus;
  notary_name?: string | null;
  notes?: string | null;
}

// --- Dashboard and settings ---

export interface BpKpi {
  count: number;
  amount: string;
}

export interface BpDashboard {
  in_vault: BpKpi;
  endorsed: BpKpi;
  presented_discount_sbf: BpKpi;
  deposited_checks: BpKpi;
  maturing_30_days: BpKpi;
  dishonored_protested: BpKpi;
  payable_bills: BpKpi;
  payable_maturing_30_days: BpKpi;
  stamp_irregular: { count: number };
  castelletto: {
    ceiling_amount: string;
    used_amount: string;
    available_amount: string;
    utilization_percentage: number;
    traffic_light: BpTrafficLight;
    banks: BpCastelletto[];
  };
  cases: {
    open_cases: number;
    by_kind: Record<BpDossierKind, { count: number; amount: string; recharged: string }>;
    by_recovery_status: Record<BpRecoveryStatus, number>;
  };
}

export interface BpStampRule {
  id: string;
  country: string;
  effect_type: BpEffectType;
  rate_per_mille: string;
  rounding_unit: string;
  min_amount: string;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
  legal_reference: string | null;
  is_global: boolean;
}

export interface BpStampRulePayload {
  country: string;
  effect_type: BpEffectType;
  rate_per_mille: number | string;
  rounding_unit?: number | string | null;
  min_amount?: number | string | null;
  valid_from?: string | null;
  valid_to?: string | null;
  is_active?: boolean;
  legal_reference?: string | null;
}

export interface BpAccountDefault {
  role: BpAccountRole;
  account_code: string;
  account_name: string;
  account_type: 'asset' | 'liability' | 'expense' | 'revenue';
  normal_balance: 'debit' | 'credit';
  is_active: boolean;
  is_custom: boolean;
}

export interface BpAccountDefaultPayload {
  account_code: string;
  account_name: string;
  account_type: BpAccountDefault['account_type'];
  normal_balance: BpAccountDefault['normal_balance'];
  is_active?: boolean;
}

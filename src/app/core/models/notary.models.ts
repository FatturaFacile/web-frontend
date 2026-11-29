/** Notary offices vertical (Mod 361): contract of the `/api/v1/notary` endpoints. Amounts are decimal strings ("1234.50"). */

// --- Enumerations (string values of the API) ---

export const NT_JURISDICTIONS = ['IT', 'CH'] as const;
export type NtJurisdiction = (typeof NT_JURISDICTIONS)[number];

export const NT_CANTONS = ['TI', 'GE', 'VD', 'VS', 'NE', 'BE', 'BS', 'FR'] as const;
export type NtCanton = (typeof NT_CANTONS)[number];

export const NT_DEED_CATEGORIES = [
  'real_estate_conveyance',
  'mortgage_deed',
  'corporate_incorporation',
  'corporate_minutes',
  'share_transfer',
  'succession_will',
  'donation',
  'division',
  'protest',
] as const;
export type NtDeedCategory = (typeof NT_DEED_CATEGORIES)[number];

export const NT_DOSSIER_STATUSES = [
  'draft',
  'due_diligence',
  'ready_for_deed',
  'stipulated',
  'registered_mui',
  'transcribed',
  'archived',
] as const;
export type NtDossierStatus = (typeof NT_DOSSIER_STATUSES)[number];

export const NT_PROPERTY_SCENARIOS = [
  'prima_casa',
  'seconda_casa',
  'agricultural_land',
  'agricultural_land_other',
  'vat_sale',
  'fixed_deed',
  'fixed_deed_low',
] as const;
export type NtPropertyScenario = (typeof NT_PROPERTY_SCENARIOS)[number];

export const NT_PARTY_ROLES = [
  'buyer',
  'seller',
  'borrower',
  'bank_representative',
  'shareholder',
  'testator',
  'witness',
] as const;
export type NtPartyRole = (typeof NT_PARTY_ROLES)[number];

export const NT_MARITAL_REGIMES = ['comunione', 'separazione', 'not_applicable'] as const;
export type NtMaritalRegime = (typeof NT_MARITAL_REGIMES)[number];

export const NT_ASSET_TYPES = ['real_estate', 'company_share'] as const;
export type NtAssetType = (typeof NT_ASSET_TYPES)[number];

export const NT_CHECKLIST_ITEM_TYPES = [
  'visura_storica',
  'ispezione_ipotecaria_ventennale',
  'ape',
  'cdu',
  'payment_trace',
] as const;
export type NtChecklistItemType = (typeof NT_CHECKLIST_ITEM_TYPES)[number];

export const NT_CHECKLIST_STATUSES = ['pending', 'received', 'verified', 'not_applicable'] as const;
export type NtChecklistStatus = (typeof NT_CHECKLIST_STATUSES)[number];

export const NT_INSTRUMENT_KINDS = [
  'assegno_circolare',
  'bonifico',
  'assegno_bancario',
  'contanti',
] as const;
export type NtInstrumentKind = (typeof NT_INSTRUMENT_KINDS)[number];

export const NT_RISK_LEVELS = ['low', 'medium', 'high'] as const;
export type NtRiskLevel = (typeof NT_RISK_LEVELS)[number];

export const NT_DUE_DILIGENCE_STATUSES = [
  'pending',
  'in_progress',
  'completed',
  'enhanced_required',
] as const;
export type NtDueDiligenceStatus = (typeof NT_DUE_DILIGENCE_STATUSES)[number];

export const NT_REPERTORY_SERIES = ['atti_tra_vivi', 'ultima_volonta', 'protesti'] as const;
export type NtRepertorySeries = (typeof NT_REPERTORY_SERIES)[number];

export const NT_MUI_STATUSES = [
  'pending_generation',
  'generated',
  'transmitted',
  'registered',
  'transcribed_clean',
  'rejected',
] as const;
export type NtMuiStatus = (typeof NT_MUI_STATUSES)[number];

export const NT_ESCROW_STATUSES = ['held', 'release_authorized', 'released'] as const;
export type NtEscrowStatus = (typeof NT_ESCROW_STATUSES)[number];

export const NT_LEDGER_BUCKETS = ['tax_advance', 'price_escrow', 'interest', 'fees'] as const;
export type NtLedgerBucket = (typeof NT_LEDGER_BUCKETS)[number];

export const NT_LEDGER_MOVEMENT_TYPES = [
  'client_deposit',
  'mui_debit',
  'escrow_release',
  'interest_accrual',
  'interest_remittance',
  'fee_transfer',
] as const;
export type NtLedgerMovementType = (typeof NT_LEDGER_MOVEMENT_TYPES)[number];

export type NtLedgerAccount = 'dedicated_l147' | 'klientengeld' | 'ordinary';
export type NtBillingKind = 'quote' | 'invoice';

// --- Envelope, paging, problems ---

export interface NtPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface NtEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: NtPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause, `detail` (or `message`) is localised by the API. */
export interface NtProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
  context?: Record<string, string | number | null>;
}

// --- Dictionary ---

export interface NtCatalogs {
  jurisdictions: NtJurisdiction[];
  cantons: NtCanton[];
  deed_categories: NtDeedCategory[];
  dossier_statuses: NtDossierStatus[];
  dossier_transitions: Record<NtDossierStatus, NtDossierStatus[]>;
  property_scenarios: NtPropertyScenario[];
  party_roles: NtPartyRole[];
  marital_regimes: NtMaritalRegime[];
  asset_types: NtAssetType[];
  checklist_item_types: NtChecklistItemType[];
  checklist_statuses: NtChecklistStatus[];
  risk_levels: NtRiskLevel[];
  due_diligence_statuses: NtDueDiligenceStatus[];
  repertory_series: NtRepertorySeries[];
  mui_statuses: NtMuiStatus[];
  mui_transitions: Record<NtMuiStatus, NtMuiStatus[]>;
  escrow_statuses: NtEscrowStatus[];
  ledger_buckets: NtLedgerBucket[];
  ledger_movement_types: NtLedgerMovementType[];
  billing_document_kinds: NtBillingKind[];
  appurtenance_categories: string[];
  required_checklist_items: NtChecklistItemType[];
  vat_rates: { IT: number | string; CH: number | string };
}

export interface NtDictionary {
  locale: string;
  texts: Record<string, string>;
  catalogs: NtCatalogs;
}

// --- Simulator ---

export interface NtAppurtenance {
  category: string;
  income: number;
}

export interface NtQuotePayload {
  jurisdiction: NtJurisdiction;
  category: NtDeedCategory;
  scenario?: NtPropertyScenario | null;
  canton?: NtCanton | null;
  price: number;
  prezzo_valore?: boolean;
  cadastral_income?: number | null;
  cadastral_category?: string | null;
  appurtenances?: NtAppurtenance[];
  mortgage_amount?: number | null;
  previous_home_tax_paid?: number | null;
  acquisition_price?: number | null;
  investments?: number | null;
  holding_years?: number | null;
  client_is_withholding_agent?: boolean;
}

export interface NtQuoteLine {
  code: string;
  amount: string;
  vat_nature: string;
}

export interface NtQuote {
  jurisdiction: NtJurisdiction;
  currency: string;
  category: NtDeedCategory;
  anticipated: NtQuoteLine[];
  anticipated_total: string;
  professional: { fee: string; cassa: string; taxable: string; vat_rate: string; vat: string };
  withholding: string;
  grand_total: string;
  payable_total: string;
  details: Record<string, unknown>;
}

// --- Dossiers ---

export interface NtAml {
  risk_level: NtRiskLevel;
  score: number;
  status: NtDueDiligenceStatus;
  pep: boolean;
  high_risk_country: boolean;
  complex_structure: boolean;
  identity_verified: boolean;
  cash_amount: string;
  beneficial_owners: NtBeneficialOwner[];
  reasons: string[];
  sos_flagged: boolean;
  sos_channel: 'none' | 'uif' | 'mros';
  sos_note: string | null;
  assessed_at: string | null;
}

export interface NtBeneficialOwner {
  name: string;
  fiscal_code?: string | null;
  ownership_percentage?: number | null;
}

export interface NtRepertoryRef {
  series: NtRepertorySeries;
  year: number;
  repertory_number: number;
  collection_number: number | null;
}

export interface NtDossier {
  id: string;
  dossier_code: string;
  jurisdiction: NtJurisdiction;
  canton: NtCanton | null;
  category: NtDeedCategory;
  status: NtDossierStatus;
  property_scenario: NtPropertyScenario | null;
  stipulation_at: string | null;
  notary_name: string;
  notary_code: string;
  client_contact_id: string | null;
  client_is_withholding_agent: boolean;
  declared_value: string;
  mortgage_amount: string;
  previous_home_tax_paid: string;
  prezzo_valore: boolean;
  acquisition_price: string | null;
  investments: string | null;
  holding_years: number | null;
  notes: string | null;
  aml: NtAml;
  repertory?: NtRepertoryRef | null;
  created_at: string | null;
}

export interface NtParty {
  id?: string;
  role: NtPartyRole;
  name: string;
  fiscal_code: string | null;
  uid: string | null;
  is_company: boolean;
  civil_status: string | null;
  marital_regime: NtMaritalRegime;
  is_pep: boolean;
}

export interface NtAsset {
  id?: string;
  asset_type: NtAssetType;
  description: string | null;
  foglio: string | null;
  particella: string | null;
  subalterno: string | null;
  cadastral_category: string | null;
  cadastral_income: string | null;
  is_appurtenance: boolean;
  egrid: string | null;
  grundbuch_folio: string | null;
  zefix_uid: string | null;
  declared_price: string;
  cadastral_value?: string;
}

export interface NtChecklistItem {
  id?: string;
  item_type: NtChecklistItemType;
  status: NtChecklistStatus;
  reference: string | null;
  document_date: string | null;
  instrument_kind: NtInstrumentKind | null;
  serial_number: string | null;
  bank_name: string | null;
  amount: string | null;
  notes: string | null;
}

export interface NtMuiTaxes {
  taxable_base: string;
  registration_tax: string;
  mortgage_tax: string;
  cadastral_tax: string;
  stamp_duty: string;
  mortgage_fee: string;
  substitute_tax: string;
  first_home_credit: string;
  land_registry_fee: string;
  transfer_duty: string;
  stamp_emolument: string;
  real_estate_gain_tax: string;
  total: string;
}

export interface NtMui {
  id: string;
  dossier_id: string;
  status: NtMuiStatus;
  jurisdiction: NtJurisdiction;
  currency: string;
  taxes: NtMuiTaxes;
  has_xml: boolean;
  generated_at: string | null;
  transmitted_at: string | null;
  registration_number: string | null;
  registration_date: string | null;
  transcription_note_number: string | null;
  transcription_date: string | null;
  conservatoria: string | null;
  transcription_clean: boolean;
  cadastral_transfer_reference: string | null;
  rejection_reason: string | null;
}

export interface NtEscrow {
  id: string;
  dossier_id: string;
  amount: string;
  beneficiary: string;
  beneficiary_iban: string | null;
  status: NtEscrowStatus;
  clean_transcription_verified_at: string | null;
  released_at: string | null;
  interest_accrued: string;
}

export interface NtBillingLine {
  code: string;
  description: string;
  amount: number;
  tax_rate: number;
  vat_nature: string | null;
}

export interface NtBillingDocument {
  id: string;
  dossier_id: string;
  kind: NtBillingKind;
  channel: string;
  invoice_id: string | null;
  currency: string;
  anticipated_total: string;
  taxable_total: string;
  vat_total: string;
  withholding_total: string;
  gross_total: string;
  payable_total: string;
  lines: NtBillingLine[];
  created_at: string | null;
}

export interface NtDossierDetail extends NtDossier {
  parties: NtParty[];
  assets: NtAsset[];
  checklist: NtChecklistItem[];
  mui_submissions: NtMui[];
  escrow_deposits: NtEscrow[];
  billing_documents: NtBillingDocument[];
}

export interface NtDossierFilters {
  status?: NtDossierStatus;
  category?: NtDeedCategory;
  jurisdiction?: NtJurisdiction;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface NtDossierPayload {
  dossier_code?: string | null;
  jurisdiction: NtJurisdiction;
  canton?: NtCanton | null;
  category: NtDeedCategory;
  property_scenario?: NtPropertyScenario | null;
  notary_name: string;
  notary_code: string;
  client_contact_id?: string | null;
  client_is_withholding_agent?: boolean;
  declared_value?: number | null;
  mortgage_amount?: number | null;
  previous_home_tax_paid?: number | null;
  prezzo_valore?: boolean;
  acquisition_price?: number | null;
  investments?: number | null;
  holding_years?: number | null;
  notes?: string | null;
}

export interface NtAmlPayload {
  pep: boolean;
  high_risk_country: boolean;
  complex_structure: boolean;
  identity_verified: boolean;
  cash_amount: number;
  beneficial_owners: NtBeneficialOwner[];
  sos_flagged: boolean;
  sos_note: string | null;
}

export interface NtMuiRegisterPayload {
  registration_number: string;
  registration_date: string;
}

export interface NtMuiTranscribePayload {
  transcription_note_number: string;
  transcription_date: string;
  conservatoria?: string | null;
  clean: boolean;
  cadastral_transfer_reference?: string | null;
}

// --- Dashboard ---

export interface NtDashboard {
  kpis: {
    active_dossiers: number;
    monthly_repertory_count: number;
    dedicated_account_balance: string;
    pending_mui_filings: number;
    unreleased_escrows: number;
  };
  upcoming_stipulations: {
    dossier_id: string;
    dossier_code: string;
    category: NtDeedCategory;
    status: NtDossierStatus;
    stipulation_at: string | null;
  }[];
  alerts: {
    aml: {
      dossier_id: string;
      dossier_code: string;
      aml_status: NtDueDiligenceStatus;
      aml_risk_level: NtRiskLevel;
    }[];
    mui: {
      dossier_id: string;
      dossier_code: string;
      due_date: string;
      days_left: number;
      status: NtMuiStatus;
    }[];
  };
}

// --- Repertory and archive ---

export interface NtRepertoryEntry {
  id: string;
  dossier_id: string;
  notary_code: string;
  series: NtRepertorySeries;
  year: number;
  repertory_number: number;
  collection_number: number | null;
  entry_date: string;
  jurisdiction: NtJurisdiction;
  legal_nature: NtDeedCategory;
  parties_summary: string;
  declared_value: string;
  repertory_fee: string;
  archive_tax: string;
  cassa_contribution: string;
  cantonal_duties: string;
}

export interface NtRepertoryFilters {
  series?: NtRepertorySeries;
  year?: number;
  notary_code?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface NtSeriesSummary {
  count: number;
  first_number: number;
  last_number: number;
  declared_value: string;
  repertory_fees: string;
  archive_tax: string;
  cassa: string;
}

export interface NtArchiveReturn {
  id: string;
  notary_code: string;
  year: number;
  month: number;
  entries_count: number;
  total_declared_value: string;
  total_repertory_fees: string;
  total_archive_tax: string;
  total_cassa: string;
  series_summary: Partial<Record<NtRepertorySeries, NtSeriesSummary>>;
  generated_at: string;
}

export interface NtArchiveReturnPayload {
  notary_code: string;
  year: number;
  month: number;
}

// --- Ledger ---

export interface NtMovement {
  id: string;
  dossier_id: string;
  movement_type: NtLedgerMovementType;
  bucket: NtLedgerBucket;
  account: NtLedgerAccount;
  direction: 'in' | 'out';
  amount: string;
  value_date: string;
  bank_reference: string | null;
  counterparty: string | null;
  mui_submission_id: string | null;
  escrow_deposit_id: string | null;
  payment_group: string | null;
  notes: string | null;
}

export interface NtReconciliationDossier {
  dossier_id: string;
  dossier_code: string | null;
  client_contact_id: string | null;
  tax_received: string;
  tax_debited: string;
  tax_held: string;
  mui_due: string;
  mui_to_debit: string;
  tax_shortfall: string;
  escrow_received: string;
  escrow_released: string;
  escrow_held: string;
  interest_accrued: string;
  interest_remitted: string;
  interest_held: string;
  held_total: string;
  balanced: boolean;
}

export interface NtReconciliation {
  dossiers: NtReconciliationDossier[];
  clients: {
    client_contact_id: string | null;
    client_name: string | null;
    held_total: string;
    tax_held: string;
    escrow_held: string;
  }[];
  totals: {
    dedicated_account_balance: string;
    sum_of_dossiers: string;
    difference: string;
    reconciled: boolean;
    unreleased_escrows: number;
  };
}

export interface NtPaymentPayload {
  dossier_id: string;
  amount: number;
  tax_advance: number;
  price_escrow: number;
  fees: number;
  value_date: string;
  bank_reference?: string | null;
  counterparty?: string | null;
  escrow_beneficiary?: string | null;
  escrow_beneficiary_iban?: string | null;
}

export interface NtMuiDebitPayload {
  dossier_id: string;
  mui_submission_id: string;
  amount: number;
  value_date: string;
  bank_reference?: string | null;
}

export interface NtReleasePayload {
  value_date: string;
  bank_reference?: string | null;
}

export interface NtInterestPayload {
  dossier_id: string;
  amount: number;
  value_date: string;
  escrow_deposit_id?: string | null;
  bank_reference?: string | null;
  notes?: string | null;
}

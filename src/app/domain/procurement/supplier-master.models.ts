/**
 * Supplier master (CH/IT), qualification, ESG onboarding, certifications and vendor rating (Mod 043 / issue #339).
 * Every code list is also the source of the translation keys the feature renders (`supplier_master.*`).
 */

export const SUPPLIER_COUNTRIES = ['CH', 'IT'] as const;
export type SupplierCountry = (typeof SUPPLIER_COUNTRIES)[number];

export const MASTER_STATUSES = [
  'draft',
  'pending_review',
  'qualified',
  'suspended',
  'blacklisted',
] as const;
export type MasterStatus = (typeof MASTER_STATUSES)[number];

export const SUPPLIER_TYPES = ['goods', 'services', 'professional_withholding', 'transporter'] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];

export const ADDRESS_TYPES = ['headquarters', 'operational', 'logistics', 'billing'] as const;
export type AddressType = (typeof ADDRESS_TYPES)[number];

export const CONTACT_TYPES = [
  'commercial',
  'administrative',
  'accounting',
  'logistics',
  'quality',
] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];

export const RATING_TIERS = ['A', 'B', 'C', 'D'] as const;
export type RatingTier = (typeof RATING_TIERS)[number];

export const CERTIFICATION_STATES = [
  'valid',
  'expiring_soon',
  'expired',
  'pending_verification',
  'missing',
] as const;
export type CertificationState = (typeof CERTIFICATION_STATES)[number];

export const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const ONBOARDING_STATUSES = [
  'draft',
  'in_progress',
  'submitted',
  'approved',
  'rejected',
] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const BLOCK_ISSUE_CODES = [
  'supplier_suspended',
  'supplier_blacklisted',
  'certification_missing',
  'certification_expired',
  'certification_rejected',
  'rating_below_minimum',
] as const;
export type BlockIssueCode = (typeof BLOCK_ISSUE_CODES)[number];

export const BLOCK_MODES = ['off', 'warn', 'block'] as const;
export type BlockMode = (typeof BLOCK_MODES)[number];

export const PO_STAGES = ['create', 'approve', 'issue', 'payment'] as const;
export type PoStage = (typeof PO_STAGES)[number];

export const LOOKUP_STATUSES = [
  'ok',
  'not_found',
  'unavailable',
  'invalid_uid',
  'invalid_format',
  'invalid',
] as const;
export type LookupStatus = (typeof LOOKUP_STATUSES)[number];

export const RATING_COMPONENTS = ['otif', 'quality', 'price', 'compliance'] as const;
export type RatingComponent = (typeof RATING_COMPONENTS)[number];

export const RATING_TRIGGERS = [
  'manual',
  'batch',
  'first_view',
  'goods_receipt',
  'vendor_return',
  'invoice_matched',
  'certification_added',
  'certification_renewed',
  'certification_verified',
  'certification_removed',
  'certification_expired',
  'onboarding_decided',
] as const;

export const AVS_STATUSES = ['registered', 'not_registered', 'exempt'] as const;
export const SUVA_STATUSES = ['insured', 'not_insured', 'exempt'] as const;
export const QR_REFERENCE_TYPES = ['QRR', 'SCOR', 'NON'] as const;
export type QrReferenceType = (typeof QR_REFERENCE_TYPES)[number];
export const CH_VAT_RATES = [8.1, 2.6, 3.8, 0] as const;

export const REGIMI_FISCALI = [
  'RF01',
  'RF02',
  'RF04',
  'RF05',
  'RF06',
  'RF07',
  'RF08',
  'RF09',
  'RF10',
  'RF11',
  'RF12',
  'RF13',
  'RF14',
  'RF15',
  'RF16',
  'RF17',
  'RF18',
  'RF19',
] as const;

export const WITHHOLDING_REASON_CODES = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'G',
  'H',
  'I',
  'L',
  'L1',
  'M',
  'M1',
  'M2',
  'N',
  'O',
  'O1',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'V1',
  'V2',
  'W',
  'X',
  'Y',
  'ZO',
] as const;

export const PENSION_FUND_TYPES = [
  'TC01',
  'TC02',
  'TC03',
  'TC04',
  'TC05',
  'TC06',
  'TC07',
  'TC08',
  'TC09',
  'TC10',
  'TC11',
  'TC12',
  'TC13',
  'TC14',
  'TC15',
  'TC16',
  'TC17',
  'TC18',
  'TC19',
  'TC20',
  'TC21',
  'TC22',
] as const;

export const DOCUMENT_TYPES = [
  'durc',
  'rc_insurance',
  'visura_camerale',
  'duvri',
  'suva_attestation',
  'avs_attestation',
  'betreibungsauszug',
  'commercial_register_extract',
  'iso_9001',
  'iso_14001',
  'iso_45001',
  'custom',
] as const;

export const ESG_PILLARS = ['E', 'S', 'G', 'C'] as const;
export type EsgPillar = (typeof ESG_PILLARS)[number];

export const ESG_QUESTION_TYPES = [
  'boolean',
  'single_choice',
  'multiple_choice',
  'numeric',
  'file',
] as const;
export type EsgQuestionType = (typeof ESG_QUESTION_TYPES)[number];

export const ESG_QUESTION_CODES = [
  'e_iso14001',
  'e_energy_policy',
  'e_waste_recycling_rate',
  'e_carbon_reporting',
  's_code_of_conduct',
  's_iso45001',
  's_accident_rate',
  's_fair_wages',
  's_forced_labour_policy',
  'g_anti_corruption',
  'g_data_protection',
  'g_ownership_transparency',
  'g_whistleblowing',
  'c_tax_compliance',
  'c_social_security',
  'c_insurance',
  'c_financial_stability',
  'c_subcontractor_vetting',
] as const;

export const ESG_OPTION_VALUES = [
  'none',
  'partial',
  'full',
  'opaque',
  'known_owners',
  'public_register',
  'unstable',
  'stable',
  'strong',
  'audit',
  'contract_clauses',
  'certifications',
] as const;

/** Decimals the API may send as strings. */
export type Decimal = number | string;

export interface DataEnvelope<T> {
  data: T;
}

export interface RegistryPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export type RegistrySortField =
  | 'company_name'
  | 'supplier_code'
  | 'rating_score'
  | 'qualification_status'
  | 'created_at';

export interface RegistryFilters {
  country?: SupplierCountry;
  qualification_status?: MasterStatus;
  rating_tier?: RatingTier;
  certification?: 'expiring' | 'expired';
  po_blocked?: boolean;
  search?: string;
}

export interface RegistryQuery extends RegistryFilters {
  sort?: RegistrySortField;
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface RegistryRow {
  id: string;
  supplier_code: string;
  company_name: string;
  trade_name: string | null;
  country_code: SupplierCountry | null;
  supplier_type: SupplierType | null;
  currency: string;
  vat_number: string | null;
  uid_number: string | null;
  partita_iva: string | null;
  codice_fiscale: string | null;
  iban: string | null;
  is_qr_iban: boolean;
  qualification_status: string;
  master_status: MasterStatus;
  rating_score: number | null;
  rating_tier: RatingTier | null;
  expired_certifications: number;
  expiring_certifications: number;
  po_blocked: boolean;
  po_block_reasons: string[];
}

export interface RegistryPage {
  data: RegistryRow[];
  meta: RegistryPageMeta;
}

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface SupplierProfileData {
  country_code: SupplierCountry;
  legal_name: string | null;
  trade_name: string | null;
  supplier_type: SupplierType | null;
  default_payment_method: string | null;
  minimum_order_value: Decimal | null;
  lead_time_days: number | null;
  framework_contract_id: string | null;
  price_list_id: string | null;
  uid_number: string | null;
  uid_vat_suffix: string | null;
  ch_vat_liable: boolean | null;
  ch_vat_rate: Decimal | null;
  avs_status: string | null;
  suva_number: string | null;
  suva_status: string | null;
  legal_form: string | null;
  legal_seat: string | null;
  iban: string | null;
  is_qr_iban: boolean | null;
  qr_reference_type: QrReferenceType | null;
  bic: string | null;
  clearing_number: string | null;
  partita_iva: string | null;
  codice_fiscale: string | null;
  sdi_code: string | null;
  pec_email: string | null;
  regime_fiscale: string | null;
  split_payment: boolean | null;
  withholding_enabled: boolean | null;
  withholding_rate: Decimal | null;
  withholding_taxable_base_percent: Decimal | null;
  withholding_reason_code: string | null;
  pension_fund_enabled: boolean | null;
  pension_fund_type: string | null;
  pension_fund_rate: Decimal | null;
  virtual_stamp_duty: boolean | null;
  zefix_verified_at: string | null;
  vies_verified_at: string | null;
}

export interface SupplierAddress {
  id?: string;
  address_type: AddressType;
  street: string;
  postal_code: string;
  city: string;
  province: string | null;
  country_code: string;
  is_primary: boolean;
}

export interface SupplierContact {
  id?: string;
  contact_type: ContactType;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  is_primary: boolean;
}

export interface SupplierProfile {
  supplier_id: string;
  supplier_code: string;
  company_name: string;
  currency: string;
  payment_terms_code: string | null;
  incoterms: string | null;
  vat_number: string | null;
  fiscal_code: string | null;
  qualification_status: string;
  master_status: MasterStatus;
  qualification_review_date: string | null;
  rating_score: number | null;
  rating_tier: RatingTier | null;
  profile: SupplierProfileData | null;
  addresses: SupplierAddress[];
  contacts: SupplierContact[];
}

/** Body of `PUT suppliers/{id}/profile` (`UpdateSupplierProfileRequest`); optional keys are left unchanged. */
export interface SupplierProfileInput {
  country_code: SupplierCountry;
  legal_name: string;
  trade_name?: string | null;
  supplier_type: SupplierType;
  qualification_status?: MasterStatus;
  qualification_review_date?: string | null;
  qualification_notes?: string | null;
  currency?: string;
  payment_terms_code?: string | null;
  incoterms?: string | null;
  default_payment_method?: string | null;
  minimum_order_value?: number | null;
  lead_time_days?: number | null;
  uid_number?: string | null;
  ch_vat_liable?: boolean;
  ch_vat_rate?: number | null;
  avs_status?: string | null;
  suva_number?: string | null;
  suva_status?: string | null;
  legal_form?: string | null;
  legal_seat?: string | null;
  iban?: string | null;
  qr_reference_type?: QrReferenceType | null;
  bic?: string | null;
  clearing_number?: string | null;
  partita_iva?: string | null;
  codice_fiscale?: string | null;
  sdi_code?: string | null;
  pec_email?: string | null;
  regime_fiscale?: string | null;
  split_payment?: boolean;
  withholding_enabled?: boolean;
  withholding_rate?: number | null;
  withholding_taxable_base_percent?: number | null;
  withholding_reason_code?: string | null;
  pension_fund_enabled?: boolean;
  pension_fund_type?: string | null;
  pension_fund_rate?: number | null;
  virtual_stamp_duty?: boolean;
  addresses?: SupplierAddress[];
  contacts?: SupplierContact[];
}

export type IdentifierType = 'uid' | 'iban' | 'partita_iva' | 'codice_fiscale' | 'sdi_code';

export interface IdentifierCheck {
  type: IdentifierType;
  valid: boolean;
  normalized?: string;
  vat_suffix?: string | null;
  country_code?: string;
  is_qr_iban?: boolean;
  clearing_number?: string | null;
  is_company?: boolean;
  message_key: string | null;
}

export interface ZefixCompany {
  name: string;
  uid: string;
  legal_seat: string | null;
  legal_form: string | null;
  active: boolean;
}

export interface ZefixResult {
  status: LookupStatus;
  formal_valid: boolean | null;
  company: ZefixCompany | null;
  candidates: ZefixCompany[];
  source: string;
}

export interface ViesResult {
  status: LookupStatus;
  formal_valid: boolean | null;
  valid: boolean | null;
  name: string | null;
  address: string | null;
  country_code: string;
  vat_number: string;
  checked_at: string | null;
  source: string;
}

export interface Certification {
  id: string;
  supplier_id: string;
  document_type: string;
  certificate_number: string | null;
  issuing_authority: string | null;
  country_code: string | null;
  issued_at: string | null;
  expires_at: string | null;
  days_left: number | null;
  is_mandatory: boolean;
  is_blocking: boolean;
  verification_status: VerificationStatus | null;
  verified_at: string | null;
  attachment_id: string | null;
  notes: string | null;
  state: CertificationState;
}

export interface CertificationMatrixRow {
  document_type: string;
  required: boolean;
  document_id: string | null;
  state: CertificationState;
  certificate_number: string | null;
  expires_at: string | null;
  days_left: number | null;
  is_blocking: boolean;
  verification_status: VerificationStatus | null;
}

export interface BlockingIssue {
  code: BlockIssueCode;
  document_type?: string;
}

export interface CertificationsResult {
  data: Certification[];
  matrix: CertificationMatrixRow[];
  blocking_issues: BlockingIssue[];
  country_code: SupplierCountry | null;
}

/** Body of `POST suppliers/{id}/certifications` and `PUT certifications/{id}`. */
export interface CertificationInput {
  document_type?: string;
  certificate_number?: string | null;
  issuing_authority?: string | null;
  country_code?: string | null;
  issued_at?: string | null;
  expires_at?: string | null;
  is_mandatory?: boolean;
  is_blocking?: boolean;
  attachment_id?: string | null;
  notes?: string | null;
}

export interface CertificationTypeCatalog {
  required: string[];
  optional: string[];
}

export type CertificationCatalog = Record<string, CertificationTypeCatalog>;

export interface EsgNumericRules {
  min: number;
  max: number;
  higher_is_better: boolean;
}

export interface EsgOption {
  value: string;
  score: number;
}

export type EsgAnswerValue = string | number | boolean;

export interface EsgAnswer {
  value: EsgAnswerValue[] | null;
  evidence_attachment_id: string | null;
  score: number | null;
}

export interface EsgQuestion {
  id: string;
  code: string;
  pillar: EsgPillar;
  question_type: EsgQuestionType;
  weight: number;
  is_required: boolean;
  requires_evidence: boolean;
  options: EsgOption[] | null;
  numeric_rules: EsgNumericRules | null;
  label_key: string;
  answer: EsgAnswer | null;
}

export interface OnboardingChecklist {
  documents_collected?: boolean;
  questionnaire_completed?: boolean;
  required_answered?: number;
  required_total?: number;
  compliance_review?: boolean;
}

export interface OnboardingSignoff {
  decision: string;
  decided_by: string;
  decided_at: string;
  ip: string | null;
  user_agent: string | null;
  overall_score: number | null;
  digest: string;
}

export interface Onboarding {
  id: string;
  supplier_id: string;
  status: OnboardingStatus;
  questionnaire: { id: string; code: string; version: number; title_key: string };
  checklist: OnboardingChecklist | null;
  pillar_scores: Partial<Record<EsgPillar, number | null>> | null;
  overall_score: number | null;
  submitted_at: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  signoff: OnboardingSignoff | null;
  questions: EsgQuestion[];
}

export interface AnswerInput {
  question_id: string;
  value: EsgAnswerValue | EsgAnswerValue[] | null;
  evidence_attachment_id?: string | null;
}

export type RatingComponents = Record<RatingComponent, number | null>;
export type RatingWeights = Record<RatingComponent, number>;

export interface RatingSample {
  receipt_lines?: number;
  invoice_match_lines?: number;
}

export interface PoEvaluationIssue {
  code: BlockIssueCode;
  document_type?: string;
  severity: 'warn' | 'block';
}

export interface PoEvaluation {
  supplier_id: string;
  stage: PoStage;
  mode: BlockMode;
  eligible: boolean;
  issues: PoEvaluationIssue[];
  override: { id: string; reason: string; valid_until: string | null } | null;
  rating: { score: number | null; tier: RatingTier | null };
}

export type PoEligibility = Record<PoStage, PoEvaluation>;

export interface RatingCurrent {
  rated: boolean;
  id?: string;
  calculated_at?: string;
  trigger?: string;
  score?: number;
  tier?: RatingTier;
  components: RatingComponents;
  weights: RatingWeights | null;
  sample: RatingSample | null;
  eligibility: PoEvaluation;
}

export interface RatingSnapshot {
  id: string;
  calculated_at: string;
  trigger: string;
  score: number;
  tier: RatingTier;
  components: RatingComponents;
  weights: RatingWeights | null;
  sample: RatingSample | null;
}

export interface RatingRecalculation {
  score: number | null;
  tier: RatingTier | null;
  components: RatingComponents;
  weights: RatingWeights;
  sample: RatingSample;
}

export interface PoOverride {
  id: string;
  supplier_id: string;
  actions: PoStage[];
  reason: string;
  valid_until: string | null;
  granted_by: string | null;
  granted_at: string | null;
  revoked_at: string | null;
  active: boolean;
}

export interface OverrideInput {
  actions: PoStage[];
  reason: string;
  valid_until?: string | null;
}

export interface RatingSettings {
  weight_otif: number;
  weight_quality: number;
  weight_price: number;
  weight_compliance: number;
  minimum_score: number;
  tier_a_threshold: number;
  tier_b_threshold: number;
  tier_c_threshold: number;
  block_mode_create: BlockMode;
  block_mode_approve: BlockMode;
  block_mode_issue: BlockMode;
  block_mode_payment: BlockMode;
  block_on_certifications: boolean;
  block_on_rating: boolean;
  block_on_status: boolean;
  alert_days: number[];
  otif_tolerance_days: number;
  otif_tolerance_percent: number;
  evaluation_months: number;
}

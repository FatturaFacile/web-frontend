/** Master Data Management (Mod 145): contract of `/api/v1/mdm` (official registry lookup, duplicate detection, partner merge, deduplication queue). */

// --- Enumerations (string values of the API) ---

export const MDM_REGISTRY_SCOPES = ['auto', 'ch', 'it', 'eu'] as const;
export type MdmRegistryScope = (typeof MDM_REGISTRY_SCOPES)[number];

export const MDM_REGISTRY_SOURCES = [
  'SwissZefixUidBfs',
  'ItalianBusinessRegisterCciaa',
  'EuViesVat',
] as const;
export type MdmRegistrySource = (typeof MDM_REGISTRY_SOURCES)[number];

export const MDM_LEGAL_FORMS = [
  'SA_AG',
  'Sagl_GmbH',
  'SRL',
  'SPA',
  'DittaIndividuale',
  'Other',
] as const;
export type MdmLegalForm = (typeof MDM_LEGAL_FORMS)[number];

export const MDM_VAT_STATUSES = ['Active', 'Inactive', 'Liquidation', 'Ceased', 'Unknown'] as const;
export type MdmVatStatus = (typeof MDM_VAT_STATUSES)[number];

export const MDM_MATCH_REASONS = [
  'ExactVatMatch',
  'ExactTaxCodeMatch',
  'FuzzyNameTrigram',
  'PhoneticMatch',
  'SameIban',
  'SamePhoneOrDomain',
] as const;
export type MdmMatchReason = (typeof MDM_MATCH_REASONS)[number];

export const MDM_RESOLUTION_ACTIONS = ['Pending', 'Merge', 'KeepBoth', 'Discard'] as const;
export type MdmResolutionAction = (typeof MDM_RESOLUTION_ACTIONS)[number];

export const MDM_CANDIDATE_SOURCES = ['batch_scan', 'pre_save'] as const;
export type MdmCandidateSource = (typeof MDM_CANDIDATE_SOURCES)[number];

export type MdmQueryType = 'swiss_uid' | 'vat' | 'tax_code' | 'company_name';

// --- Envelope ---

export interface MdmPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface MdmEnvelope<T, M = MdmPageMeta> {
  success: boolean;
  message: string;
  data: T;
  meta?: M;
}

export interface MdmPage<T> {
  items: T[];
  meta: MdmPageMeta | null;
}

// --- Registry lookup ---

export interface MdmRegisteredAddress {
  street: string | null;
  house_number: string | null;
  postal_code: string | null;
  city: string | null;
  region: string | null;
  country_iso: string | null;
}

/** One company as certified by an official registry. */
export interface MdmRegistryResult {
  registry_source: MdmRegistrySource;
  legal_name: string;
  uid_che_number: string | null;
  italian_vat_number: string | null;
  eu_vat_number: string | null;
  tax_code_codice_fiscale: string | null;
  rea_number_and_province: string | null;
  share_capital: string | null;
  legal_form: MdmLegalForm;
  vat_active_status: MdmVatStatus;
  sdi_recipient_code: string | null;
  pec_address: string | null;
  registered_address: MdmRegisteredAddress;
  relevance: number;
}

export interface MdmRegistryWarning {
  registry: string;
  reason: 'unavailable' | 'circuit_open';
}

export interface MdmRegistryLookupMeta {
  query_type: MdmQueryType;
  normalized_term: string;
  from_cache: boolean;
  warnings: MdmRegistryWarning[];
}

export interface MdmRegistryLookup {
  results: MdmRegistryResult[];
  meta: MdmRegistryLookupMeta;
}

export interface MdmRegistryLookupParams {
  q: string;
  scope?: MdmRegistryScope;
  country?: string | null;
  canton?: string | null;
  limit?: number;
}

// --- Duplicate detection ---

/** The fields of a partner the MDM screens show. */
export interface MdmPartnerSummary {
  id: string;
  type: string;
  display_name: string;
  company_name: string | null;
  first_name: string | null;
  last_name: string | null;
  country: string | null;
  vat_number: string | null;
  uid_number: string | null;
  fiscal_code: string | null;
  email: string | null;
  phone: string | null;
  registry_last_verified_at: string | null;
}

/** The key fields of the partner about to be saved. */
export interface MdmDetectPayload {
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  vat_number?: string | null;
  uid_number?: string | null;
  fiscal_code?: string | null;
  iban?: string | null;
  email?: string | null;
  phone?: string | null;
  type?: string | null;
  country?: string | null;
  exclude_partner_id?: string | null;
  persist?: boolean;
}

export interface MdmDuplicateMatch {
  partner: MdmPartnerSummary;
  similarity_score_percentage: number;
  match_reasons: MdmMatchReason[];
  name_similarity: number;
  candidate_id: string | null;
}

// --- Merge ---

export type MdmFieldValue = string | number | boolean | null;

export interface MdmLinkedDocuments {
  invoices: number;
  orders: number;
  ledger_entries: number;
  other: number;
  contacts: number;
  addresses: number;
}

/** One partner of the merge wizard: summary, every mergeable field (IBANs masked) and the documents a merge would move. */
export interface MdmMergePreviewPartner {
  partner: MdmPartnerSummary;
  fields: Record<string, MdmFieldValue>;
  linked_documents: MdmLinkedDocuments;
  references: Record<string, number>;
}

export interface MdmMergePayload {
  survivor_partner_id: string;
  absorbed_partner_ids: string[];
  /** field => id of the partner (survivor or absorbed) whose value the survivor keeps. */
  field_resolutions: Record<string, string>;
}

export type MdmFieldWinner = 'survivor' | 'absorbed' | 'filled';

export interface MdmFieldResolution {
  winner: MdmFieldWinner;
  source_partner_id: string;
  previous_value: MdmFieldValue;
  new_value: MdmFieldValue;
}

export interface MdmRelationsSummary {
  repointed: Record<string, number>;
  retained: Record<string, number>;
  other: number;
}

export interface MdmMergeAudit {
  id: string;
  survivor_partner_id: string;
  absorbed_partner_id: string;
  survivor_partner: MdmPartnerSummary | null;
  absorbed_partner: MdmPartnerSummary | null;
  absorbed_partner_snapshot: Record<string, MdmFieldValue>;
  field_resolution_map: Record<string, MdmFieldResolution>;
  reassigned_invoices_count: number;
  reassigned_orders_count: number;
  reassigned_ledger_entries_count: number;
  reassigned_relations_summary: MdmRelationsSummary;
  executed_by_user_id: string | null;
  created_at: string | null;
}

export interface MdmMergeAuditFilters {
  survivor_partner_id?: string | null;
  absorbed_partner_id?: string | null;
  page?: number;
  per_page?: number;
}

// --- Deduplication queue ---

export interface MdmCandidate {
  id: string;
  existing_partner_id: string;
  other_partner_id: string | null;
  existing_partner: MdmPartnerSummary | null;
  other_partner: MdmPartnerSummary | null;
  incoming_partner_payload: Record<string, MdmFieldValue>;
  similarity_score_percentage: number;
  match_reasons: MdmMatchReason[];
  source: MdmCandidateSource;
  resolution_action: MdmResolutionAction;
  resolved_by_user_id: string | null;
  resolved_at: string | null;
  created_at: string | null;
}

export interface MdmCandidateFilters {
  resolution_action?: MdmResolutionAction | null;
  source?: MdmCandidateSource | null;
  min_score?: number | null;
  partner_id?: string | null;
  page?: number;
  per_page?: number;
}

export interface MdmResolvePayload {
  action: Exclude<MdmResolutionAction, 'Pending'>;
  survivor_partner_id?: string | null;
  field_resolutions?: Record<string, string>;
}

export interface MdmBatchPayload {
  enrich?: boolean;
  scan_duplicates?: boolean;
}

export interface MdmBatchResult {
  enrich: boolean;
  scan_duplicates: boolean;
}

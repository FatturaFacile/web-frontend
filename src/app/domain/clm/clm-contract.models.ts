export type ClmCounterpartyType = 'Customer' | 'Vendor' | 'Landlord' | 'Insurer' | 'Partner';

export type ClmContractCategory =
  | 'SalesMsa'
  | 'SaaSSubscription'
  | 'SupplierFramework'
  | 'FacilityLease'
  | 'Insurance'
  | 'Maintenance';

export type ClmRenewalType = 'FixedTerm' | 'AutoRenewEvergreen' | 'Perpetual';

export type ClmIndexationRule = 'None' | 'CH_LIK' | 'IT_ISTAT_FOI';

export type ClmContractStatus =
  | 'Draft'
  | 'InNegotiation'
  | 'PendingSignature'
  | 'Active'
  | 'NoticeGiven'
  | 'Expired'
  | 'Terminated';

export type ClmGoverningLaw = 'CH_OR' | 'IT_CC' | 'OTHER';

export type ClmClauseCategory =
  | 'PaymentTerms'
  | 'AutoRenewal'
  | 'LiabilityCap'
  | 'Jurisdiction'
  | 'SLA'
  | 'Indexation'
  | 'Confidentiality'
  | 'Termination'
  | 'Other';

export type ClmObligationType =
  | 'Deliverable'
  | 'InsuranceCertificateRenewal'
  | 'PriceReview'
  | 'AuditRight'
  | 'MinimumVolumeCommitment';

export type ClmObligationStatus = 'Pending' | 'InProgress' | 'Completed' | 'Overdue' | 'Waived';

export type ClmLinkedModuleCode =
  | 'MOD_039_SUBSCRIPTION'
  | 'MOD_049_BLANKET_PO'
  | 'MOD_015_VENDOR_BILL'
  | 'MOD_022_ACCRUAL';

export type ClmRadarBucket = 'critical_30' | 'warning_60' | 'watch_90' | 'overdue_or_auto_renewed';

export type ClmCancellationUrgency = 'overdue' | 'critical' | 'warning' | 'watch' | 'safe' | 'none';

export interface ClmContractClause {
  id: string;
  contract_id: string;
  clause_template_id: string | null;
  clause_code: string;
  category: ClmClauseCategory;
  title: string;
  body: string;
  is_onerous_art_1341: boolean;
  is_custom_override: boolean;
  clause_version: number;
  sort_order: number;
  art_1341_acknowledged_at: string | null;
  art_1341_acknowledged_by: string | null;
}

export interface ClmClauseTemplate {
  id: string;
  tenant_id: string | null;
  is_global: boolean;
  code: string;
  category: ClmClauseCategory;
  title: string;
  title_translations: Record<string, string> | null;
  body: string;
  body_translations: Record<string, string> | null;
  is_onerous_art_1341: boolean;
  governing_law: ClmGoverningLaw;
  version: number;
  is_active: boolean;
  sort_order: number;
}

export interface ClmContractObligation {
  id: string;
  contract_id: string;
  contract_number?: string | null;
  contract_title?: string | null;
  title: string;
  description: string | null;
  obligation_type: ClmObligationType;
  owner_user_id: string | null;
  owner_name?: string | null;
  due_date: string;
  recurrence_rule: string | null;
  status: ClmObligationStatus;
  completed_at: string | null;
  completed_by_user_id: string | null;
  evidence_document_id: string | null;
  completion_notes: string | null;
  parent_obligation_id: string | null;
}

export interface ClmContractVersion {
  id: string;
  contract_id: string;
  version_number: number;
  change_summary: string;
  diff_payload: Record<string, unknown> | null;
  snapshot_payload: Record<string, unknown> | null;
  document_file_id: string | null;
  content_hash: string;
  created_by: string | null;
  created_at: string | null;
}

export interface ClmLinkedRecord {
  id: string;
  contract_id: string;
  module_code: ClmLinkedModuleCode;
  linked_entity_type: string;
  linked_entity_id: string;
  external_reference: string | null;
  committed_amount: string;
  consumed_amount: string;
  currency: string;
  sync_indexation: boolean;
  last_synced_at: string | null;
}

export interface ClmOnerousClauseSummary {
  id: string;
  code: string;
  title: string;
}

export interface ClmSignatureWorkflow {
  id: string;
  contract_id: string;
  contract_version_id: string | null;
  envelope_id: string | null;
  governing_law: ClmGoverningLaw;
  jurisdiction: string;
  requires_double_signature_art_1341: boolean;
  onerous_clause_ids: string[];
  onerous_clause_summary: ClmOnerousClauseSummary[];
  status: string;
  signer_name: string;
  signer_email: string;
  primary_signature_signed_at: string | null;
  primary_signature_hash: string | null;
  double_signature_signed_at: string | null;
  double_signature_hash: string | null;
  double_signature_acknowledgment_text: string | null;
  sent_at: string | null;
  completed_at: string | null;
}

export interface ClmContractAgreement {
  id: string;
  tenant_id: string | null;
  legal_entity_id: string | null;
  contract_number: string;
  title: string;
  description: string | null;
  counterparty_type: ClmCounterpartyType;
  counterparty_id: string | null;
  counterparty_name: string | null;
  category: ClmContractCategory;
  effective_date: string;
  initial_end_date: string | null;
  renewal_type: ClmRenewalType;
  renewal_term_months: number | null;
  termination_notice_days: number;
  last_valid_cancellation_date: string | null;
  days_until_cancellation_deadline: number | null;
  radar_bucket: string | null;
  total_contract_value: string;
  consumed_contract_value: string;
  remaining_value: string;
  burn_down_percentage: number;
  currency: string;
  indexation_rule: ClmIndexationRule;
  indexation_percentage: string | null;
  last_indexed_at: string | null;
  next_indexation_date: string | null;
  status: ClmContractStatus;
  requires_double_signature_art_1341: boolean;
  governing_law: ClmGoverningLaw;
  owner_user_id: string | null;
  owner_name?: string | null;
  dms_document_id: string | null;
  signature_envelope_id: string | null;
  primary_signed_at: string | null;
  double_signature_art_1341_signed_at: string | null;
  notice_sent_date: string | null;
  notice_method: string | null;
  notice_protocol_reference: string | null;
  notice_attachment_id: string | null;
  notice_is_late: boolean;
  current_version_number: number;
  obligations_count?: number;
  clauses_count?: number;
  linked_records_count?: number;
  clauses?: ClmContractClause[];
  obligations?: ClmContractObligation[];
  versions?: ClmContractVersion[];
  linked_records?: ClmLinkedRecord[];
  signature_workflows?: ClmSignatureWorkflow[];
  created_at: string | null;
  updated_at: string | null;
}

export interface ClmFinancialModuleSummary {
  count: number;
  committed: string;
  consumed: string;
}

export interface ClmFinancialSummary {
  total_contract_value: string;
  consumed_contract_value: string;
  remaining_value: string;
  burn_down_percentage: number;
  currency: string;
  by_module: Record<string, ClmFinancialModuleSummary>;
}

export interface ClmContractDetailPayload {
  contract: ClmContractAgreement;
  days_until_cancellation_deadline: number | null;
  radar_bucket: string | null;
  financial_summary: ClmFinancialSummary;
}

export interface ClmRadarContractItem {
  id: string;
  contract_number: string;
  title: string;
  counterparty_type: ClmCounterpartyType;
  counterparty_name: string | null;
  category: ClmContractCategory;
  renewal_type: ClmRenewalType;
  last_valid_cancellation_date: string;
  days_remaining: number;
  total_contract_value: string;
  currency: string;
}

export interface ClmRadarBucketSummary {
  count: number;
  total_value: string;
  contracts: ClmRadarContractItem[];
}

export interface ClmCancellationRadarPayload {
  as_of: string;
  overdue_obligations_count: number;
  buckets: Record<ClmRadarBucket, ClmRadarBucketSummary>;
}

export interface ClmContractFilters {
  status?: ClmContractStatus | '';
  category?: ClmContractCategory | '';
  counterparty_type?: ClmCounterpartyType | '';
  indexation_rule?: ClmIndexationRule | '';
  radar_bucket?: ClmRadarBucket | '';
  search?: string;
  page?: number;
  per_page?: number;
}

export interface ClmDraftContractRequest {
  contract_number?: string | null;
  title: string;
  description?: string | null;
  counterparty_type: ClmCounterpartyType;
  counterparty_name?: string | null;
  category: ClmContractCategory;
  effective_date: string;
  initial_end_date?: string | null;
  renewal_type: ClmRenewalType;
  renewal_term_months?: number | null;
  termination_notice_days: number;
  total_contract_value: string;
  currency: string;
  indexation_rule: ClmIndexationRule;
  indexation_percentage?: string | null;
  governing_law: ClmGoverningLaw;
  requires_double_signature_art_1341?: boolean;
  clause_template_ids?: string[];
}

export interface ClmSaveClauseTemplateRequest {
  code: string;
  category: ClmClauseCategory;
  title: string;
  title_translations?: Record<string, string> | null;
  body: string;
  body_translations?: Record<string, string> | null;
  is_onerous_art_1341: boolean;
  governing_law: ClmGoverningLaw;
  is_active?: boolean;
  sort_order?: number;
}

export function computeLastValidCancellationDate(
  initialEndDate: string | null,
  terminationNoticeDays: number,
  renewalType: ClmRenewalType,
): string | null {
  if (renewalType === 'Perpetual' || !initialEndDate) {
    return null;
  }

  const parsed = new Date(`${initialEndDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const noticeDays = Math.max(0, Math.floor(terminationNoticeDays));
  parsed.setUTCDate(parsed.getUTCDate() - noticeDays);
  return parsed.toISOString().slice(0, 10);
}

export function hasOnerousArt1341Clauses(clauses: readonly { is_onerous_art_1341: boolean }[]): boolean {
  return clauses.some((clause) => clause.is_onerous_art_1341);
}

export function computeDaysUntilDate(isoDate: string | null, referenceDate = new Date()): number | null {
  if (!isoDate) {
    return null;
  }

  const target = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) {
    return null;
  }

  const refUtc = Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate());
  return Math.round((target.getTime() - refUtc) / 86_400_000);
}

export function classifyCancellationUrgency(daysRemaining: number | null): ClmCancellationUrgency {
  if (daysRemaining === null) {
    return 'none';
  }
  if (daysRemaining < 0) {
    return 'overdue';
  }
  if (daysRemaining <= 30) {
    return 'critical';
  }
  if (daysRemaining <= 60) {
    return 'warning';
  }
  if (daysRemaining <= 90) {
    return 'watch';
  }
  return 'safe';
}

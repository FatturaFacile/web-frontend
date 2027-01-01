/** Wire shapes of `/supplier-portal` (qualification dossier, overrides, portal users), as the API sends them. */

export interface BlockingIssueDto {
  requirement_id: string;
  code: string;
  reason: string;
}

export interface ComplianceSupplierSummaryDto {
  supplier_id: string;
  company_name: string;
  country: string | null;
  onboarding_status: string | null;
  is_blocked: boolean;
  blocking_issues: BlockingIssueDto[];
  completeness_percent: number | string | null;
  warning_count: number;
  has_active_override: boolean;
}

export interface DossierRequirementDto {
  id: string;
  code: string;
  name: string;
  name_key: string | null;
  description_key: string | null;
  country: string | null;
  criticality: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  legal_reference: string | null;
  issuing_authority: string | null;
  alert_steps: number[] | null;
}

/** A document of the dossier matrix or of the history of a requirement (the history adds the stored fields). */
export interface ComplianceDocumentDto {
  id: string;
  verification_status: string;
  reference: string | null;
  issued_at: string | null;
  expires_at: string | null;
  days_to_expiry: number | null;
  has_file: boolean;
  original_name: string | null;
  mime_type: string | null;
  file_size: number | null;
  submitted_via: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  reviewer_notes?: string | null;
  created_at: string | null;
}

export interface ComplianceReviewDocumentDto extends ComplianceDocumentDto {
  supplier_id: string;
  supplier_name: string | null;
  requirement_code: string | null;
  requirement_name: string | null;
  criticality: string | null;
}

export interface CatalogueEntryDto {
  code: string;
  name: string;
  name_key: string | null;
  country: string | null;
  criticality: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  validity_days: number | null;
  legal_reference: string | null;
  issuing_authority: string | null;
  exists: boolean;
}

export interface ComplianceOverrideDto {
  id: string;
  supplier_id: string;
  scope: string;
  reason: string;
  granted_by: string | null;
  granted_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  is_active: boolean;
  use_count: number;
  last_used_at: string | null;
}

export interface DossierRowDto {
  requirement: DossierRequirementDto;
  status: string;
  reason: string | null;
  is_blocking: boolean;
  days_to_expiry: number | null;
  override: ComplianceOverrideDto | null;
  document: ComplianceDocumentDto | null;
  pending_renewal: ComplianceDocumentDto | null;
}

export interface DossierDto {
  supplier: { id: string; company_name: string; country?: string | null; qualification_status?: string | null };
  summary: {
    is_blocked: boolean;
    blocking_issues: BlockingIssueDto[];
    completeness_percent: number | string | null;
    required_count: number;
    approved_count: number;
    warning_count: number;
  };
  overrides: ComplianceOverrideDto[];
  rows: DossierRowDto[];
}

export interface PortalUserDto {
  id: string;
  supplier_id: string;
  name: string;
  email: string;
  org_role: string;
  status: string;
  locale: string | null;
  two_factor_enabled: boolean;
  two_factor_method: string | null;
  invited_at: string | null;
  suspended_at: string | null;
  last_login_at: string | null;
}

export interface ApproveDocumentBody {
  reference: string | null;
  issued_at: string | null;
  expires_at: string | null;
  reviewer_notes: string | null;
}

export interface RejectDocumentBody {
  reason: string;
  reviewer_notes: string | null;
}

export interface GrantOverrideBody {
  supplier_id: string;
  scope: string;
  reason: string;
  expires_at: string;
}

export interface InvitePortalUserBody {
  name: string;
  email: string;
  org_role: string;
  locale?: string;
}

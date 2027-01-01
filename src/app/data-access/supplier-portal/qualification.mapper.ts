import {
  ApproveDocumentInput,
  BlockingIssue,
  CatalogueEntry,
  ComplianceDocument,
  ComplianceOverride,
  ComplianceReviewDocument,
  ComplianceSupplierSummary,
  CRITICALITIES,
  Dossier,
  DOSSIER_ROW_STATUSES,
  DossierRequirement,
  DossierRow,
  GrantOverrideInput,
  InvitePortalUserInput,
  OVERRIDE_SCOPES,
  PORTAL_USER_ROLES,
  PORTAL_USER_STATUSES,
  PortalUser,
  RejectDocumentInput,
  VERIFICATION_STATUSES,
} from '@domain/supplier-portal/qualification.models';
import {
  ApproveDocumentBody,
  BlockingIssueDto,
  CatalogueEntryDto,
  ComplianceDocumentDto,
  ComplianceOverrideDto,
  ComplianceReviewDocumentDto,
  ComplianceSupplierSummaryDto,
  DossierDto,
  DossierRequirementDto,
  DossierRowDto,
  GrantOverrideBody,
  InvitePortalUserBody,
  PortalUserDto,
  RejectDocumentBody,
} from './qualification.dto';
import { num } from './wire.utils';

/** The value when it is one of the known ones, else the fallback: a status added by a newer API stays displayable. */
export function oneOf<T extends string>(known: readonly T[], value: string | null | undefined, fallback: T): T {
  return known.find((candidate) => candidate === value) ?? fallback;
}

export function mapBlockingIssue(dto: BlockingIssueDto): BlockingIssue {
  return { requirementId: dto.requirement_id, code: dto.code, reason: dto.reason };
}

export function mapSupplierSummary(dto: ComplianceSupplierSummaryDto): ComplianceSupplierSummary {
  return {
    supplierId: dto.supplier_id,
    companyName: dto.company_name,
    country: dto.country ?? '',
    onboardingStatus: dto.onboarding_status ?? '',
    isBlocked: dto.is_blocked,
    blockingIssues: (dto.blocking_issues ?? []).map(mapBlockingIssue),
    completenessPercent: num(dto.completeness_percent),
    warningCount: dto.warning_count ?? 0,
    hasActiveOverride: dto.has_active_override ?? false,
  };
}

export function mapRequirement(dto: DossierRequirementDto): DossierRequirement {
  return {
    id: dto.id,
    code: dto.code,
    name: dto.name,
    nameKey: dto.name_key ?? null,
    descriptionKey: dto.description_key ?? null,
    country: dto.country ?? null,
    criticality: oneOf(CRITICALITIES, dto.criticality, 'WARNING'),
    isMandatory: dto.is_mandatory ?? false,
    requiresExpiry: dto.requires_expiry ?? false,
    legalReference: dto.legal_reference ?? null,
    issuingAuthority: dto.issuing_authority ?? null,
    alertSteps: dto.alert_steps ?? [],
  };
}

export function mapDocument(dto: ComplianceDocumentDto): ComplianceDocument {
  return {
    id: dto.id,
    verificationStatus: oneOf(VERIFICATION_STATUSES, dto.verification_status, 'PENDING_REVIEW'),
    reference: dto.reference ?? null,
    issuedAt: dto.issued_at ?? null,
    expiresAt: dto.expires_at ?? null,
    daysToExpiry: dto.days_to_expiry ?? null,
    hasFile: dto.has_file ?? false,
    originalName: dto.original_name ?? null,
    mimeType: dto.mime_type ?? null,
    fileSize: dto.file_size ?? null,
    submittedVia: dto.submitted_via ?? null,
    reviewedAt: dto.reviewed_at ?? null,
    rejectionReason: dto.rejection_reason ?? null,
    reviewerNotes: dto.reviewer_notes ?? null,
    createdAt: dto.created_at ?? null,
  };
}

export function mapReviewDocument(dto: ComplianceReviewDocumentDto): ComplianceReviewDocument {
  return {
    ...mapDocument(dto),
    supplierId: dto.supplier_id,
    supplierName: dto.supplier_name ?? '',
    requirementCode: dto.requirement_code ?? '',
    requirementName: dto.requirement_name ?? dto.requirement_code ?? '',
    criticality: oneOf(CRITICALITIES, dto.criticality, 'WARNING'),
  };
}

export function mapCatalogueEntry(dto: CatalogueEntryDto): CatalogueEntry {
  return {
    code: dto.code,
    name: dto.name,
    nameKey: dto.name_key ?? null,
    country: dto.country ?? null,
    criticality: oneOf(CRITICALITIES, dto.criticality, 'WARNING'),
    isMandatory: dto.is_mandatory ?? false,
    requiresExpiry: dto.requires_expiry ?? false,
    validityDays: dto.validity_days ?? null,
    legalReference: dto.legal_reference ?? null,
    issuingAuthority: dto.issuing_authority ?? null,
    exists: dto.exists ?? false,
  };
}

export function mapOverride(dto: ComplianceOverrideDto): ComplianceOverride {
  return {
    id: dto.id,
    supplierId: dto.supplier_id,
    scope: oneOf(OVERRIDE_SCOPES, dto.scope, 'BOTH'),
    reason: dto.reason,
    grantedBy: dto.granted_by ?? null,
    grantedAt: dto.granted_at ?? null,
    expiresAt: dto.expires_at ?? null,
    revokedAt: dto.revoked_at ?? null,
    revokeReason: dto.revoke_reason ?? null,
    isActive: dto.is_active ?? false,
    useCount: dto.use_count ?? 0,
    lastUsedAt: dto.last_used_at ?? null,
  };
}

export function mapRow(dto: DossierRowDto): DossierRow {
  return {
    requirement: mapRequirement(dto.requirement),
    status: oneOf(DOSSIER_ROW_STATUSES, dto.status, 'MISSING'),
    reason: dto.reason ?? null,
    isBlocking: dto.is_blocking ?? false,
    daysToExpiry: dto.days_to_expiry ?? null,
    override: dto.override ? mapOverride(dto.override) : null,
    document: dto.document ? mapDocument(dto.document) : null,
    pendingRenewal: dto.pending_renewal ? mapDocument(dto.pending_renewal) : null,
  };
}

export function mapDossier(dto: DossierDto): Dossier {
  return {
    supplier: {
      id: dto.supplier.id,
      companyName: dto.supplier.company_name,
      country: dto.supplier.country ?? null,
      qualificationStatus: dto.supplier.qualification_status ?? null,
    },
    summary: {
      isBlocked: dto.summary.is_blocked,
      blockingIssues: (dto.summary.blocking_issues ?? []).map(mapBlockingIssue),
      completenessPercent: num(dto.summary.completeness_percent),
      requiredCount: dto.summary.required_count ?? 0,
      approvedCount: dto.summary.approved_count ?? 0,
      warningCount: dto.summary.warning_count ?? 0,
    },
    overrides: (dto.overrides ?? []).map(mapOverride),
    rows: (dto.rows ?? []).map(mapRow),
  };
}

export function mapPortalUser(dto: PortalUserDto): PortalUser {
  return {
    id: dto.id,
    supplierId: dto.supplier_id,
    name: dto.name,
    email: dto.email,
    orgRole: oneOf(PORTAL_USER_ROLES, dto.org_role, 'ACCOUNTING'),
    status: oneOf(PORTAL_USER_STATUSES, dto.status, 'INVITED'),
    locale: dto.locale ?? null,
    twoFactorEnabled: dto.two_factor_enabled ?? false,
    twoFactorMethod: dto.two_factor_method ?? null,
    invitedAt: dto.invited_at ?? null,
    suspendedAt: dto.suspended_at ?? null,
    lastLoginAt: dto.last_login_at ?? null,
  };
}

export function toApproveBody(input: ApproveDocumentInput): ApproveDocumentBody {
  return {
    reference: input.reference || null,
    issued_at: input.issuedAt || null,
    expires_at: input.expiresAt || null,
    reviewer_notes: input.reviewerNotes?.trim() || null,
  };
}

export function toRejectBody(input: RejectDocumentInput): RejectDocumentBody {
  return { reason: input.reason.trim(), reviewer_notes: input.reviewerNotes?.trim() || null };
}

export function toGrantOverrideBody(input: GrantOverrideInput): GrantOverrideBody {
  return { supplier_id: input.supplierId, scope: input.scope, reason: input.reason.trim(), expires_at: input.expiresAt };
}

export function toInviteBody(input: InvitePortalUserInput): InvitePortalUserBody {
  const body: InvitePortalUserBody = { name: input.name.trim(), email: input.email.trim(), org_role: input.orgRole };
  if (input.locale) {
    body.locale = input.locale;
  }
  return body;
}

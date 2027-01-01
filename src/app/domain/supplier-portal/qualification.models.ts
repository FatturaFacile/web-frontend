/** Supplier qualification dossier: required documents, their review, emergency overrides and portal users. */

export const CRITICALITIES = ['BLOCKING', 'WARNING'] as const;
export type Criticality = (typeof CRITICALITIES)[number];

export const VERIFICATION_STATUSES = ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'EXPIRED', 'SUPERSEDED'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** Status of a dossier row: the verification status of the latest document, or MISSING when nothing was sent. */
export const DOSSIER_ROW_STATUSES = ['APPROVED', 'PENDING_REVIEW', 'REJECTED', 'EXPIRED', 'MISSING'] as const;
export type DossierRowStatus = (typeof DOSSIER_ROW_STATUSES)[number];

export const OVERRIDE_SCOPES = ['PURCHASE_ORDER', 'PAYMENT', 'BOTH'] as const;
export type OverrideScope = (typeof OVERRIDE_SCOPES)[number];

export const PORTAL_USER_ROLES = ['OWNER', 'ADMIN', 'ACCOUNTING', 'LOGISTICS', 'QUALITY'] as const;
export type PortalUserRole = (typeof PORTAL_USER_ROLES)[number];

export const PORTAL_USER_STATUSES = ['INVITED', 'ACTIVE', 'SUSPENDED'] as const;
export type PortalUserStatus = (typeof PORTAL_USER_STATUSES)[number];

/** Why a required document blocks the supplier. */
export const BLOCK_REASONS = ['missing', 'rejected', 'expired'] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

/** Languages a portal user can be invited in. */
export const PORTAL_LOCALES = ['it', 'de', 'fr', 'en'] as const;
export type PortalLocale = (typeof PORTAL_LOCALES)[number];

export interface BlockingIssue {
  requirementId: string;
  code: string;
  reason: string;
}

/** Compliance of one supplier in the list of the dossiers. */
export interface ComplianceSupplierSummary {
  supplierId: string;
  companyName: string;
  country: string;
  onboardingStatus: string;
  isBlocked: boolean;
  blockingIssues: BlockingIssue[];
  completenessPercent: number;
  warningCount: number;
  hasActiveOverride: boolean;
}

export interface DossierRequirement {
  id: string;
  code: string;
  name: string;
  nameKey: string | null;
  descriptionKey: string | null;
  country: string | null;
  criticality: Criticality;
  isMandatory: boolean;
  requiresExpiry: boolean;
  legalReference: string | null;
  issuingAuthority: string | null;
  alertSteps: number[];
}

/** A version of a document the supplier sent for a requirement. */
export interface ComplianceDocument {
  id: string;
  verificationStatus: VerificationStatus;
  reference: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  daysToExpiry: number | null;
  hasFile: boolean;
  originalName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  submittedVia: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  reviewerNotes: string | null;
  createdAt: string | null;
}

export interface ComplianceOverride {
  id: string;
  supplierId: string;
  scope: OverrideScope;
  reason: string;
  grantedBy: string | null;
  grantedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  isActive: boolean;
  useCount: number;
  lastUsedAt: string | null;
}

export interface DossierRow {
  requirement: DossierRequirement;
  status: DossierRowStatus;
  reason: string | null;
  isBlocking: boolean;
  daysToExpiry: number | null;
  override: ComplianceOverride | null;
  document: ComplianceDocument | null;
  pendingRenewal: ComplianceDocument | null;
}

export interface DossierSummary {
  isBlocked: boolean;
  blockingIssues: BlockingIssue[];
  completenessPercent: number;
  requiredCount: number;
  approvedCount: number;
  warningCount: number;
}

export interface Dossier {
  supplier: { id: string; companyName: string; country: string | null; qualificationStatus: string | null };
  summary: DossierSummary;
  overrides: ComplianceOverride[];
  rows: DossierRow[];
}

export interface PortalUser {
  id: string;
  supplierId: string;
  name: string;
  email: string;
  orgRole: PortalUserRole;
  status: PortalUserStatus;
  locale: string | null;
  twoFactorEnabled: boolean;
  twoFactorMethod: string | null;
  invitedAt: string | null;
  suspendedAt: string | null;
  lastLoginAt: string | null;
}

export interface ApproveDocumentInput {
  reference: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  reviewerNotes: string | null;
}

export interface RejectDocumentInput {
  reason: string;
  reviewerNotes: string | null;
}

export interface GrantOverrideInput {
  supplierId: string;
  scope: OverrideScope;
  reason: string;
  /** ISO 8601 timestamp, in the future and at most `override_max_days` away. */
  expiresAt: string;
}

export interface InvitePortalUserInput {
  name: string;
  email: string;
  orgRole: PortalUserRole;
  locale: PortalLocale | null;
}

export interface ComplianceSuppliersQuery {
  blocked?: boolean | null;
  page?: number;
  perPage?: number;
}

/** A document of any supplier in the review list. */
export interface ComplianceReviewDocument extends ComplianceDocument {
  supplierId: string;
  supplierName: string;
  requirementCode: string;
  requirementName: string;
  criticality: Criticality;
}

export interface ComplianceDocumentsQuery {
  verificationStatus?: VerificationStatus | null;
  criticality?: Criticality | null;
  expiringWithinDays?: number | null;
  page?: number;
  perPage?: number;
}

/** A standard compliance document and whether the company already requires it. */
export interface CatalogueEntry {
  code: string;
  name: string;
  nameKey: string | null;
  country: string | null;
  criticality: Criticality;
  isMandatory: boolean;
  requiresExpiry: boolean;
  validityDays: number | null;
  legalReference: string | null;
  issuingAuthority: string | null;
  exists: boolean;
}

/** True when a document of the dossier can still be reviewed (a first upload or a renewal waiting). */
export function isReviewable(document: ComplianceDocument | null): document is ComplianceDocument {
  return document !== null && document.verificationStatus === 'PENDING_REVIEW';
}

/** The document waiting for a decision on a row: the renewal when there is one, else the current document. */
export function reviewableDocument(row: DossierRow): ComplianceDocument | null {
  if (isReviewable(row.pendingRenewal)) {
    return row.pendingRenewal;
  }
  return isReviewable(row.document) ? row.document : null;
}

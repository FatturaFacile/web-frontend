import { SUPPLIER_UPLOAD_EXTENSIONS, SUPPLIER_UPLOAD_MAX_BYTES } from '../core/supplier-area.config';

export type Criticality = 'BLOCKING' | 'WARNING';

export type VerificationStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUPERSEDED';

/** Status of one line of the dossier: the verification status of its document, or `MISSING`. */
export type DossierRowStatus = VerificationStatus | 'MISSING';

export type BlockReason = 'missing' | 'rejected' | 'expired';

export interface DossierRequirement {
  id: string;
  code: string;
  /** Name stored by the buyer, used when there is no translation key for the document. */
  name: string;
  nameKey: string | null;
  descriptionKey: string | null;
  criticality: Criticality;
  isMandatory: boolean;
  requiresExpiry: boolean;
  legalReference: string | null;
  issuingAuthority: string | null;
  /** Days before the expiry at which the supplier is warned. */
  alertSteps: number[];
}

/** One version of a document of the supplier. */
export interface DossierDocument {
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
  createdAt: string | null;
}

export interface DossierRow {
  requirement: DossierRequirement;
  status: DossierRowStatus;
  reason: BlockReason | null;
  isBlocking: boolean;
  daysToExpiry: number | null;
  document: DossierDocument | null;
  /** A renewal sent but not yet reviewed, while the previous version still counts. */
  pendingRenewal: DossierDocument | null;
}

export interface DossierSummary {
  completenessPercent: number;
  requiredCount: number;
  approvedCount: number;
  warningCount: number;
}

export interface BlockedDocument {
  requirementId: string;
  code: string;
  reason: BlockReason;
}

export interface BlockedWarning {
  isBlocked: boolean;
  hasActiveOverride: boolean;
  messageKey: string | null;
  documents: BlockedDocument[];
}

export interface Dossier {
  supplier: { id: string; companyName: string; country: string | null };
  summary: DossierSummary;
  blockedWarning: BlockedWarning;
  rows: DossierRow[];
}

export interface DocumentUpload {
  requirementId: string;
  file: File;
  issuedAt: string | null;
  expiresAt: string | null;
  reference: string | null;
  notes: string | null;
}

/** Urgency of an expiry countdown: drives the colour of the badge. */
export type ExpiryUrgency = 'none' | 'ok' | 'soon' | 'critical' | 'expired';

export function expiryUrgency(daysToExpiry: number | null): ExpiryUrgency {
  if (daysToExpiry === null) {
    return 'none';
  }
  if (daysToExpiry < 0) {
    return 'expired';
  }
  if (daysToExpiry <= 7) {
    return 'critical';
  }
  if (daysToExpiry <= 30) {
    return 'soon';
  }
  return 'ok';
}

/** Dictionary key and parameters of the countdown text of a document ("expires in 12 days"). */
export function expiryCountdown(daysToExpiry: number | null): {
  key: string;
  params: { days: number };
} {
  if (daysToExpiry === null) {
    return { key: 'SUPPLIER_QUALIFICATION.DOSSIER.NO_EXPIRY', params: { days: 0 } };
  }
  if (daysToExpiry < 0) {
    return {
      key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRED_DAYS_AGO',
      params: { days: Math.abs(daysToExpiry) },
    };
  }
  if (daysToExpiry === 0) {
    return { key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_TODAY', params: { days: 0 } };
  }
  return { key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS', params: { days: daysToExpiry } };
}

export type UploadFileProblem = 'fileType' | 'fileSize' | null;

/** The file rules of the server (`mimes:pdf,jpg,jpeg,png`, `max:10240` KB), checked before anything is sent. */
export function checkUploadFile(file: { name: string; size: number }): UploadFileProblem {
  const extension = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() ?? '' : '';
  if (!SUPPLIER_UPLOAD_EXTENSIONS.includes(extension)) {
    return 'fileType';
  }
  if (file.size > SUPPLIER_UPLOAD_MAX_BYTES) {
    return 'fileSize';
  }
  return null;
}

/** `YYYY-MM-DD` strings compare as dates: the expiry cannot come before the issue date. */
export function isExpiryBeforeIssue(issuedAt: string | null, expiresAt: string | null): boolean {
  return Boolean(issuedAt) && Boolean(expiresAt) && (expiresAt as string) < (issuedAt as string);
}

/** Documents of the dossier that still need the supplier: missing, rejected or expired, blocking ones first. */
export function actionableRows(rows: readonly DossierRow[]): DossierRow[] {
  const needsAction = (row: DossierRow): boolean =>
    row.status === 'MISSING' || row.status === 'REJECTED' || row.status === 'EXPIRED';
  return rows
    .filter(needsAction)
    .sort((a, b) => Number(b.isBlocking) - Number(a.isBlocking));
}

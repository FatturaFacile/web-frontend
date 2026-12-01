import {
  BlockReason,
  Criticality,
  DocumentUpload,
  Dossier,
  DossierDocument,
  DossierRequirement,
  DossierRow,
  DossierRowStatus,
  VerificationStatus,
} from '../../domain/qualification.model';
import {
  DossierDocumentDto,
  DossierDto,
  DossierRowDto,
  RequirementDto,
} from '../dto/supplier-area.dto';
import { oneOf, oneOfOrNull, toNumber, toNumberOr } from './mapper.utils';

const VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'SUPERSEDED',
];
const ROW_STATUSES: readonly DossierRowStatus[] = [...VERIFICATION_STATUSES, 'MISSING'];
const CRITICALITIES: readonly Criticality[] = ['BLOCKING', 'WARNING'];
const BLOCK_REASONS: readonly BlockReason[] = ['missing', 'rejected', 'expired'];

export function toRequirement(dto: RequirementDto): DossierRequirement {
  return {
    id: dto.id,
    code: dto.code,
    name: dto.name,
    nameKey: dto.name_key ?? null,
    descriptionKey: dto.description_key ?? null,
    criticality: oneOf(dto.criticality?.toUpperCase(), CRITICALITIES, 'WARNING'),
    isMandatory: dto.is_mandatory === true,
    requiresExpiry: dto.requires_expiry === true,
    legalReference: dto.legal_reference ?? null,
    issuingAuthority: dto.issuing_authority ?? null,
    alertSteps: dto.alert_steps ?? [],
  };
}

export function toDossierDocument(dto: DossierDocumentDto): DossierDocument {
  return {
    id: dto.id,
    verificationStatus: oneOf(dto.verification_status?.toUpperCase(), VERIFICATION_STATUSES, 'PENDING_REVIEW'),
    reference: dto.reference ?? null,
    issuedAt: dto.issued_at ?? null,
    expiresAt: dto.expires_at ?? null,
    daysToExpiry: dto.days_to_expiry ?? null,
    hasFile: dto.has_file === true,
    originalName: dto.original_name ?? null,
    mimeType: dto.mime_type ?? null,
    fileSize: toNumber(dto.file_size),
    submittedVia: dto.submitted_via ?? null,
    reviewedAt: dto.reviewed_at ?? null,
    rejectionReason: dto.rejection_reason ?? null,
    createdAt: dto.created_at ?? null,
  };
}

export function toDossierRow(dto: DossierRowDto): DossierRow {
  return {
    requirement: toRequirement(dto.requirement),
    status: oneOf(dto.status?.toUpperCase(), ROW_STATUSES, 'MISSING'),
    reason: oneOfOrNull(dto.reason, BLOCK_REASONS),
    isBlocking: dto.is_blocking === true,
    daysToExpiry: dto.days_to_expiry ?? null,
    document: dto.document ? toDossierDocument(dto.document) : null,
    pendingRenewal: dto.pending_renewal ? toDossierDocument(dto.pending_renewal) : null,
  };
}

export function toDossier(dto: DossierDto): Dossier {
  const warning = dto.blocked_orders_warning;
  return {
    supplier: {
      id: dto.supplier.id,
      companyName: dto.supplier.company_name,
      country: dto.supplier.country ?? null,
    },
    summary: {
      completenessPercent: toNumberOr(dto.summary.completeness_percent, 0),
      requiredCount: dto.summary.required_count ?? 0,
      approvedCount: dto.summary.approved_count ?? 0,
      warningCount: dto.summary.warning_count ?? 0,
    },
    blockedWarning: {
      isBlocked: warning.is_blocked === true,
      hasActiveOverride: warning.has_active_override === true,
      messageKey: warning.message_key ?? null,
      documents: (warning.documents ?? []).map((document) => ({
        requirementId: document.requirement_id,
        code: document.code,
        reason: oneOf(document.reason, BLOCK_REASONS, 'missing'),
      })),
    },
    rows: (dto.rows ?? []).map(toDossierRow),
  };
}

/** Multipart body of `POST /documents`: the file and the dates of the document. */
export function toUploadFormData(upload: DocumentUpload): FormData {
  const form = new FormData();
  form.append('requirement_id', upload.requirementId);
  form.append('file', upload.file, upload.file.name);
  if (upload.issuedAt) {
    form.append('issued_at', upload.issuedAt);
  }
  if (upload.expiresAt) {
    form.append('expires_at', upload.expiresAt);
  }
  if (upload.reference && upload.reference.trim() !== '') {
    form.append('reference', upload.reference.trim());
  }
  if (upload.notes && upload.notes.trim() !== '') {
    form.append('notes', upload.notes.trim());
  }
  return form;
}

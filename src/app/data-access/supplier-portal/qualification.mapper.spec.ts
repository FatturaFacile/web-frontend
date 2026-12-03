import { describe, expect, it } from 'vitest';
import { ComplianceDocumentDto, DossierDto, PortalUserDto } from './qualification.dto';
import {
  mapDocument,
  mapDossier,
  mapPortalUser,
  mapSupplierSummary,
  oneOf,
  toApproveBody,
  toGrantOverrideBody,
  toInviteBody,
  toRejectBody,
} from './qualification.mapper';

const overrideDto = {
  id: 'o-1',
  supplier_id: 's-1',
  scope: 'BOTH',
  reason: 'Urgent order',
  granted_by: 'u-1',
  granted_at: '2028-03-01T10:00:00+00:00',
  expires_at: '2028-03-10T10:00:00+00:00',
  revoked_at: null,
  revoke_reason: null,
  is_active: true,
  use_count: 2,
  last_used_at: null,
};

const dossierDto: DossierDto = {
  supplier: { id: 's-1', company_name: 'Alfa Srl', country: 'IT', qualification_status: 'qualified' },
  summary: {
    is_blocked: true,
    blocking_issues: [{ requirement_id: 'r-1', code: 'DURC', reason: 'expired' }],
    completeness_percent: '50.00',
    required_count: 2,
    approved_count: 1,
    warning_count: 0,
  },
  overrides: [overrideDto],
  rows: [
    {
      requirement: {
        id: 'r-1',
        code: 'DURC',
        name: 'DURC',
        name_key: 'SUPPLIER_QUALIFICATION.DOC.DURC.NAME',
        description_key: null,
        country: 'IT',
        criticality: 'BLOCKING',
        is_mandatory: true,
        requires_expiry: true,
        legal_reference: null,
        issuing_authority: 'INPS',
        alert_steps: [30, 15, 7, 0],
      },
      status: 'EXPIRED',
      reason: 'expired',
      is_blocking: true,
      days_to_expiry: -3,
      override: overrideDto,
      document: {
        id: 'd-1',
        verification_status: 'EXPIRED',
        reference: 'REF-1',
        issued_at: '2027-01-01',
        expires_at: '2028-02-26',
        days_to_expiry: -3,
        has_file: true,
        original_name: 'durc.pdf',
        mime_type: 'application/pdf',
        file_size: 1200,
        submitted_via: 'portal',
        reviewed_at: null,
        rejection_reason: null,
        created_at: '2027-01-02T00:00:00+00:00',
      },
      pending_renewal: null,
    },
    {
      requirement: {
        id: 'r-2',
        code: 'ISO_9001',
        name: 'ISO 9001',
        name_key: null,
        description_key: null,
        country: null,
        criticality: 'WARNING',
        is_mandatory: false,
        requires_expiry: false,
        legal_reference: null,
        issuing_authority: null,
        alert_steps: null,
      },
      status: 'MISSING',
      reason: 'missing',
      is_blocking: false,
      days_to_expiry: null,
      override: null,
      document: null,
      pending_renewal: null,
    },
  ],
};

describe('qualification mapper', () => {
  it('maps the dossier with its rows, summary and overrides', () => {
    const dossier = mapDossier(dossierDto);

    expect(dossier.supplier.companyName).toBe('Alfa Srl');
    expect(dossier.summary).toMatchObject({ isBlocked: true, completenessPercent: 50, requiredCount: 2, approvedCount: 1 });
    expect(dossier.summary.blockingIssues).toEqual([{ requirementId: 'r-1', code: 'DURC', reason: 'expired' }]);
    expect(dossier.overrides[0]).toMatchObject({ scope: 'BOTH', isActive: true, useCount: 2 });
    expect(dossier.rows[0]).toMatchObject({ status: 'EXPIRED', isBlocking: true, daysToExpiry: -3 });
    expect(dossier.rows[0].requirement).toMatchObject({ criticality: 'BLOCKING', alertSteps: [30, 15, 7, 0], nameKey: 'SUPPLIER_QUALIFICATION.DOC.DURC.NAME' });
    expect(dossier.rows[0].document).toMatchObject({ verificationStatus: 'EXPIRED', originalName: 'durc.pdf', hasFile: true });
    expect(dossier.rows[0].override?.id).toBe('o-1');
  });

  it('keeps a requirement nobody answered as a MISSING row without a document', () => {
    const row = mapDossier(dossierDto).rows[1];

    expect(row.status).toBe('MISSING');
    expect(row.document).toBeNull();
    expect(row.requirement.alertSteps).toEqual([]);
    expect(row.requirement.criticality).toBe('WARNING');
  });

  it('falls back on a known value when a newer API sends one this version does not know', () => {
    expect(oneOf(['A', 'B'] as const, 'Z', 'B')).toBe('B');
    expect(mapDocument({ ...(dossierDto.rows[0].document as ComplianceDocumentDto), verification_status: 'WHATEVER' }).verificationStatus).toBe('PENDING_REVIEW');
  });

  it('maps the supplier summary with a decimal completeness', () => {
    const summary = mapSupplierSummary({
      supplier_id: 's-1',
      company_name: 'Alfa',
      country: 'CH',
      onboarding_status: 'approved',
      is_blocked: false,
      blocking_issues: [],
      completeness_percent: '87.50',
      warning_count: 1,
      has_active_override: true,
    });

    expect(summary).toMatchObject({ supplierId: 's-1', completenessPercent: 87.5, hasActiveOverride: true, warningCount: 1 });
  });

  it('maps a portal user', () => {
    const dto: PortalUserDto = {
      id: 'u-1',
      supplier_id: 's-1',
      name: 'Mia',
      email: 'mia@example.test',
      org_role: 'ADMIN',
      status: 'SUSPENDED',
      locale: 'it',
      two_factor_enabled: true,
      two_factor_method: 'totp',
      invited_at: null,
      suspended_at: '2028-01-01T00:00:00+00:00',
      last_login_at: null,
    };

    expect(mapPortalUser(dto)).toMatchObject({ orgRole: 'ADMIN', status: 'SUSPENDED', twoFactorEnabled: true });
  });

  it('builds the request bodies: blanks become null and the texts are trimmed', () => {
    expect(toApproveBody({ reference: '', issuedAt: '', expiresAt: '2029-01-01', reviewerNotes: '  ok  ' })).toEqual({
      reference: null,
      issued_at: null,
      expires_at: '2029-01-01',
      reviewer_notes: 'ok',
    });
    expect(toRejectBody({ reason: '  Illegible  ', reviewerNotes: null })).toEqual({ reason: 'Illegible', reviewer_notes: null });
    expect(toGrantOverrideBody({ supplierId: 's-1', scope: 'PAYMENT', reason: ' Urgent ', expiresAt: '2028-03-10T10:00:00.000Z' })).toEqual({
      supplier_id: 's-1',
      scope: 'PAYMENT',
      reason: 'Urgent',
      expires_at: '2028-03-10T10:00:00.000Z',
    });
    expect(toInviteBody({ name: ' Mia ', email: 'mia@example.test', orgRole: 'QUALITY', locale: null })).toEqual({
      name: 'Mia',
      email: 'mia@example.test',
      org_role: 'QUALITY',
    });
    expect(toInviteBody({ name: 'Mia', email: 'mia@example.test', orgRole: 'QUALITY', locale: 'de' }).locale).toBe('de');
  });
});

import { describe, expect, it } from 'vitest';
import { toNumber } from './common.models';
import { canStartReceiving, isDecidable } from './order-collaboration.models';
import { ComplianceDocument, DossierRow, reviewableDocument } from './qualification.models';
import { Agreement, agreementActions, isLockedBySdi, Run, runActions } from './self-billing.models';
import { DEFAULT_RATING_PROFILE, profileIssues, RatingProfileValues, weightTotal } from './vendor-rating.models';

const document = (status: ComplianceDocument['verificationStatus']): ComplianceDocument => ({
  id: `d-${status}`,
  verificationStatus: status,
  reference: null,
  issuedAt: null,
  expiresAt: null,
  daysToExpiry: null,
  hasFile: true,
  originalName: null,
  mimeType: null,
  fileSize: null,
  submittedVia: null,
  reviewedAt: null,
  rejectionReason: null,
  reviewerNotes: null,
  createdAt: null,
});

const row = (current: ComplianceDocument | null, renewal: ComplianceDocument | null): DossierRow => ({
  requirement: { id: 'r', code: 'DURC', name: 'DURC', nameKey: null, descriptionKey: null, country: 'IT', criticality: 'BLOCKING', isMandatory: true, requiresExpiry: true, legalReference: null, issuingAuthority: null, alertSteps: [] },
  status: 'PENDING_REVIEW',
  reason: null,
  isBlocking: false,
  daysToExpiry: null,
  override: null,
  document: current,
  pendingRenewal: renewal,
});

describe('vendor rating profile rules', () => {
  const profile = (patch: Partial<RatingProfileValues>): RatingProfileValues => ({ ...DEFAULT_RATING_PROFILE, ...patch });

  it('accepts the default profile', () => {
    expect(profileIssues(DEFAULT_RATING_PROFILE)).toEqual([]);
    expect(weightTotal(DEFAULT_RATING_PROFILE.weights)).toBe(100);
  });

  it('requires the weights to add up to exactly 100, counting hundredths', () => {
    expect(profileIssues(profile({ weights: { delivery: 40, quality: 30, price: 15, compliance: 14.99 } }))).toContain('WEIGHTS_SUM');
    expect(profileIssues(profile({ weights: { delivery: 33.33, quality: 33.33, price: 33.34, compliance: 0 } }))).toEqual([]);
    expect(weightTotal({ delivery: 0.1, quality: 0.2, price: 0, compliance: 99.7 })).toBe(100);
  });

  it('refuses a weight outside 0-100 or an emptied one', () => {
    expect(profileIssues(profile({ weights: { delivery: 120, quality: -20, price: 0, compliance: 0 } }))).toContain('WEIGHT_RANGE');
    expect(profileIssues(profile({ weights: { delivery: Number.NaN, quality: 30, price: 15, compliance: 15 } }))).toContain('WEIGHT_RANGE');
  });

  it('requires the thresholds to descend and stay within 0-100', () => {
    expect(profileIssues(profile({ thresholds: { a: 70, b: 70, c: 50 } }))).toContain('THRESHOLDS_ORDER');
    expect(profileIssues(profile({ thresholds: { a: 85, b: 70, c: 0 } }))).toContain('THRESHOLDS_ORDER');
    expect(profileIssues(profile({ thresholds: { a: 101, b: 70, c: 50 } }))).toContain('THRESHOLDS_ORDER');
  });

  it('keeps the rolling window between 1 and 60 months', () => {
    expect(profileIssues(profile({ windowMonths: 0 }))).toEqual(['WINDOW_RANGE']);
    expect(profileIssues(profile({ windowMonths: 61 }))).toEqual(['WINDOW_RANGE']);
    expect(profileIssues(profile({ windowMonths: 60 }))).toEqual([]);
  });
});

describe('qualification', () => {
  it('reviews the renewal when there is one, else the current document, else nothing', () => {
    expect(reviewableDocument(row(document('APPROVED'), document('PENDING_REVIEW')))?.id).toBe('d-PENDING_REVIEW');
    expect(reviewableDocument(row(document('PENDING_REVIEW'), null))?.id).toBe('d-PENDING_REVIEW');
    expect(reviewableDocument(row(document('APPROVED'), null))).toBeNull();
    expect(reviewableDocument(row(null, null))).toBeNull();
  });
});

describe('order collaboration', () => {
  it('lets the buyer decide a pending proposal only, and start receiving a submitted notice only', () => {
    expect(isDecidable({ status: 'PENDING' } as never)).toBe(true);
    expect(isDecidable({ status: 'APPROVED' } as never)).toBe(false);
    expect(canStartReceiving({ status: 'SUBMITTED' } as never)).toBe(true);
    expect(canStartReceiving({ status: 'RECEIVING' } as never)).toBe(false);
  });
});

describe('self-billing actions', () => {
  const agreement = (status: Agreement['status']): Agreement => ({ status }) as Agreement;
  const run = (status: Run['status'], sdi: Run['sdi'], fiscalRegime: Run['fiscalRegime'] = 'IT'): Run => ({ status, sdi, fiscalRegime }) as Run;

  it('offers the workflow step each agreement status allows', () => {
    expect(agreementActions(agreement('DRAFT'))).toEqual(['edit', 'delete', 'acceptance', 'submit']);
    expect(agreementActions(agreement('PENDING_APPROVAL'))).toEqual(['acceptance', 'approve', 'reject']);
    expect(agreementActions(agreement('ACTIVE'))).toEqual(['suspend', 'terminate']);
    expect(agreementActions(agreement('SUSPENDED'))).toEqual(['resume', 'terminate']);
    expect(agreementActions(agreement('TERMINATED'))).toEqual([]);
    expect(agreementActions(agreement('EXPIRED'))).toEqual([]);
  });

  it('hides the cancel action once SDI has the invoice', () => {
    for (const status of ['SENT', 'DELIVERED', 'ACCEPTED'] as const) {
      const issued = run('ISSUED', { status } as Run['sdi']);
      expect(isLockedBySdi(issued)).toBe(true);
      expect(runActions(issued)).not.toContain('cancel');
    }
  });

  it('lets an invoice rejected or failed at SDI be cancelled and a Swiss issued run too', () => {
    expect(runActions(run('ISSUED', { status: 'REJECTED' } as Run['sdi']))).toEqual(['sdiOutcome', 'cancel']);
    expect(runActions(run('GENERATED', { status: 'FAILED' } as Run['sdi']))).toEqual(['regenerate', 'issue', 'cancel']);
    expect(runActions(run('ISSUED', null, 'CH'))).toEqual(['cancel']);
  });

  it('offers generate on a draft and nothing on a cancelled run', () => {
    expect(runActions(run('DRAFT', null))).toEqual(['generate', 'cancel']);
    expect(runActions(run('CANCELLED', null))).toEqual([]);
  });
});

describe('toNumber', () => {
  it('reads decimal strings and refuses what is not a number', () => {
    expect(toNumber('97.50')).toBe(97.5);
    expect(toNumber(3)).toBe(3);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber('abc')).toBeNull();
  });
});

import { TestBed } from '@angular/core/testing';
import { ComplianceDocument, DossierRow } from '@domain/supplier-portal/qualification.models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, screenProviders, settle } from '../../../../testing/supplier-portal';
import { DossierMatrixComponent } from './dossier-matrix.component';
import { expiryTag, previewKind } from './dossier.utils';

const doc = (patch: Partial<ComplianceDocument>): ComplianceDocument => ({
  id: 'd-1',
  verificationStatus: 'APPROVED',
  reference: 'REF-1',
  issuedAt: '2028-01-01',
  expiresAt: '2028-06-01',
  daysToExpiry: 20,
  hasFile: true,
  originalName: 'durc.pdf',
  mimeType: 'application/pdf',
  fileSize: 10,
  submittedVia: null,
  reviewedAt: null,
  rejectionReason: null,
  reviewerNotes: null,
  createdAt: null,
  ...patch,
});

const row = (patch: Partial<DossierRow> & { code?: string; criticality?: 'BLOCKING' | 'WARNING' }): DossierRow => ({
  requirement: { id: `r-${patch.code ?? 'x'}`, code: patch.code ?? 'DURC', name: 'DURC plain name', nameKey: null, descriptionKey: null, country: 'IT', criticality: patch.criticality ?? 'BLOCKING', isMandatory: true, requiresExpiry: true, legalReference: null, issuingAuthority: null, alertSteps: [] },
  status: 'APPROVED',
  reason: null,
  isBlocking: false,
  daysToExpiry: 20,
  override: null,
  document: doc({}),
  pendingRenewal: null,
  ...patch,
});

describe('DossierMatrixComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: screenProviders(messageSpy()) }));

  async function render(rows: DossierRow[]) {
    const fixture = TestBed.createComponent(DossierMatrixComponent);
    fixture.componentRef.setInput('rows', rows);
    await settle(fixture);
    return fixture;
  }

  it('shows status, criticality and the expiry countdown of every requirement', async () => {
    const fixture = await render([
      row({ code: 'DURC' }),
      row({ code: 'ISO', criticality: 'WARNING', status: 'EXPIRED', isBlocking: true, reason: 'expired', daysToExpiry: -3, document: doc({ verificationStatus: 'EXPIRED', daysToExpiry: -3 }) }),
    ]);

    const rows = bodyRows(fixture.nativeElement);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('SUPPLIER_QUALIFICATION.STATUS.APPROVED');
    expect(rows[0].textContent).toContain('SUPPLIER_QUALIFICATION.CRITICALITY.BLOCKING');
    expect(rows[0].querySelector('[data-testid="expiry-tag"]')?.textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS');
    expect(rows[1].textContent).toContain('SUPPLIER_QUALIFICATION.STATUS.EXPIRED');
    expect(rows[1].textContent).toContain('SUPPLIER_QUALIFICATION.REASON.expired');
    expect(rows[1].querySelector('[data-testid="expiry-tag"]')?.textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.EXPIRED_DAYS_AGO');
    expect(rows[1].classList.contains('blocking-row')).toBe(true);
  });

  it('shows a requirement nobody answered as missing, with no review or history action', async () => {
    const fixture = await render([row({ status: 'MISSING', document: null, daysToExpiry: null, isBlocking: true, reason: 'missing' })]);

    const [missing] = bodyRows(fixture.nativeElement);
    expect(missing.textContent).toContain('SUPPLIER_QUALIFICATION.STATUS.MISSING');
    expect(missing.querySelector('[data-testid="review-button"]')).toBeNull();
    expect(missing.textContent).not.toContain('SUPPLIER_QUALIFICATION.DOSSIER.HISTORY');
  });

  it('offers the review of a document waiting for it and emits the row', async () => {
    const waiting = row({ status: 'PENDING_REVIEW', document: doc({ verificationStatus: 'PENDING_REVIEW' }) });
    const fixture = await render([waiting]);
    const reviewed = vi.fn();
    fixture.componentInstance.review.subscribe(reviewed);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="review-button"]')?.click();

    expect(reviewed).toHaveBeenCalledWith(waiting);
  });

  it('shows the empty message when no document is required', async () => {
    const fixture = await render([]);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_QUALIFICATION.DOSSIER.EMPTY');
  });
});

describe('dossier utils', () => {
  it('builds the countdown tag: green far ahead, orange within a month, today, red once expired', () => {
    expect(expiryTag(null)).toBeNull();
    expect(expiryTag(90)).toMatchObject({ color: 'green', key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_IN_DAYS', params: { days: 90 } });
    expect(expiryTag(30)?.color).toBe('orange');
    expect(expiryTag(0)).toMatchObject({ color: 'orange', key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRES_TODAY' });
    expect(expiryTag(-5)).toMatchObject({ color: 'red', key: 'SUPPLIER_QUALIFICATION.DOSSIER.EXPIRED_DAYS_AGO', params: { days: 5 } });
  });

  it('previews PDFs and images only', () => {
    expect(previewKind('application/pdf')).toBe('pdf');
    expect(previewKind('image/png')).toBe('image');
    expect(previewKind('application/zip')).toBeNull();
    expect(previewKind(null)).toBeNull();
  });
});

import { TestBed } from '@angular/core/testing';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { ComplianceDocument, DossierRow } from '@domain/supplier-portal/qualification.models';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, screenProviders, settle } from '../../../../testing/supplier-portal';
import { DocumentReviewDrawerComponent } from './document-review-drawer.component';
import { QualificationStore } from './qualification.store';

const pending = (patch: Partial<ComplianceDocument> = {}): ComplianceDocument => ({
  id: 'd-1',
  verificationStatus: 'PENDING_REVIEW',
  reference: 'REF-9',
  issuedAt: '2028-01-01',
  expiresAt: null,
  daysToExpiry: null,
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

const rowOf = (document: ComplianceDocument | null, requiresExpiry = true): DossierRow =>
  ({
    requirement: { id: 'r-1', code: 'DURC', name: 'DURC', nameKey: null, descriptionKey: null, country: 'IT', criticality: 'BLOCKING', isMandatory: true, requiresExpiry, legalReference: null, issuingAuthority: null, alertSteps: [] },
    status: 'PENDING_REVIEW',
    reason: null,
    isBlocking: true,
    daysToExpiry: null,
    override: null,
    document,
    pendingRenewal: null,
  }) as DossierRow;

describe('DocumentReviewDrawerComponent', () => {
  const api = {
    history: vi.fn(),
    previewDocument: vi.fn(),
    downloadDocument: vi.fn(),
    approveDocument: vi.fn(),
    rejectDocument: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.history.mockReturnValue(of([]));
    api.previewDocument.mockReturnValue(of(new Blob(['%PDF'], { type: 'application/pdf' })));
    api.approveDocument.mockReturnValue(of(pending({ verificationStatus: 'APPROVED' })));
    api.rejectDocument.mockReturnValue(of(pending({ verificationStatus: 'REJECTED' })));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), QualificationStore, { provide: QualificationApiService, useValue: api }] });
  });

  afterEach(() => vi.restoreAllMocks());

  async function open(row: DossierRow | null) {
    const fixture = TestBed.createComponent(DocumentReviewDrawerComponent);
    fixture.componentRef.setInput('supplierId', 's-1');
    fixture.componentRef.setInput('row', row);
    await settle(fixture);
    return fixture;
  }

  it('fetches the file with the HTTP client and keeps a PDF as an inline preview', async () => {
    const fixture = await open(rowOf(pending()));

    expect(api.previewDocument).toHaveBeenCalledWith('d-1');
    expect(fixture.componentInstance.previewState()).toBe('ready');
    expect(fixture.componentInstance.kind()).toBe('pdf');
    expect(fixture.componentInstance.objectUrl()).toBe('blob:preview');
  });

  it('does not preview a document without a file or of a type the browser cannot show', async () => {
    const noFile = await open(rowOf(pending({ hasFile: false })));
    expect(noFile.componentInstance.previewState()).toBe('unsupported');
    expect(api.previewDocument).not.toHaveBeenCalled();

    api.previewDocument.mockReturnValue(of(new Blob(['zip'], { type: 'application/zip' })));
    const zip = await open(rowOf(pending({ mimeType: 'application/zip' })));
    expect(zip.componentInstance.previewState()).toBe('unsupported');
  });

  it('releases the object URL when the drawer is closed', async () => {
    const fixture = await open(rowOf(pending()));
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    fixture.componentInstance.close();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(fixture.componentInstance.objectUrl()).toBeNull();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('refuses a rejection without a reason and never calls the API', async () => {
    const fixture = await open(rowOf(pending()));
    const component = fixture.componentInstance;
    component.startReject();

    component.reasonControl.setValue('   ');
    component.reject();

    expect(api.rejectDocument).not.toHaveBeenCalled();
    expect(component.reasonControl.touched).toBe(true);
    expect(component.reasonControl.invalid).toBe(true);
  });

  it('rejects with the reason and the reviewer notes, then reports the decision', async () => {
    const fixture = await open(rowOf(pending()));
    const component = fixture.componentInstance;
    const decided = vi.fn();
    component.decided.subscribe(decided);
    component.startReject();
    component.reasonControl.setValue('Certificate is illegible');
    component.approveForm.controls.reviewerNotes.setValue('Ask again');

    component.reject();

    expect(api.rejectDocument).toHaveBeenCalledWith('d-1', { reason: 'Certificate is illegible', reviewerNotes: 'Ask again' });
    expect(decided).toHaveBeenCalledTimes(1);
  });

  it('requires an expiry date to approve a requirement that expires', async () => {
    const fixture = await open(rowOf(pending(), true));
    const component = fixture.componentInstance;

    component.approve();
    expect(api.approveDocument).not.toHaveBeenCalled();
    expect(component.approveForm.controls.expiresAt.hasError('required')).toBe(true);

    component.approveForm.controls.expiresAt.setValue('2029-01-01');
    component.approve();
    expect(api.approveDocument).toHaveBeenCalledWith('d-1', { reference: 'REF-9', issuedAt: '2028-01-01', expiresAt: '2029-01-01', reviewerNotes: null });
  });

  it('approves a requirement that does not expire without a date, and refuses an expiry before the issue date', async () => {
    const fixture = await open(rowOf(pending(), false));
    const component = fixture.componentInstance;

    component.approveForm.controls.expiresAt.setValue('2027-01-01');
    expect(component.approveForm.hasError('endsBeforeStart')).toBe(true);
    component.approve();
    expect(api.approveDocument).not.toHaveBeenCalled();

    component.approveForm.controls.expiresAt.setValue('');
    component.approve();
    expect(api.approveDocument).toHaveBeenCalledTimes(1);
  });

  it('has no decision for a document that was already decided', async () => {
    const fixture = await open(rowOf(pending({ verificationStatus: 'APPROVED' })));

    expect(fixture.componentInstance.reviewable()).toBe(false);
    fixture.componentInstance.approve();
    expect(api.approveDocument).not.toHaveBeenCalled();
  });
});

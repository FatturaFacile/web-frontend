import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierQualificationRepository } from '../data-access/repositories/supplier-qualification.repository';
import { DocumentUpload, Dossier, DossierDocument, DossierRow } from '../domain/qualification.model';
import { httpError, i18nStub } from '../testing/supplier-area-fixtures';
import { DossierStore } from './dossier.store';

function dossier(blocked: boolean): Dossier {
  const rows = [
    { requirement: { id: 'r1' }, status: 'APPROVED', isBlocking: false },
    { requirement: { id: 'r2' }, status: 'MISSING', isBlocking: true },
    { requirement: { id: 'r3' }, status: 'EXPIRED', isBlocking: false },
  ] as DossierRow[];
  return { rows, blockedWarning: { isBlocked: blocked } } as Dossier;
}

const upload: DocumentUpload = {
  requirementId: 'r2',
  file: new File(['x'], 'soa.pdf'),
  issuedAt: null,
  expiresAt: null,
  reference: null,
  notes: null,
};

describe('DossierStore', () => {
  let repository: Record<'dossier' | 'history' | 'upload' | 'file', ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    repository = { dossier: vi.fn(), history: vi.fn(), upload: vi.fn(), file: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        DossierStore,
        { provide: SupplierQualificationRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
  });

  it('loads the dossier and derives the blocked state and the rows that need action', async () => {
    repository.dossier.mockReturnValue(of(dossier(true)));
    const store = TestBed.inject(DossierStore);
    await store.load();
    expect(store.rows()).toHaveLength(3);
    expect(store.isBlocked()).toBe(true);
    expect(store.actionable().map((row) => row.requirement.id)).toEqual(['r2', 'r3']);
  });

  it('keeps an error text and no dossier when loading fails', async () => {
    repository.dossier.mockReturnValue(throwError(() => httpError(403)));
    const store = TestBed.inject(DossierStore);
    await store.load();
    expect(store.error()).toBe('SUPPLIER_AREA.ERROR.FORBIDDEN');
    expect(store.dossier()).toBeNull();
    expect(store.isBlocked()).toBe(false);
  });

  it('uploads and then reads the dossier again', async () => {
    repository.dossier.mockReturnValueOnce(of(dossier(true))).mockReturnValueOnce(of(dossier(false)));
    repository.upload.mockReturnValue(of({ id: 'new' } as DossierDocument));
    const store = TestBed.inject(DossierStore);
    await store.load();
    const outcome = await store.upload(upload);
    expect(outcome.ok).toBe(true);
    expect(store.isBlocked()).toBe(false);
    expect(store.uploading()).toBe(false);
  });

  it('does not call a stored file a failed upload when the second read fails', async () => {
    repository.dossier.mockReturnValue(throwError(() => httpError(500)));
    repository.upload.mockReturnValue(of({ id: 'new' } as DossierDocument));
    const store = TestBed.inject(DossierStore);
    expect((await store.upload(upload)).ok).toBe(true);
  });

  it('reports a refused upload with the server text', async () => {
    repository.upload.mockReturnValue(throwError(() => httpError(422, { detail: 'Not a PDF' })));
    const store = TestBed.inject(DossierStore);
    const outcome = await store.upload(upload);
    expect(outcome).toMatchObject({ ok: false, message: 'Not a PDF' });
    expect(store.uploading()).toBe(false);
  });

  it('loads the history of a requirement once and keeps it by requirement', async () => {
    repository.history.mockReturnValue(of([{ id: 'v1' } as DossierDocument]));
    const store = TestBed.inject(DossierStore);
    await store.loadHistory('r1');
    expect(store.history()['r1']).toHaveLength(1);
    expect(store.historyLoading()).toBeNull();
  });

  it('downloads a version and reports a failed download', async () => {
    repository.file.mockReturnValue(of(new HttpResponse<Blob>({ body: null, headers: new HttpHeaders() })));
    const store = TestBed.inject(DossierStore);
    const version = { id: 'v1', originalName: 'durc.pdf' } as DossierDocument;
    expect((await store.download(version)).ok).toBe(true);
    repository.file.mockReturnValue(throwError(() => httpError(500)));
    expect((await store.download(version)).ok).toBe(false);
  });
});

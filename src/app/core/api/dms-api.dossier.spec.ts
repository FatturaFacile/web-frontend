import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { DmsApiService } from './dms-api.service';

describe('DmsApiService — dossiers, search, versions and vault', () => {
  let service: DmsApiService;
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [DmsApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DmsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('searches with keywords, arrays and filters and drops the empty ones', () => {
    service
      .searchDocuments({
        q: 'scadenza',
        tags: ['urgent', 'q4'],
        signature_status: 'signed',
        date_from: '2028-01-01',
        document_type: '',
        folder_id: undefined,
        per_page: 10,
      })
      .subscribe((response) => {
        expect(response.meta.terms).toEqual(['scadenza']);
      });

    const request = http.expectOne((r) => r.url === `${base}/dms/search`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('q')).toBe('scadenza');
    expect(request.request.params.getAll('tags[]')).toEqual(['urgent', 'q4']);
    expect(request.request.params.get('signature_status')).toBe('signed');
    expect(request.request.params.get('date_from')).toBe('2028-01-01');
    expect(request.request.params.has('document_type')).toBe(false);
    expect(request.request.params.has('folder_id')).toBe(false);
    request.flush({ success: true, message: '', data: [], meta: { current_page: 1, last_page: 1, per_page: 10, total: 0, terms: ['scadenza'] } });
  });

  it('lists the documents, the summary and the entity types of a dossier', () => {
    service.getDossierDocuments('contact', 'c-1', { q: 'x', page: 2 }).subscribe();
    const documents = http.expectOne((r) => r.url === `${base}/dms/dossiers/contact/c-1/documents`);
    expect(documents.request.params.get('page')).toBe('2');
    documents.flush({ success: true, message: '', data: [], meta: { current_page: 2, last_page: 2, per_page: 10, total: 11 } });

    service.getDossierSummary('contact', 'c-1').subscribe((response) => expect(response.data.document_count).toBe(3));
    http.expectOne(`${base}/dms/dossiers/contact/c-1/summary`).flush({ success: true, message: '', data: { document_count: 3 } });

    service.getDossierEntityTypes().subscribe((response) => expect(response.data).toContain('supplier'));
    http.expectOne(`${base}/dms/dossiers`).flush({ success: true, message: '', data: ['contact', 'supplier'] });
  });

  it('uploads a file into a dossier as multipart with its options and reports progress', () => {
    const file = new File(['body'], 'contract.pdf', { type: 'application/pdf' });

    service
      .uploadToDossier('supplier', 's-1', file, {
        document_type: 'contract',
        is_confidential: true,
        tag_ids: ['t1', 't2'],
        allow_duplicate: true,
        comment: 'signed copy',
      })
      .subscribe();

    const request = http.expectOne(`${base}/dms/dossiers/supplier/s-1/documents`);
    const body = request.request.body as FormData;

    expect(request.request.method).toBe('POST');
    expect(request.request.reportProgress).toBe(true);
    expect((body.get('files[]') as File).name).toBe('contract.pdf');
    expect(body.get('document_type')).toBe('contract');
    expect(body.get('is_confidential')).toBe('1');
    expect(body.getAll('tag_ids[]')).toEqual(['t1', 't2']);
    expect(body.get('allow_duplicate')).toBe('1');
    expect(body.get('comment')).toBe('signed copy');
    request.flush({ success: true, message: '', data: [] });
  });

  it('does not send options that were not chosen', () => {
    service.uploadToDossier('contact', 'c-1', new File(['x'], 'a.txt')).subscribe();

    const body = http.expectOne(`${base}/dms/dossiers/contact/c-1/documents`).request.body as FormData;

    expect(body.has('document_type')).toBe(false);
    expect(body.has('is_confidential')).toBe(false);
    expect(body.has('allow_duplicate')).toBe(false);
  });

  it('restores a version, with the change note when there is one', () => {
    service.restoreVersion('d-1', 'v-1', 'Back to the approved text').subscribe();
    const withNote = http.expectOne(`${base}/dms/documents/d-1/versions/v-1/restore`);
    expect(withNote.request.method).toBe('POST');
    expect(withNote.request.body).toEqual({ comment: 'Back to the approved text' });
    withNote.flush({ success: true, message: '', data: {} });

    service.restoreVersion('d-1', 'v-2').subscribe();
    const withoutNote = http.expectOne(`${base}/dms/documents/d-1/versions/v-2/restore`);
    expect(withoutNote.request.body).toEqual({});
    withoutNote.flush({ success: true, message: '', data: {} });
  });

  it('compares two versions by number', () => {
    service.compareVersions('d-1', 1, 3).subscribe((response) => expect(response.data.size_delta).toBe(5));

    const request = http.expectOne((r) => r.url === `${base}/dms/documents/d-1/versions/compare`);
    expect(request.request.params.get('from')).toBe('1');
    expect(request.request.params.get('to')).toBe('3');
    request.flush({ success: true, message: '', data: { size_delta: 5 } });
  });

  it('fetches the preview of a version as a blob', () => {
    service.previewVersion('d-1', 'v-1').subscribe((blob) => expect(blob.size).toBe(3));

    const request = http.expectOne(`${base}/dms/documents/d-1/versions/v-1/preview`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf']));
  });

  it('reads the storage usage and changes the quota', () => {
    service.getStorageUsage().subscribe((response) => expect(response.data.physical_bytes).toBe(10));
    http.expectOne(`${base}/dms/storage`).flush({ success: true, message: '', data: { physical_bytes: 10 } });

    service.updateStorageQuota(null).subscribe();
    const update = http.expectOne(`${base}/dms/storage`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ quota_bytes: null });
    update.flush({ success: true, message: '', data: {} });
  });
});

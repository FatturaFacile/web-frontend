import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { DmsApiService } from './dms-api.service';
import {
  DmsPlaceLegalHoldRequest,
  DmsStoreDocumentRequest,
  DmsStoreFolderRequest,
  DmsStoreRetentionPolicyRequest,
} from '../models';

describe('DmsApiService', () => {
  let service: DmsApiService;
  let httpTesting: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DmsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DmsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('fetches documents list with filters', () => {
    service
      .getDocuments({ search: 'Contratto', status: 'published', page: 1, per_page: 20 })
      .subscribe((res) => {
        expect(res.data.length).toBe(1);
        expect(res.data[0].title).toBe('Contratto Fornitura 2026');
      });

    const req = httpTesting.expectOne((r) => r.url === `${base}/dms/documents`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('search')).toBe('Contratto');
    expect(req.request.params.get('status')).toBe('published');

    req.flush({
      success: true,
      data: [{ id: 'doc-1', title: 'Contratto Fornitura 2026', status: 'published', legal_hold: false }],
      meta: { current_page: 1, total: 1 },
    });
  });

  it('creates a new document in DMS', () => {
    const payload: DmsStoreDocumentRequest = {
      title: 'Fattura Immediata 102',
      document_type: 'Invoice',
      folder_id: 'folder-1',
      file: new File(['pdf'], 'fattura.pdf', { type: 'application/pdf' }),
    };

    service.createDocument(payload).subscribe((res) => {
      expect(res.data.id).toBe('doc-102');
      expect(res.data.title).toBe(payload.title);
    });

    const req = httpTesting.expectOne(`${base}/dms/documents`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect((body.get('file') as File).name).toBe('fattura.pdf');
    expect(body.get('title')).toBe('Fattura Immediata 102');
    expect(body.get('folder_id')).toBe('folder-1');

    req.flush({ success: true, data: { id: 'doc-102', title: payload.title, status: 'draft', legal_hold: false } });
  });

  it('handles check-out and check-in lifecycle', () => {
    service.checkOutDocument('doc-1', { note: 'Aggiornamento clausole' }).subscribe((res) => {
      expect(res.data.checked_out_by).toBe('user-me');
    });

    const reqOut = httpTesting.expectOne(`${base}/dms/documents/doc-1/check-out`);
    expect(reqOut.request.method).toBe('POST');
    expect(reqOut.request.body).toEqual({ note: 'Aggiornamento clausole' });
    reqOut.flush({ success: true, data: { id: 'doc-1', checked_out_by: 'user-me' } });

    service
      .checkInDocument('doc-1', { file: new File(['v2'], 'doc_v2.pdf'), comment: 'Seconda versione' })
      .subscribe((res) => {
        expect(res.data.version_number).toBe(2);
      });

    const reqIn = httpTesting.expectOne(`${base}/dms/documents/doc-1/check-in`);
    expect(reqIn.request.method).toBe('POST');
    const inBody = reqIn.request.body as FormData;
    expect((inBody.get('file') as File).name).toBe('doc_v2.pdf');
    expect(inBody.get('comment')).toBe('Seconda versione');
    reqIn.flush({
      success: true,
      data: { id: 'v2', document_id: 'doc-1', version_number: 2, sha256: 'sha256-hash' },
    });
  });

  it('places and releases legal hold', () => {
    const payload: DmsPlaceLegalHoldRequest = {
      reason: 'Audit tributario Agenzia Entrate',
    };

    service.placeLegalHold('doc-1', payload).subscribe((res) => {
      expect(res.data.legal_hold).toBe(true);
    });

    const reqHold = httpTesting.expectOne(`${base}/dms/documents/doc-1/legal-hold`);
    expect(reqHold.request.method).toBe('POST');
    reqHold.flush({ success: true, data: { id: 'doc-1', legal_hold: true } });

    service.releaseLegalHold('doc-1').subscribe((res) => {
      expect(res.data.legal_hold).toBe(false);
    });

    const reqRelease = httpTesting.expectOne(`${base}/dms/documents/doc-1/legal-hold`);
    expect(reqRelease.request.method).toBe('DELETE');
    reqRelease.flush({ success: true, data: { id: 'doc-1', legal_hold: false } });
  });

  it('manages folders and retention policies', () => {
    const folderPayload: DmsStoreFolderRequest = {
      name: 'Fatture Passive 2026',
      access_roles: ['accountant', 'admin'],
    };

    service.createFolder(folderPayload).subscribe((res) => {
      expect(res.data.id).toBe('fld-1');
    });

    const reqFld = httpTesting.expectOne(`${base}/dms/folders`);
    expect(reqFld.request.method).toBe('POST');
    reqFld.flush({ success: true, data: { id: 'fld-1', ...folderPayload } });

    const retPayload: DmsStoreRetentionPolicyRequest = {
      name: 'Conservazione Fiscale 10 Anni',
      document_type: 'Invoice',
      retention_months: 120,
      action: 'archive',
      is_active: true,
    };

    service.createRetentionPolicy(retPayload).subscribe((res) => {
      expect(res.data.id).toBe('ret-1');
    });

    const reqRet = httpTesting.expectOne(`${base}/dms/retention-policies`);
    expect(reqRet.request.method).toBe('POST');
    reqRet.flush({ success: true, data: { id: 'ret-1', ...retPayload } });
  });

  it('covers document CRUD, versions, links, extractions, folders, tags, and retention', () => {
    service.getDocuments().subscribe();
    httpTesting.expectOne(`${base}/dms/documents`).flush({ success: true, data: [], meta: {} });

    service.getDocument('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1`).flush({ success: true, data: {} });

    service
      .createDocument({
        title: 'Doc',
        file: new File(['x'], 'doc.pdf'),
        description: 'desc',
        comment: 'c',
        allow_duplicate: false,
      })
      .subscribe();
    const createReq = httpTesting.expectOne(`${base}/dms/documents`);
    expect((createReq.request.body as FormData).get('allow_duplicate')).toBe('0');
    createReq.flush({ success: true, data: {} });

    service
      .createDocument({
        title: 'Doc2',
        file: new File(['x'], 'doc2.pdf'),
        allow_duplicate: true,
      })
      .subscribe();
    const createReq2 = httpTesting.expectOne(`${base}/dms/documents`);
    expect((createReq2.request.body as FormData).get('allow_duplicate')).toBe('1');
    createReq2.flush({ success: true, data: {} });

    service.updateDocument('d1', { title: 'Updated' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1`).request.method).toBe('PUT');

    service.deleteDocument('d1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1`).request.method).toBe('DELETE');

    service.getDuplicates({ sha256: 'abc' }).subscribe();
    const dupReq = httpTesting.expectOne((r) => r.url === `${base}/dms/documents/duplicates`);
    expect(dupReq.request.params.get('sha256')).toBe('abc');
    dupReq.flush({ success: true, data: [] });

    service.getDuplicates().subscribe();
    httpTesting.expectOne(`${base}/dms/documents/duplicates`).flush({ success: true, data: [] });

    service.importAttachment({ attachment_id: 'att-1' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/import-attachment`).request.method).toBe('POST');

    service.checkOutDocument('d1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/check-out`).request.body).toEqual({});

    service.checkInDocument('d1', {}).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/check-in`).request.method).toBe('POST');

    service.cancelCheckOut('d1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/check-out`).request.method).toBe('DELETE');

    service.getDocumentAuditTrail('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/audit-trail`).flush({ success: true, data: [] });

    service.getDocumentVersions('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/versions`).flush({ success: true, data: [] });

    service
      .createDocumentVersion('d1', { file: new File(['v3'], 'v3.pdf'), comment: 'v3' })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/versions`).request.method).toBe('POST');

    service
      .createDocumentVersion('d1', { file: new File(['v4'], 'v4.pdf') })
      .subscribe();
    const v4Req = httpTesting.expectOne(`${base}/dms/documents/d1/versions`);
    expect((v4Req.request.body as FormData).has('comment')).toBe(false);
    v4Req.flush({ success: true, data: {} });

    service.downloadVersion('d1', 'v1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/versions/v1/download`).request.responseType).toBe('blob');

    service.verifyVersion('d1', 'v1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/versions/v1/verify`).flush({ success: true, data: {} });

    service.getDocumentLinks('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/links`).flush({ success: true, data: [] });

    service.linkDocument('d1', { target_type: 'invoice', target_id: 'inv1' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/links`).request.method).toBe('POST');

    service.removeLink('d1', 'lnk1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/links/lnk1`).request.method).toBe('DELETE');

    service.getDocumentExtractions('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/extractions`).flush({ success: true, data: [] });

    service.confirmExtraction('ext1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/extractions/ext1/confirm`).request.body).toEqual({});

    service.rejectExtraction('ext1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/extractions/ext1/reject`).request.method).toBe('POST');

    service.getFolders().subscribe();
    httpTesting.expectOne(`${base}/dms/folders`).flush({ success: true, data: [] });

    service.updateFolder('f1', { name: 'F2' }).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/folders/f1`).request.method).toBe('PUT');

    service.deleteFolder('f1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/folders/f1`).request.method).toBe('DELETE');

    service.getTags().subscribe();
    httpTesting.expectOne(`${base}/dms/tags`).flush({ success: true, data: [] });

    service.createTag({ name: 'Urgent' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/tags`).request.method).toBe('POST');

    service.deleteTag('t1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/tags/t1`).request.method).toBe('DELETE');

    service.getRetentionPolicies().subscribe();
    httpTesting.expectOne(`${base}/dms/retention-policies`).flush({ success: true, data: [] });

    service.updateRetentionPolicy('r1', { is_active: false }).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/retention-policies/r1`).request.method).toBe('PUT');

    service.deleteRetentionPolicy('r1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/retention-policies/r1`).request.method).toBe('DELETE');
  });

  it('covers dossiers, search, AI settings, approvals, OCR, and preservation chain', () => {
    service.searchDocuments({ q: 'tax', tags: ['a', 'b'], page: undefined }).subscribe();
    const searchReq = httpTesting.expectOne((r) => r.url === `${base}/dms/search`);
    expect(searchReq.request.params.getAll('tags[]')).toEqual(['a', 'b']);
    searchReq.flush({ success: true, data: [], meta: {} });

    service.getDossierEntityTypes().subscribe();
    httpTesting.expectOne(`${base}/dms/dossiers`).flush({ success: true, data: [] });

    service.getDossierDocuments('contact', 'c1').subscribe();
    httpTesting.expectOne(`${base}/dms/dossiers/contact/c1/documents`).flush({ success: true, data: [], meta: {} });

    service.getDossierSummary('contact', 'c1').subscribe();
    httpTesting.expectOne(`${base}/dms/dossiers/contact/c1/summary`).flush({ success: true, data: {} });

    service
      .uploadToDossier('contact', 'c1', new File(['x'], 'a.pdf'), {
        document_type: 'id',
        folder_id: 'f1',
        comment: 'ok',
        is_confidential: true,
        allow_duplicate: true,
        tag_ids: ['t1'],
      })
      .subscribe();
    const upReq = httpTesting.expectOne(`${base}/dms/dossiers/contact/c1/documents`);
    expect(upReq.request.reportProgress).toBe(true);
    upReq.flush({ success: true, data: [] });

    service
      .uploadToDossier('contact', 'c1', new File(['y'], 'b.pdf'), { is_confidential: false })
      .subscribe();
    const upBare = httpTesting.expectOne(`${base}/dms/dossiers/contact/c1/documents`);
    expect((upBare.request.body as FormData).get('is_confidential')).toBe('0');
    upBare.flush({ success: true, data: [] });

    service.uploadToDossier('contact', 'c1', new File(['z'], 'c.pdf')).subscribe();
    const upDefault = httpTesting.expectOne(`${base}/dms/dossiers/contact/c1/documents`);
    expect((upDefault.request.body as FormData).has('is_confidential')).toBe(false);
    upDefault.flush({ success: true, data: [] });

    service.restoreVersion('d1', 'v1', 'restore').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/versions/v1/restore`).request.body).toEqual({
      comment: 'restore',
    });

    service.restoreVersion('d1', 'v2').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/versions/v2/restore`).request.body).toEqual({});

    service.compareVersions('d1', 1, 2).subscribe();
    const cmpReq = httpTesting.expectOne((r) => r.url === `${base}/dms/documents/d1/versions/compare`);
    expect(cmpReq.request.params.get('from')).toBe('1');
    cmpReq.flush({ success: true, data: {} });

    service.previewVersion('d1', 'v1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/versions/v1/preview`).request.responseType).toBe('blob');

    service.getStorageUsage().subscribe();
    httpTesting.expectOne(`${base}/dms/storage`).flush({ success: true, data: {} });

    service.updateStorageQuota(1024).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/storage`).request.body).toEqual({ quota_bytes: 1024 });

    service.getAiSettings().subscribe();
    httpTesting.expectOne(`${base}/dms/ai-settings`).flush({ success: true, data: {} });

    service.updateAiSettings({ auto_ocr: true } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/ai-settings`).request.method).toBe('PUT');

    service.getApprovalTemplates(true).subscribe();
    const tplReq = httpTesting.expectOne((r) => r.url === `${base}/dms/approval-templates`);
    expect(tplReq.request.params.get('active')).toBe('1');
    tplReq.flush({ success: true, data: [] });

    service.getApprovalTemplates(false).subscribe();
    httpTesting.expectOne(`${base}/dms/approval-templates`).flush({ success: true, data: [] });

    service.createApprovalTemplate({ name: 'T1' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-templates`).request.method).toBe('POST');

    service.updateApprovalTemplate('t1', { name: 'T2' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-templates/t1`).request.method).toBe('PUT');

    service.deleteApprovalTemplate('t1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-templates/t1`).request.method).toBe('DELETE');

    service.getApprovalRequests({ status: 'pending' } as never).subscribe();
    const arReq = httpTesting.expectOne((r) => r.url === `${base}/dms/approval-requests`);
    expect(arReq.request.params.get('status')).toBe('pending');
    arReq.flush({ success: true, data: [], meta: {} });

    service.getApprovalRequests().subscribe();
    httpTesting.expectOne(`${base}/dms/approval-requests`).flush({ success: true, data: [], meta: {} });

    service.requestApproval('d1', { template_id: 't1' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/approval-requests`).request.method).toBe('POST');

    service.approveApprovalRequest('ar1', 'ok').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-requests/ar1/approve`).request.body).toEqual({
      comment: 'ok',
    });

    service.approveApprovalRequest('ar2').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-requests/ar2/approve`).request.body).toEqual({});

    service.rejectApprovalRequest('ar1', 'no').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-requests/ar1/reject`).request.body).toEqual({
      comment: 'no',
    });

    service.cancelApprovalRequest('ar1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/approval-requests/ar1/cancel`).request.method).toBe('POST');

    service.queueOcr('d1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/documents/d1/ocr`).request.method).toBe('POST');

    service.getOcrJobs('d1', true).subscribe();
    const ocrReq = httpTesting.expectOne((r) => r.url === `${base}/dms/documents/d1/ocr`);
    expect(ocrReq.request.params.get('include_text')).toBe('1');
    ocrReq.flush({ success: true, data: [] });

    service.getOcrJobs('d1').subscribe();
    httpTesting.expectOne(`${base}/dms/documents/d1/ocr`).flush({ success: true, data: [] });

    service.retryOcrJob('j1').subscribe();
    expect(httpTesting.expectOne(`${base}/dms/ocr-jobs/j1/retry`).request.method).toBe('POST');

    service.getPreservationChain().subscribe();
    httpTesting.expectOne(`${base}/dms/preservation-chain`).flush({ success: true, data: [] });

    service.getPreservationChainStatus().subscribe();
    httpTesting.expectOne(`${base}/dms/preservation-chain/status`).flush({ success: true, data: {} });

    service.verifyPreservationChain().subscribe();
    httpTesting.expectOne(`${base}/dms/preservation-chain/verify`).flush({ success: true, data: {} });

    service.anchorPreservationChain().subscribe();
    expect(httpTesting.expectOne(`${base}/dms/preservation-chain/anchor`).request.method).toBe('POST');
  });
});

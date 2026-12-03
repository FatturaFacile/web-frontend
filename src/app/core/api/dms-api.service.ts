import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  DmsAiSettingsResource,
  DmsApprovalParams,
  DmsApprovalRequestResource,
  DmsApprovalTemplateResource,
  DmsOcrJobResource,
  DmsPreservationChainLink,
  DmsPreservationChainStatus,
  DmsPreservationChainVerification,
  DmsRequestApprovalRequest,
  DmsSaveApprovalTemplateRequest,
  DmsAuditEntry,
  DmsCheckInRequest,
  DmsCheckOutRequest,
  DmsStoreVersionRequest,
  DmsConfirmExtractionRequest,
  DmsDocumentParams,
  DmsDocumentResource,
  DmsDocumentVersionResource,
  DmsDossierSummary,
  DmsDossierUploadOptions,
  DmsDossierUploadResult,
  DmsExtractionResource,
  DmsFolderResource,
  DmsImportAttachmentRequest,
  DmsLinkDocumentRequest,
  DmsPlaceLegalHoldRequest,
  DmsResolvedLink,
  DmsRetentionPolicyResource,
  DmsSearchParams,
  DmsSearchResponse,
  DmsStorageUsage,
  DmsStoreDocumentRequest,
  DmsStoreFolderRequest,
  DmsStoreRetentionPolicyRequest,
  DmsStoreTagRequest,
  DmsTagResource,
  DmsUpdateAiSettingRequest,
  DmsUpdateDocumentRequest,
  DmsVersionComparison,
  PaginatedResponse,
} from '../models';
import { toHttpParams } from '../http/laravel-http.utils';

@Service()
export class DmsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  // --- DOCUMENTS ---
  getDocuments(params?: DmsDocumentParams): Observable<PaginatedResponse<DmsDocumentResource>> {
    return this.http.get<PaginatedResponse<DmsDocumentResource>>(`${this.base}/dms/documents`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  getDocument(id: string): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.get<ApiResponse<DmsDocumentResource>>(`${this.base}/dms/documents/${id}`);
  }

  createDocument(payload: DmsStoreDocumentRequest): Observable<ApiResponse<DmsDocumentResource>> {
    const body = new FormData();
    body.append('title', payload.title);
    body.append('file', payload.file, payload.file.name);
    for (const key of ['folder_id', 'description', 'document_type', 'comment'] as const) {
      const value = payload[key];
      if (value) {
        body.append(key, value);
      }
    }
    if (payload.allow_duplicate !== undefined) {
      body.append('allow_duplicate', payload.allow_duplicate ? '1' : '0');
    }
    return this.http.post<ApiResponse<DmsDocumentResource>>(`${this.base}/dms/documents`, body);
  }

  updateDocument(
    id: string,
    payload: DmsUpdateDocumentRequest,
  ): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.put<ApiResponse<DmsDocumentResource>>(`${this.base}/dms/documents/${id}`, payload);
  }

  deleteDocument(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/documents/${id}`);
  }

  getDuplicates(params?: { sha256?: string; title?: string }): Observable<ApiResponse<DmsDocumentResource[]>> {
    return this.http.get<ApiResponse<DmsDocumentResource[]>>(`${this.base}/dms/documents/duplicates`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  importAttachment(payload: DmsImportAttachmentRequest): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.post<ApiResponse<DmsDocumentResource>>(
      `${this.base}/dms/documents/import-attachment`,
      payload,
    );
  }

  // --- CHECK-OUT / CHECK-IN ---
  checkOutDocument(
    id: string,
    payload?: DmsCheckOutRequest,
  ): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.post<ApiResponse<DmsDocumentResource>>(
      `${this.base}/dms/documents/${id}/check-out`,
      payload || {},
    );
  }

  checkInDocument(
    id: string,
    payload: DmsCheckInRequest,
  ): Observable<ApiResponse<DmsDocumentVersionResource>> {
    const body = new FormData();
    if (payload.file) {
      body.append('file', payload.file, payload.file.name);
    }
    if (payload.comment) {
      body.append('comment', payload.comment);
    }
    return this.http.post<ApiResponse<DmsDocumentVersionResource>>(
      `${this.base}/dms/documents/${id}/check-in`,
      body,
    );
  }

  cancelCheckOut(id: string): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.delete<ApiResponse<DmsDocumentResource>>(
      `${this.base}/dms/documents/${id}/check-out`,
    );
  }

  // --- LEGAL HOLD ---
  placeLegalHold(
    id: string,
    payload: DmsPlaceLegalHoldRequest,
  ): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.post<ApiResponse<DmsDocumentResource>>(
      `${this.base}/dms/documents/${id}/legal-hold`,
      payload,
    );
  }

  releaseLegalHold(id: string): Observable<ApiResponse<DmsDocumentResource>> {
    return this.http.delete<ApiResponse<DmsDocumentResource>>(
      `${this.base}/dms/documents/${id}/legal-hold`,
    );
  }

  // --- AUDIT TRAIL ---
  getDocumentAuditTrail(id: string): Observable<ApiResponse<DmsAuditEntry[]>> {
    return this.http.get<ApiResponse<DmsAuditEntry[]>>(`${this.base}/dms/documents/${id}/audit-trail`);
  }

  // --- VERSIONS ---
  getDocumentVersions(id: string): Observable<ApiResponse<DmsDocumentVersionResource[]>> {
    return this.http.get<ApiResponse<DmsDocumentVersionResource[]>>(
      `${this.base}/dms/documents/${id}/versions`,
    );
  }

  createDocumentVersion(
    id: string,
    payload: DmsStoreVersionRequest,
  ): Observable<ApiResponse<DmsDocumentVersionResource>> {
    const body = new FormData();
    body.append('file', payload.file, payload.file.name);
    if (payload.comment) {
      body.append('comment', payload.comment);
    }
    return this.http.post<ApiResponse<DmsDocumentVersionResource>>(
      `${this.base}/dms/documents/${id}/versions`,
      body,
    );
  }

  // --- DOSSIERS, SEARCH, VERSIONS AND VAULT (issue 210) ---
  /** Full-text search (keywords inside the OCR text and metadata) with excerpts and filters. */
  searchDocuments(params: DmsSearchParams): Observable<DmsSearchResponse> {
    return this.http.get<DmsSearchResponse>(`${this.base}/dms/search`, { params: this.searchParams(params) });
  }

  /** Aliases of the business records that can hold a digital dossier. */
  getDossierEntityTypes(): Observable<ApiResponse<string[]>> {
    return this.http.get<ApiResponse<string[]>>(`${this.base}/dms/dossiers`);
  }

  getDossierDocuments(type: string, id: string, params: DmsSearchParams = {}): Observable<DmsSearchResponse> {
    return this.http.get<DmsSearchResponse>(`${this.base}/dms/dossiers/${type}/${id}/documents`, {
      params: this.searchParams(params),
    });
  }

  getDossierSummary(type: string, id: string): Observable<ApiResponse<DmsDossierSummary>> {
    return this.http.get<ApiResponse<DmsDossierSummary>>(`${this.base}/dms/dossiers/${type}/${id}/summary`);
  }

  /**
   * Uploads one file into a dossier. The events carry the upload progress; the final response lists the file as
   * created, duplicate (already stored) or quota_exceeded.
   */
  uploadToDossier(
    type: string,
    id: string,
    file: File,
    options: DmsDossierUploadOptions = {},
  ): Observable<HttpEvent<ApiResponse<DmsDossierUploadResult[]>>> {
    const body = new FormData();
    body.append('files[]', file, file.name);
    if (options.document_type) {
      body.append('document_type', options.document_type);
    }
    if (options.folder_id) {
      body.append('folder_id', options.folder_id);
    }
    if (options.comment) {
      body.append('comment', options.comment);
    }
    if (options.is_confidential !== undefined) {
      body.append('is_confidential', options.is_confidential ? '1' : '0');
    }
    if (options.allow_duplicate) {
      body.append('allow_duplicate', '1');
    }
    for (const tagId of options.tag_ids ?? []) {
      body.append('tag_ids[]', tagId);
    }
    return this.http.post<ApiResponse<DmsDossierUploadResult[]>>(
      `${this.base}/dms/dossiers/${type}/${id}/documents`,
      body,
      { observe: 'events', reportProgress: true },
    );
  }

  /** Rolls a document back: the old file becomes a new head version. */
  restoreVersion(
    id: string,
    versionId: string,
    comment?: string | null,
  ): Observable<ApiResponse<DmsDocumentVersionResource>> {
    return this.http.post<ApiResponse<DmsDocumentVersionResource>>(
      `${this.base}/dms/documents/${id}/versions/${versionId}/restore`,
      comment ? { comment } : {},
    );
  }

  compareVersions(id: string, from: number, to: number): Observable<ApiResponse<DmsVersionComparison>> {
    return this.http.get<ApiResponse<DmsVersionComparison>>(`${this.base}/dms/documents/${id}/versions/compare`, {
      params: new HttpParams().set('from', from).set('to', to),
    });
  }

  /** The file of a version for inline display (PDF and images). */
  previewVersion(id: string, versionId: string): Observable<Blob> {
    return this.http.get(`${this.base}/dms/documents/${id}/versions/${versionId}/preview`, {
      responseType: 'blob',
    });
  }

  getStorageUsage(): Observable<ApiResponse<DmsStorageUsage>> {
    return this.http.get<ApiResponse<DmsStorageUsage>>(`${this.base}/dms/storage`);
  }

  updateStorageQuota(quotaBytes: number | null): Observable<ApiResponse<DmsStorageUsage>> {
    return this.http.put<ApiResponse<DmsStorageUsage>>(`${this.base}/dms/storage`, { quota_bytes: quotaBytes });
  }

  private searchParams(params: DmsSearchParams): HttpParams {
    let result = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') {
        continue;
      }
      if (Array.isArray(value)) {
        for (const item of value) {
          result = result.append(`${key}[]`, String(item));
        }
      } else {
        result = result.set(key, String(value));
      }
    }
    return result;
  }

  downloadVersion(id: string, versionId: string): Observable<Blob> {
    return this.http.get(`${this.base}/dms/documents/${id}/versions/${versionId}/download`, {
      responseType: 'blob',
    });
  }

  verifyVersion(
    id: string,
    versionId: string,
  ): Observable<ApiResponse<{ is_valid: boolean; current_sha256: string; expected_sha256: string }>> {
    return this.http.get<
      ApiResponse<{ is_valid: boolean; current_sha256: string; expected_sha256: string }>
    >(`${this.base}/dms/documents/${id}/versions/${versionId}/verify`);
  }

  // --- LINKS ---
  getDocumentLinks(id: string): Observable<ApiResponse<DmsResolvedLink[]>> {
    return this.http.get<ApiResponse<DmsResolvedLink[]>>(`${this.base}/dms/documents/${id}/links`);
  }

  linkDocument(
    id: string,
    payload: DmsLinkDocumentRequest,
  ): Observable<ApiResponse<DmsResolvedLink>> {
    return this.http.post<ApiResponse<DmsResolvedLink>>(`${this.base}/dms/documents/${id}/links`, payload);
  }

  removeLink(id: string, linkId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/documents/${id}/links/${linkId}`);
  }

  // --- EXTRACTIONS (OCR / AI) ---
  getDocumentExtractions(id: string): Observable<ApiResponse<DmsExtractionResource[]>> {
    return this.http.get<ApiResponse<DmsExtractionResource[]>>(
      `${this.base}/dms/documents/${id}/extractions`,
    );
  }

  confirmExtraction(
    extractionId: string,
    payload?: DmsConfirmExtractionRequest,
  ): Observable<ApiResponse<DmsExtractionResource>> {
    return this.http.post<ApiResponse<DmsExtractionResource>>(
      `${this.base}/dms/extractions/${extractionId}/confirm`,
      payload || {},
    );
  }

  rejectExtraction(extractionId: string): Observable<ApiResponse<DmsExtractionResource>> {
    return this.http.post<ApiResponse<DmsExtractionResource>>(
      `${this.base}/dms/extractions/${extractionId}/reject`,
      {},
    );
  }

  // --- FOLDERS ---
  getFolders(): Observable<ApiResponse<DmsFolderResource[]>> {
    return this.http.get<ApiResponse<DmsFolderResource[]>>(`${this.base}/dms/folders`);
  }

  createFolder(payload: DmsStoreFolderRequest): Observable<ApiResponse<DmsFolderResource>> {
    return this.http.post<ApiResponse<DmsFolderResource>>(`${this.base}/dms/folders`, payload);
  }

  updateFolder(
    id: string,
    payload: Partial<DmsStoreFolderRequest>,
  ): Observable<ApiResponse<DmsFolderResource>> {
    return this.http.put<ApiResponse<DmsFolderResource>>(`${this.base}/dms/folders/${id}`, payload);
  }

  deleteFolder(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/folders/${id}`);
  }

  // --- TAGS ---
  getTags(): Observable<ApiResponse<DmsTagResource[]>> {
    return this.http.get<ApiResponse<DmsTagResource[]>>(`${this.base}/dms/tags`);
  }

  createTag(payload: DmsStoreTagRequest): Observable<ApiResponse<DmsTagResource>> {
    return this.http.post<ApiResponse<DmsTagResource>>(`${this.base}/dms/tags`, payload);
  }

  deleteTag(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/tags/${id}`);
  }

  // --- RETENTION POLICIES ---
  getRetentionPolicies(): Observable<ApiResponse<DmsRetentionPolicyResource[]>> {
    return this.http.get<ApiResponse<DmsRetentionPolicyResource[]>>(
      `${this.base}/dms/retention-policies`,
    );
  }

  createRetentionPolicy(
    payload: DmsStoreRetentionPolicyRequest,
  ): Observable<ApiResponse<DmsRetentionPolicyResource>> {
    return this.http.post<ApiResponse<DmsRetentionPolicyResource>>(
      `${this.base}/dms/retention-policies`,
      payload,
    );
  }

  updateRetentionPolicy(
    id: string,
    payload: Partial<DmsStoreRetentionPolicyRequest>,
  ): Observable<ApiResponse<DmsRetentionPolicyResource>> {
    return this.http.put<ApiResponse<DmsRetentionPolicyResource>>(
      `${this.base}/dms/retention-policies/${id}`,
      payload,
    );
  }

  deleteRetentionPolicy(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/retention-policies/${id}`);
  }

  // --- AI SETTINGS ---
  getAiSettings(): Observable<ApiResponse<DmsAiSettingsResource>> {
    return this.http.get<ApiResponse<DmsAiSettingsResource>>(`${this.base}/dms/ai-settings`);
  }

  updateAiSettings(
    payload: DmsUpdateAiSettingRequest,
  ): Observable<ApiResponse<DmsAiSettingsResource>> {
    return this.http.put<ApiResponse<DmsAiSettingsResource>>(`${this.base}/dms/ai-settings`, payload);
  }

  // --- APPROVALS ---
  getApprovalTemplates(activeOnly = false): Observable<ApiResponse<DmsApprovalTemplateResource[]>> {
    return this.http.get<ApiResponse<DmsApprovalTemplateResource[]>>(`${this.base}/dms/approval-templates`, {
      params: activeOnly ? { active: '1' } : undefined,
    });
  }

  createApprovalTemplate(payload: DmsSaveApprovalTemplateRequest): Observable<ApiResponse<DmsApprovalTemplateResource>> {
    return this.http.post<ApiResponse<DmsApprovalTemplateResource>>(`${this.base}/dms/approval-templates`, payload);
  }

  updateApprovalTemplate(
    id: string,
    payload: Partial<DmsSaveApprovalTemplateRequest>,
  ): Observable<ApiResponse<DmsApprovalTemplateResource>> {
    return this.http.put<ApiResponse<DmsApprovalTemplateResource>>(`${this.base}/dms/approval-templates/${id}`, payload);
  }

  deleteApprovalTemplate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/dms/approval-templates/${id}`);
  }

  getApprovalRequests(params?: DmsApprovalParams): Observable<PaginatedResponse<DmsApprovalRequestResource>> {
    return this.http.get<PaginatedResponse<DmsApprovalRequestResource>>(`${this.base}/dms/approval-requests`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  requestApproval(documentId: string, payload: DmsRequestApprovalRequest): Observable<ApiResponse<DmsApprovalRequestResource>> {
    return this.http.post<ApiResponse<DmsApprovalRequestResource>>(
      `${this.base}/dms/documents/${documentId}/approval-requests`,
      payload,
    );
  }

  approveApprovalRequest(id: string, comment?: string): Observable<ApiResponse<DmsApprovalRequestResource>> {
    return this.http.post<ApiResponse<DmsApprovalRequestResource>>(
      `${this.base}/dms/approval-requests/${id}/approve`,
      comment ? { comment } : {},
    );
  }

  rejectApprovalRequest(id: string, comment: string): Observable<ApiResponse<DmsApprovalRequestResource>> {
    return this.http.post<ApiResponse<DmsApprovalRequestResource>>(`${this.base}/dms/approval-requests/${id}/reject`, { comment });
  }

  cancelApprovalRequest(id: string): Observable<ApiResponse<DmsApprovalRequestResource>> {
    return this.http.post<ApiResponse<DmsApprovalRequestResource>>(`${this.base}/dms/approval-requests/${id}/cancel`, {});
  }

  // --- OCR ---
  queueOcr(documentId: string): Observable<ApiResponse<DmsOcrJobResource>> {
    return this.http.post<ApiResponse<DmsOcrJobResource>>(`${this.base}/dms/documents/${documentId}/ocr`, {});
  }

  getOcrJobs(documentId: string, includeText = false): Observable<ApiResponse<DmsOcrJobResource[]>> {
    return this.http.get<ApiResponse<DmsOcrJobResource[]>>(`${this.base}/dms/documents/${documentId}/ocr`, {
      params: includeText ? { include_text: '1' } : undefined,
    });
  }

  retryOcrJob(id: string): Observable<ApiResponse<DmsOcrJobResource>> {
    return this.http.post<ApiResponse<DmsOcrJobResource>>(`${this.base}/dms/ocr-jobs/${id}/retry`, {});
  }

  // --- PRESERVATION CHAIN ---
  getPreservationChain(): Observable<ApiResponse<DmsPreservationChainLink[]>> {
    return this.http.get<ApiResponse<DmsPreservationChainLink[]>>(`${this.base}/dms/preservation-chain`);
  }

  getPreservationChainStatus(): Observable<ApiResponse<DmsPreservationChainStatus>> {
    return this.http.get<ApiResponse<DmsPreservationChainStatus>>(`${this.base}/dms/preservation-chain/status`);
  }

  verifyPreservationChain(): Observable<ApiResponse<DmsPreservationChainVerification>> {
    return this.http.get<ApiResponse<DmsPreservationChainVerification>>(`${this.base}/dms/preservation-chain/verify`);
  }

  anchorPreservationChain(): Observable<ApiResponse<DmsPreservationChainLink[]>> {
    return this.http.post<ApiResponse<DmsPreservationChainLink[]>>(`${this.base}/dms/preservation-chain/anchor`, {});
  }
}

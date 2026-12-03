import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  BulkAudit,
  BulkCatalog,
  BulkDuplicateGroup,
  BulkDuplicateReview,
  BulkExportRequest,
  BulkFileFormat,
  BulkImportOptions,
  BulkImportUpload,
  BulkMergeRequest,
  BulkOperation,
  BulkOperationFilters,
  BulkPage,
  BulkPageMeta,
  BulkPreview,
  BulkPreviewRequest,
  BulkReviewAction,
  BulkRulesResponse,
  BulkRulesUpdateRequest,
  BulkUpdatePreview,
  BulkUpdateRequest,
  BULK_EMPTY_META,
} from '../models/bulk-operations.models';

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: Partial<BulkPageMeta>;
}

/** HTTP client of `/api/v1/bulk-operations`: the envelope is unwrapped, files come back as blobs. */
@Injectable({ providedIn: 'root' })
export class BulkOperationsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/bulk-operations`;

  // --- Catalog ---

  getCatalog(): Observable<BulkCatalog> {
    return this.http
      .get<ApiEnvelope<BulkCatalog>>(`${this.baseUrl}/entities`)
      .pipe(map((response) => response.data));
  }

  downloadTemplate(
    entity: string,
    format: BulkFileFormat,
    delimiter: string,
    bom: boolean,
    locale: string,
  ): Observable<Blob> {
    const params = new HttpParams()
      .set('format', format)
      .set('delimiter', delimiter)
      .set('bom', bom ? '1' : '0')
      .set('locale', locale);
    return this.http.get(`${this.baseUrl}/entities/${encodeURIComponent(entity)}/template`, {
      params,
      responseType: 'blob',
    });
  }

  // --- Import ---

  uploadImport(
    entity: string,
    file: File,
    options: { delimiter?: string; encoding?: string } = {},
  ): Observable<BulkImportUpload> {
    const form = new FormData();
    form.append('entity', entity);
    form.append('file', file);
    if (options.delimiter) {
      form.append('delimiter', options.delimiter);
    }
    if (options.encoding) {
      form.append('encoding', options.encoding);
    }
    return this.http
      .post<ApiEnvelope<BulkImportUpload>>(`${this.baseUrl}/imports`, form)
      .pipe(map((response) => response.data));
  }

  previewImport(id: string, request: BulkPreviewRequest): Observable<BulkPreview> {
    return this.http
      .post<ApiEnvelope<BulkPreview>>(`${this.baseUrl}/imports/${id}/preview`, request)
      .pipe(map((response) => response.data));
  }

  startImport(id: string, options: BulkImportOptions): Observable<BulkOperation> {
    return this.http
      .post<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/imports/${id}/start`, options)
      .pipe(map((response) => response.data));
  }

  // --- Operations ---

  listOperations(
    filters: Partial<BulkOperationFilters> = {},
    page = 1,
    perPage = 15,
  ): Observable<BulkPage<BulkOperation>> {
    let params = new HttpParams().set('page', page).set('per_page', perPage);
    if (filters.type) {
      params = params.set('type', filters.type);
    }
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.entity_type) {
      params = params.set('entity_type', filters.entity_type);
    }
    return this.http
      .get<ApiEnvelope<BulkOperation[]>>(`${this.baseUrl}/operations`, { params })
      .pipe(map((response) => toPage(response)));
  }

  getOperation(id: string): Observable<BulkOperation> {
    return this.http
      .get<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/operations/${id}`)
      .pipe(map((response) => response.data));
  }

  downloadErrorReport(id: string, format: BulkFileFormat): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/operations/${id}/error-report`, {
      params: new HttpParams().set('format', format),
      responseType: 'blob',
    });
  }

  downloadOutput(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/operations/${id}/download`, { responseType: 'blob' });
  }

  rollback(id: string): Observable<BulkOperation> {
    return this.http
      .post<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/operations/${id}/rollback`, {})
      .pipe(map((response) => response.data));
  }

  listDuplicateReviews(id: string): Observable<BulkDuplicateReview[]> {
    return this.http
      .get<ApiEnvelope<BulkDuplicateReview[]>>(`${this.baseUrl}/operations/${id}/duplicates`)
      .pipe(map((response) => response.data));
  }

  resolveDuplicateReview(
    id: string,
    reviewId: string,
    action: BulkReviewAction,
  ): Observable<BulkDuplicateReview> {
    return this.http
      .post<ApiEnvelope<BulkDuplicateReview>>(
        `${this.baseUrl}/operations/${id}/duplicates/${reviewId}/resolve`,
        { action },
      )
      .pipe(map((response) => response.data));
  }

  // --- Export and bulk update ---

  startExport(request: BulkExportRequest): Observable<BulkOperation> {
    return this.http
      .post<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/exports`, request)
      .pipe(map((response) => response.data));
  }

  previewBulkUpdate(request: BulkUpdateRequest): Observable<BulkUpdatePreview> {
    return this.http
      .post<ApiEnvelope<BulkUpdatePreview>>(`${this.baseUrl}/bulk-updates/preview`, request)
      .pipe(map((response) => response.data));
  }

  startBulkUpdate(request: BulkUpdateRequest): Observable<BulkOperation> {
    return this.http
      .post<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/bulk-updates`, request)
      .pipe(map((response) => response.data));
  }

  // --- Data quality ---

  getRules(entity: string): Observable<BulkRulesResponse> {
    return this.http
      .get<ApiEnvelope<BulkRulesResponse>>(`${this.baseUrl}/data-quality/rules`, {
        params: new HttpParams().set('entity', entity),
      })
      .pipe(map((response) => response.data));
  }

  saveRules(request: BulkRulesUpdateRequest): Observable<BulkRulesResponse> {
    return this.http
      .put<ApiEnvelope<BulkRulesResponse>>(`${this.baseUrl}/data-quality/rules`, request)
      .pipe(map((response) => response.data));
  }

  runAudit(entity: string): Observable<BulkAudit> {
    return this.http
      .get<ApiEnvelope<BulkAudit>>(`${this.baseUrl}/data-quality/audit`, {
        params: new HttpParams().set('entity', entity),
      })
      .pipe(map((response) => response.data));
  }

  listDuplicateGroups(
    entity: string,
    key: string,
    page = 1,
  ): Observable<BulkPage<BulkDuplicateGroup>> {
    const params = new HttpParams().set('entity', entity).set('key', key).set('page', page);
    return this.http
      .get<ApiEnvelope<BulkDuplicateGroup[]>>(`${this.baseUrl}/data-quality/duplicates`, { params })
      .pipe(map((response) => toPage(response)));
  }

  mergeDuplicates(request: BulkMergeRequest): Observable<BulkOperation> {
    return this.http
      .post<ApiEnvelope<BulkOperation>>(`${this.baseUrl}/data-quality/merge`, request)
      .pipe(map((response) => response.data));
  }
}

function toPage<T>(response: ApiEnvelope<T[]>): BulkPage<T> {
  return { data: response.data, meta: { ...BULK_EMPTY_META, ...(response.meta ?? {}) } };
}

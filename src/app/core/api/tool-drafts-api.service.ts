import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { toHttpParams } from '../http/http-params.utils';
import {
  ApiResponse,
  DraftToolId,
  PaginatedResponse,
  ToolDraft,
  ToolDraftInput,
  ToolDraftListParams,
  ToolDraftSummary,
  ToolDraftUpdateRequest,
} from '../models';

/** The per-user drafts of the utilities: kept by the API outside accounting. */
@Service()
export class ToolDraftsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/tools`;

  list(
    tool: DraftToolId,
    params?: ToolDraftListParams,
  ): Observable<PaginatedResponse<ToolDraftSummary>> {
    return this.http.get<PaginatedResponse<ToolDraftSummary>>(this.documents(tool), {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  get(tool: DraftToolId, id: string): Observable<ApiResponse<ToolDraft>> {
    return this.http.get<ApiResponse<ToolDraft>>(`${this.documents(tool)}/${id}`);
  }

  /** Validation errors are left to the caller, which shows them next to the draft. */
  create(tool: DraftToolId, request: ToolDraftInput): Observable<ApiResponse<ToolDraft>> {
    return this.http.post<ApiResponse<ToolDraft>>(this.documents(tool), request, {
      context: handleErrorsLocally(422),
    });
  }

  /** A stale `lock_version` (409) and validation errors are left to the caller, without a global message. */
  update(
    tool: DraftToolId,
    id: string,
    request: ToolDraftUpdateRequest,
  ): Observable<ApiResponse<ToolDraft>> {
    return this.http.put<ApiResponse<ToolDraft>>(`${this.documents(tool)}/${id}`, request, {
      context: handleErrorsLocally(409, 412, 422),
    });
  }

  delete(tool: DraftToolId, id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(`${this.documents(tool)}/${id}`);
  }

  private documents(tool: DraftToolId): string {
    return `${this.base}/${tool}/documents`;
  }
}

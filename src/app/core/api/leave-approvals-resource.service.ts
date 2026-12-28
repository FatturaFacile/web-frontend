import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  LmApprovalStep,
  LmRequest,
  CreateRequestDecisionRequest,
  LmChain,
  CreateApprovalChainRequest,
} from '../models/leave-approvals-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `LEAVE_APPROVALS_PAGE` screen. */
@Service()
export class LeaveApprovalsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/leave-management/approval-chains', ({ query }) =>
      this.listApprovalChains(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/leave-management/approval-chains', ({ body }) =>
      this.createApprovalChain(body as CreateApprovalChainRequest),
    ),
    resourceRoute('PUT', '/leave-management/approval-chains/{id}', ({ params, body }) =>
      this.updateApprovalChain(params['id'], body as CreateApprovalChainRequest),
    ),
    resourceRoute('DELETE', '/leave-management/approval-chains/{id}', ({ params }) =>
      this.deleteApprovalChain(params['id']),
    ),
    resourceRoute('GET', '/leave-management/approvals/pending', ({ query }) =>
      this.listApprovalsPending(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/leave-management/requests/{leave_request_id}', ({ params }) =>
      this.getRequest(params['leave_request_id']),
    ),
    resourceRoute(
      'POST',
      '/leave-management/requests/{leave_request_id}/decisions',
      ({ params, body }) =>
        this.createRequestDecision(
          params['leave_request_id'],
          body as CreateRequestDecisionRequest,
        ),
    ),
  ];

  /** Lists the approval steps that wait for the current user, as approver or as substitute. */
  listApprovalsPending(query: ResourcePageQuery = {}): Observable<ApiResponse<LmApprovalStep[]>> {
    return this.http.get<ApiResponse<LmApprovalStep[]>>(
      `${this.base}/leave-management/approvals/pending`,
      { params: toHttpParams(query) },
    );
  }

  /** Gets a request; the employee of the request and the managers may see it. */
  getRequest(leaveRequestId: string): Observable<ApiResponse<LmRequest>> {
    return this.http.get<ApiResponse<LmRequest>>(
      `${this.base}/leave-management/requests/${encodeURIComponent(leaveRequestId)}`,
    );
  }

  /** Approves or rejects the open approval step; only its approver or an active substitute may decide. */
  createRequestDecision(
    leaveRequestId: string,
    body: CreateRequestDecisionRequest,
  ): Observable<ApiResponse<LmRequest>> {
    return this.http.post<ApiResponse<LmRequest>>(
      `${this.base}/leave-management/requests/${encodeURIComponent(leaveRequestId)}/decisions`,
      body,
    );
  }

  /** Lists the approval chains by leave type. */
  listApprovalChains(query: ResourcePageQuery = {}): Observable<ApiResponse<LmChain[]>> {
    return this.http.get<ApiResponse<LmChain[]>>(`${this.base}/leave-management/approval-chains`, {
      params: toHttpParams(query),
    });
  }

  /** Creates the approval chain of a leave type (one to three steps). */
  createApprovalChain(body: CreateApprovalChainRequest): Observable<ApiResponse<LmChain>> {
    return this.http.post<ApiResponse<LmChain>>(
      `${this.base}/leave-management/approval-chains`,
      body,
    );
  }

  /** Replaces an approval chain and its steps. */
  updateApprovalChain(
    id: string,
    body: CreateApprovalChainRequest,
  ): Observable<ApiResponse<LmChain>> {
    return this.http.put<ApiResponse<LmChain>>(
      `${this.base}/leave-management/approval-chains/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes an approval chain; the requests in flight keep their steps. */
  deleteApprovalChain(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/leave-management/approval-chains/${encodeURIComponent(id)}`,
    );
  }
}

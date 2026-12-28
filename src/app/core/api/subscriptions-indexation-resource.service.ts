import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  SubscriptionsIndexationIndicesQuery,
  InflationIndex,
  CreateSubscriptionsIndexationIndexRequest,
  IndexationAdjustment,
  ProcessSubscriptionsIndexationRequest,
  IndexationProcessResult,
  Subscription,
  UpdateSubContractIndexationRequest,
  SubscriptionBillingCommonIndexationClause,
  IndexationSheet,
  ApplySubContractIndexationRequest,
} from '../models/subscriptions-indexation-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `SUBSCRIPTIONS_INDEXATION_PAGE` screen. */
@Service()
export class SubscriptionsIndexationResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/sub/contracts', ({ query }) =>
      this.listSubContracts(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/sub/contracts/{id}', ({ params }) => this.getSubContract(params['id'])),
    resourceRoute('PUT', '/sub/contracts/{id}/indexation', ({ params, body }) =>
      this.updateSubContractIndexation(params['id'], body as UpdateSubContractIndexationRequest),
    ),
    resourceRoute('POST', '/sub/contracts/{id}/indexation/apply', ({ params, body }) =>
      this.applySubContractIndexation(params['id'], body as ApplySubContractIndexationRequest),
    ),
    resourceRoute('GET', '/sub/contracts/{id}/indexation/preview', ({ params }) =>
      this.getSubContractIndexationPreview(params['id']),
    ),
    resourceRoute('GET', '/subscriptions/indexation/adjustments', ({ query }) =>
      this.listSubscriptionsIndexationAdjustments(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/subscriptions/indexation/indices', ({ query }) =>
      this.listSubscriptionsIndexationIndices(query as SubscriptionsIndexationIndicesQuery),
    ),
    resourceRoute('POST', '/subscriptions/indexation/indices', ({ body }) =>
      this.createSubscriptionsIndexationIndex(body as CreateSubscriptionsIndexationIndexRequest),
    ),
    resourceRoute('POST', '/subscriptions/indexation/process', ({ body }) =>
      this.processSubscriptionsIndexation(body as ProcessSubscriptionsIndexationRequest),
    ),
  ];

  /** Lists the recorded index values, latest month first, up to 240. */
  listSubscriptionsIndexationIndices(
    query: SubscriptionsIndexationIndicesQuery = {},
  ): Observable<ApiResponse<InflationIndex[]>> {
    return this.http.get<ApiResponse<InflationIndex[]>>(
      `${this.base}/subscriptions/indexation/indices`,
      { params: toHttpParams(query) },
    );
  }

  /** Records the value of an index for a month; recording again for the same month replaces the value. Send an "Idempotency-Key" header to make retries safe. */
  createSubscriptionsIndexationIndex(
    body: CreateSubscriptionsIndexationIndexRequest,
  ): Observable<ApiResponse<InflationIndex>> {
    return this.http.post<ApiResponse<InflationIndex>>(
      `${this.base}/subscriptions/indexation/indices`,
      body,
    );
  }

  /** Lists the price adjustments applied, with their recalculation sheet, latest effective day first, up to 200. */
  listSubscriptionsIndexationAdjustments(
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<IndexationAdjustment[]>> {
    return this.http.get<ApiResponse<IndexationAdjustment[]>>(
      `${this.base}/subscriptions/indexation/adjustments`,
      { params: toHttpParams(query) },
    );
  }

  /** Applies the adjustment of every subscription whose indexation day has come; the ones whose index is not published yet are reported as skipped. Send an "Idempotency-Key" header to make retries safe. */
  processSubscriptionsIndexation(
    body: ProcessSubscriptionsIndexationRequest,
  ): Observable<ApiResponse<IndexationProcessResult>> {
    return this.http.post<ApiResponse<IndexationProcessResult>>(
      `${this.base}/subscriptions/indexation/process`,
      body,
    );
  }

  /** Lists the subscriptions of the company, newest first. */
  listSubContracts(query: ResourcePageQuery = {}): Observable<ApiResponse<Subscription[]>> {
    return this.http.get<ApiResponse<Subscription[]>>(`${this.base}/sub/contracts`, {
      params: toHttpParams(query),
    });
  }

  /** Shows a subscription with its plan, lines and versions. */
  getSubContract(id: string): Observable<ApiResponse<Subscription>> {
    return this.http.get<ApiResponse<Subscription>>(
      `${this.base}/sub/contracts/${encodeURIComponent(id)}`,
    );
  }

  /** Sets, changes or removes (a null "indexation_type") the indexation clause. Send an "Idempotency-Key" header to make retries safe. */
  updateSubContractIndexation(
    id: string,
    body: UpdateSubContractIndexationRequest,
  ): Observable<ApiResponse<SubscriptionBillingCommonIndexationClause>> {
    return this.http.put<ApiResponse<SubscriptionBillingCommonIndexationClause>>(
      `${this.base}/sub/contracts/${encodeURIComponent(id)}/indexation`,
      body,
    );
  }

  /** Shows the recalculation sheet of the indexation at a day, without applying it. */
  getSubContractIndexationPreview(id: string): Observable<ApiResponse<IndexationSheet>> {
    return this.http.get<ApiResponse<IndexationSheet>>(
      `${this.base}/sub/contracts/${encodeURIComponent(id)}/indexation/preview`,
    );
  }

  /** Applies the indexation of the cycle (once per cycle). Send an "Idempotency-Key" header to make retries safe. */
  applySubContractIndexation(
    id: string,
    body: ApplySubContractIndexationRequest,
  ): Observable<ApiResponse<IndexationAdjustment>> {
    return this.http.post<ApiResponse<IndexationAdjustment>>(
      `${this.base}/sub/contracts/${encodeURIComponent(id)}/indexation/apply`,
      body,
    );
  }
}

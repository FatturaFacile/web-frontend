import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  CostCenter,
  CreateControllingCostCenterRequest,
  Job,
  CreateControllingJobRequest,
  AllocationRule,
  CreateControllingAllocationRuleRequest,
  AnalyticsFinancialKpisQuery,
  FinancialKpis,
  CreateAnalyticsFinancialKpisSnapshotRequest,
  ControllingKpisFinancialSnapshot,
} from '../models/controlling-setup-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `CONTROLLING_SETUP_PAGE` screen. */
@Service()
export class ControllingSetupResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/analytics/financial-kpis', ({ query }) =>
      this.getAnalyticsFinancialKpis(query as AnalyticsFinancialKpisQuery),
    ),
    resourceRoute('POST', '/analytics/financial-kpis/snapshots', ({ body }) =>
      this.createAnalyticsFinancialKpisSnapshot(
        body as CreateAnalyticsFinancialKpisSnapshotRequest,
      ),
    ),
    resourceRoute('GET', '/controlling/allocation-rules', ({ query }) =>
      this.listControllingAllocationRules(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/allocation-rules', ({ body }) =>
      this.createControllingAllocationRule(body as CreateControllingAllocationRuleRequest),
    ),
    resourceRoute('PUT', '/controlling/allocation-rules/{id}', ({ params, body }) =>
      this.updateControllingAllocationRule(
        params['id'],
        body as CreateControllingAllocationRuleRequest,
      ),
    ),
    resourceRoute('DELETE', '/controlling/allocation-rules/{id}', ({ params }) =>
      this.deleteControllingAllocationRule(params['id']),
    ),
    resourceRoute('GET', '/controlling/cost-centers', ({ query }) =>
      this.listControllingCostCenters(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/cost-centers', ({ body }) =>
      this.createControllingCostCenter(body as CreateControllingCostCenterRequest),
    ),
    resourceRoute('PUT', '/controlling/cost-centers/{id}', ({ params, body }) =>
      this.updateControllingCostCenter(params['id'], body as CreateControllingCostCenterRequest),
    ),
    resourceRoute('DELETE', '/controlling/cost-centers/{id}', ({ params }) =>
      this.deleteControllingCostCenter(params['id']),
    ),
    resourceRoute('GET', '/controlling/jobs', ({ query }) =>
      this.listControllingJobs(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/jobs', ({ body }) =>
      this.createControllingJob(body as CreateControllingJobRequest),
    ),
    resourceRoute('PUT', '/controlling/jobs/{id}', ({ params, body }) =>
      this.updateControllingJob(params['id'], body as CreateControllingJobRequest),
    ),
    resourceRoute('DELETE', '/controlling/jobs/{id}', ({ params }) =>
      this.deleteControllingJob(params['id']),
    ),
  ];

  /** Lists the cost centers by code, a page at a time; with "view=tree", "fiscal_year", "from_month" and "to_month" it returns the nested tree with the results of the period. */
  listControllingCostCenters(query: ResourcePageQuery = {}): Observable<ApiResponse<CostCenter[]>> {
    return this.http.get<ApiResponse<CostCenter[]>>(`${this.base}/controlling/cost-centers`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a cost center. Send an "Idempotency-Key" header to make retries safe. */
  createControllingCostCenter(
    body: CreateControllingCostCenterRequest,
  ): Observable<ApiResponse<CostCenter>> {
    return this.http.post<ApiResponse<CostCenter>>(`${this.base}/controlling/cost-centers`, body);
  }

  /** Changes a cost center. */
  updateControllingCostCenter(
    id: string,
    body: CreateControllingCostCenterRequest,
  ): Observable<ApiResponse<CostCenter>> {
    return this.http.put<ApiResponse<CostCenter>>(
      `${this.base}/controlling/cost-centers/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a cost center that has no children (soft delete). */
  deleteControllingCostCenter(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/controlling/cost-centers/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the jobs by code, a page at a time; filters "status" and "cost_center_id". */
  listControllingJobs(query: ResourcePageQuery = {}): Observable<ApiResponse<Job[]>> {
    return this.http.get<ApiResponse<Job[]>>(`${this.base}/controlling/jobs`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a job. Send an "Idempotency-Key" header to make retries safe. */
  createControllingJob(body: CreateControllingJobRequest): Observable<ApiResponse<Job>> {
    return this.http.post<ApiResponse<Job>>(`${this.base}/controlling/jobs`, body);
  }

  /** Changes a job. */
  updateControllingJob(
    id: string,
    body: CreateControllingJobRequest,
  ): Observable<ApiResponse<Job>> {
    return this.http.put<ApiResponse<Job>>(
      `${this.base}/controlling/jobs/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a job (soft delete). */
  deleteControllingJob(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/controlling/jobs/${encodeURIComponent(id)}`);
  }

  /** Lists the rules in the order they run, a page at a time. */
  listControllingAllocationRules(
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<AllocationRule[]>> {
    return this.http.get<ApiResponse<AllocationRule[]>>(
      `${this.base}/controlling/allocation-rules`,
      { params: toHttpParams(query) },
    );
  }

  /** Creates a rule. Send an "Idempotency-Key" header to make retries safe. */
  createControllingAllocationRule(
    body: CreateControllingAllocationRuleRequest,
  ): Observable<ApiResponse<AllocationRule>> {
    return this.http.post<ApiResponse<AllocationRule>>(
      `${this.base}/controlling/allocation-rules`,
      body,
    );
  }

  /** Changes a rule. */
  updateControllingAllocationRule(
    id: string,
    body: CreateControllingAllocationRuleRequest,
  ): Observable<ApiResponse<AllocationRule>> {
    return this.http.put<ApiResponse<AllocationRule>>(
      `${this.base}/controlling/allocation-rules/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a rule (soft delete). */
  deleteControllingAllocationRule(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/controlling/allocation-rules/${encodeURIComponent(id)}`,
    );
  }

  /** Gets the ratios with their history; "as_of" is the last date to consider and "months" the length of the history (1 to 36, 12 by default). */
  getAnalyticsFinancialKpis(
    query: AnalyticsFinancialKpisQuery = {},
  ): Observable<ApiResponse<FinancialKpis>> {
    return this.http.get<ApiResponse<FinancialKpis>>(`${this.base}/analytics/financial-kpis`, {
      params: toHttpParams(query),
    });
  }

  /** Stores the snapshot of a date, computed from the books ("mode" compute, the default) or entered by hand (manual). Send an "Idempotency-Key" header to make retries safe. */
  createAnalyticsFinancialKpisSnapshot(
    body: CreateAnalyticsFinancialKpisSnapshotRequest,
  ): Observable<ApiResponse<ControllingKpisFinancialSnapshot>> {
    return this.http.post<ApiResponse<ControllingKpisFinancialSnapshot>>(
      `${this.base}/analytics/financial-kpis/snapshots`,
      body,
    );
  }
}

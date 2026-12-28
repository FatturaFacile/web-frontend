import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  CostCenter,
  CreateCostCenterRequest,
  Job,
  CreateJobRequest,
  AllocationRule,
  CreateAllocationRuleRequest,
} from '../models/controlling-setup-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `CONTROLLING_SETUP_PAGE` screen. */
@Service()
export class ControllingSetupResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/controlling/allocation-rules', ({ query }) =>
      this.listAllocationRules(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/allocation-rules', ({ body }) =>
      this.createAllocationRule(body as CreateAllocationRuleRequest),
    ),
    resourceRoute('PUT', '/controlling/allocation-rules/{id}', ({ params, body }) =>
      this.updateAllocationRule(params['id'], body as CreateAllocationRuleRequest),
    ),
    resourceRoute('DELETE', '/controlling/allocation-rules/{id}', ({ params }) =>
      this.deleteAllocationRule(params['id']),
    ),
    resourceRoute('GET', '/controlling/cost-centers', ({ query }) =>
      this.listCostCenters(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/cost-centers', ({ body }) =>
      this.createCostCenter(body as CreateCostCenterRequest),
    ),
    resourceRoute('PUT', '/controlling/cost-centers/{id}', ({ params, body }) =>
      this.updateCostCenter(params['id'], body as CreateCostCenterRequest),
    ),
    resourceRoute('DELETE', '/controlling/cost-centers/{id}', ({ params }) =>
      this.deleteCostCenter(params['id']),
    ),
    resourceRoute('GET', '/controlling/jobs', ({ query }) =>
      this.listJobs(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/controlling/jobs', ({ body }) =>
      this.createJob(body as CreateJobRequest),
    ),
    resourceRoute('PUT', '/controlling/jobs/{id}', ({ params, body }) =>
      this.updateJob(params['id'], body as CreateJobRequest),
    ),
    resourceRoute('DELETE', '/controlling/jobs/{id}', ({ params }) => this.deleteJob(params['id'])),
  ];

  /** Lists the cost centers by code, a page at a time; with "view=tree", "fiscal_year", "from_month" and "to_month" it returns the nested tree with the results of the period. */
  listCostCenters(query: ResourcePageQuery = {}): Observable<ApiResponse<CostCenter[]>> {
    return this.http.get<ApiResponse<CostCenter[]>>(`${this.base}/controlling/cost-centers`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a cost center. Send an "Idempotency-Key" header to make retries safe. */
  createCostCenter(body: CreateCostCenterRequest): Observable<ApiResponse<CostCenter>> {
    return this.http.post<ApiResponse<CostCenter>>(`${this.base}/controlling/cost-centers`, body);
  }

  /** Changes a cost center. */
  updateCostCenter(id: string, body: CreateCostCenterRequest): Observable<ApiResponse<CostCenter>> {
    return this.http.put<ApiResponse<CostCenter>>(
      `${this.base}/controlling/cost-centers/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a cost center that has no children (soft delete). */
  deleteCostCenter(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/controlling/cost-centers/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the jobs by code, a page at a time; filters "status" and "cost_center_id". */
  listJobs(query: ResourcePageQuery = {}): Observable<ApiResponse<Job[]>> {
    return this.http.get<ApiResponse<Job[]>>(`${this.base}/controlling/jobs`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a job. Send an "Idempotency-Key" header to make retries safe. */
  createJob(body: CreateJobRequest): Observable<ApiResponse<Job>> {
    return this.http.post<ApiResponse<Job>>(`${this.base}/controlling/jobs`, body);
  }

  /** Changes a job. */
  updateJob(id: string, body: CreateJobRequest): Observable<ApiResponse<Job>> {
    return this.http.put<ApiResponse<Job>>(
      `${this.base}/controlling/jobs/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a job (soft delete). */
  deleteJob(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/controlling/jobs/${encodeURIComponent(id)}`);
  }

  /** Lists the rules in the order they run, a page at a time. */
  listAllocationRules(query: ResourcePageQuery = {}): Observable<ApiResponse<AllocationRule[]>> {
    return this.http.get<ApiResponse<AllocationRule[]>>(
      `${this.base}/controlling/allocation-rules`,
      { params: toHttpParams(query) },
    );
  }

  /** Creates a rule. Send an "Idempotency-Key" header to make retries safe. */
  createAllocationRule(body: CreateAllocationRuleRequest): Observable<ApiResponse<AllocationRule>> {
    return this.http.post<ApiResponse<AllocationRule>>(
      `${this.base}/controlling/allocation-rules`,
      body,
    );
  }

  /** Changes a rule. */
  updateAllocationRule(
    id: string,
    body: CreateAllocationRuleRequest,
  ): Observable<ApiResponse<AllocationRule>> {
    return this.http.put<ApiResponse<AllocationRule>>(
      `${this.base}/controlling/allocation-rules/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a rule (soft delete). */
  deleteAllocationRule(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/controlling/allocation-rules/${encodeURIComponent(id)}`,
    );
  }
}

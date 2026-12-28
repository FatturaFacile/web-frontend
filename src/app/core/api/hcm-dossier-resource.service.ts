import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  EmployeesQuery,
  EmployeeDossier,
  CreateEmployeeRequest,
  UpdateEmployeeRequest,
  DossierHistory,
  DocumentDelivery,
  PermitProfile,
  UpdateEmployeePermitProfileRequest,
  RemoteWorkSummary,
  RemoteWorkLog,
  CreateEmployeeRemoteWorkLogRequest,
  PayslipBatch,
  SplitAndPublishPayslipBatchesRequest,
  AssignUnmatchedPayslipBatchRequest,
  ProfileChangeRequest,
  ReviewChangeRequestRequest,
  BorderMunicipality,
} from '../models/hcm-dossier-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { toFormData } from './resource-api.service';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `HCM_DOSSIER_PAGE` screen. */
@Service()
export class HcmDossierResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/hcm/change-requests', ({ query }) =>
      this.listChangeRequests(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/hcm/change-requests/{id}/review', ({ params, body }) =>
      this.reviewChangeRequest(params['id'], body as ReviewChangeRequestRequest),
    ),
    resourceRoute('GET', '/hcm/employees', ({ query }) =>
      this.listEmployees(query as EmployeesQuery),
    ),
    resourceRoute('POST', '/hcm/employees', ({ body }) =>
      this.createEmployee(body as CreateEmployeeRequest),
    ),
    resourceRoute('GET', '/hcm/employees/{id}', ({ params }) => this.getEmployee(params['id'])),
    resourceRoute('PUT', '/hcm/employees/{id}', ({ params, body }) =>
      this.updateEmployee(params['id'], body as UpdateEmployeeRequest),
    ),
    resourceRoute('DELETE', '/hcm/employees/{id}', ({ params }) =>
      this.deleteEmployee(params['id']),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/documents', ({ params }) =>
      this.listEmployeeDocuments(params['id']),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/history', ({ params }) =>
      this.listEmployeeHistory(params['id']),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/permit-profile', ({ params }) =>
      this.getEmployeePermitProfile(params['id']),
    ),
    resourceRoute('PUT', '/hcm/employees/{id}/permit-profile', ({ params, body }) =>
      this.updateEmployeePermitProfile(params['id'], body as UpdateEmployeePermitProfileRequest),
    ),
    resourceRoute('POST', '/hcm/employees/{id}/remote-work-logs', ({ params, body }) =>
      this.createEmployeeRemoteWorkLog(params['id'], body as CreateEmployeeRemoteWorkLogRequest),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/remote-work-summary', ({ params }) =>
      this.getEmployeeRemoteWorkSummary(params['id']),
    ),
    resourceRoute('GET', '/hcm/payslip-batches', ({ query }) =>
      this.listPayslipBatches(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/hcm/payslip-batches/split-and-publish', ({ body }) =>
      this.splitAndPublishPayslipBatches(body as SplitAndPublishPayslipBatchesRequest),
    ),
    resourceRoute('GET', '/hcm/payslip-batches/{id}', ({ params }) =>
      this.getPayslipBatch(params['id']),
    ),
    resourceRoute('POST', '/hcm/payslip-batches/{id}/assign-unmatched', ({ params, body }) =>
      this.assignUnmatchedPayslipBatch(params['id'], body as AssignUnmatchedPayslipBatchRequest),
    ),
    resourceRoute('GET', '/hcm/reference/border-municipalities', ({ query }) =>
      this.listReferenceBorderMunicipalities(query as EmployeesQuery),
    ),
  ];

  /** Lists the employee dossiers. */
  listEmployees(query: EmployeesQuery = {}): Observable<ApiResponse<EmployeeDossier[]>> {
    return this.http.get<ApiResponse<EmployeeDossier[]>>(`${this.base}/hcm/employees`, {
      params: toHttpParams(query),
    });
  }

  /** Reads a dossier. */
  getEmployee(id: string): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.get<ApiResponse<EmployeeDossier>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}`,
    );
  }

  /** Creates a dossier. */
  createEmployee(body: CreateEmployeeRequest): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.post<ApiResponse<EmployeeDossier>>(`${this.base}/hcm/employees`, body);
  }

  /** Updates a dossier. */
  updateEmployee(
    id: string,
    body: UpdateEmployeeRequest,
  ): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.put<ApiResponse<EmployeeDossier>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Lists the dossier history. */
  listEmployeeHistory(id: string): Observable<ApiResponse<DossierHistory[]>> {
    return this.http.get<ApiResponse<DossierHistory[]>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/history`,
    );
  }

  /** Lists the delivered documents. */
  listEmployeeDocuments(id: string): Observable<ApiResponse<DocumentDelivery[]>> {
    return this.http.get<ApiResponse<DocumentDelivery[]>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/documents`,
    );
  }

  /** Reads the work permit profile. */
  getEmployeePermitProfile(id: string): Observable<ApiResponse<PermitProfile>> {
    return this.http.get<ApiResponse<PermitProfile>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/permit-profile`,
    );
  }

  /** Saves the work permit profile. */
  updateEmployeePermitProfile(
    id: string,
    body: UpdateEmployeePermitProfileRequest,
  ): Observable<ApiResponse<PermitProfile>> {
    return this.http.put<ApiResponse<PermitProfile>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/permit-profile`,
      body,
    );
  }

  /** Summarises the remote work. */
  getEmployeeRemoteWorkSummary(id: string): Observable<ApiResponse<RemoteWorkSummary>> {
    return this.http.get<ApiResponse<RemoteWorkSummary>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/remote-work-summary`,
    );
  }

  /** Records remote work. */
  createEmployeeRemoteWorkLog(
    id: string,
    body: CreateEmployeeRemoteWorkLogRequest,
  ): Observable<ApiResponse<RemoteWorkLog>> {
    return this.http.post<ApiResponse<RemoteWorkLog>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/remote-work-logs`,
      body,
    );
  }

  /** Archives an employee. */
  deleteEmployee(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/hcm/employees/${encodeURIComponent(id)}`);
  }

  /** Lists the payslip batches. Needs access to pay data. */
  listPayslipBatches(query: ResourcePageQuery = {}): Observable<ApiResponse<PayslipBatch[]>> {
    return this.http.get<ApiResponse<PayslipBatch[]>>(`${this.base}/hcm/payslip-batches`, {
      params: toHttpParams(query),
    });
  }

  /** Reads a payslip batch with its documents. Needs access to pay data. */
  getPayslipBatch(id: string): Observable<ApiResponse<PayslipBatch>> {
    return this.http.get<ApiResponse<PayslipBatch>>(
      `${this.base}/hcm/payslip-batches/${encodeURIComponent(id)}`,
    );
  }

  /** Splits a cumulative payroll PDF. Send an "Idempotency-Key" header to make retries safe. */
  splitAndPublishPayslipBatches(
    body: SplitAndPublishPayslipBatchesRequest,
  ): Observable<ApiResponse<PayslipBatch>> {
    return this.http.post<ApiResponse<PayslipBatch>>(
      `${this.base}/hcm/payslip-batches/split-and-publish`,
      toFormData(body),
    );
  }

  /** Gives an unrecognised page to an employee. Send an "Idempotency-Key" header to make retries safe. */
  assignUnmatchedPayslipBatch(
    id: string,
    body: AssignUnmatchedPayslipBatchRequest,
  ): Observable<ApiResponse<DocumentDelivery>> {
    return this.http.post<ApiResponse<DocumentDelivery>>(
      `${this.base}/hcm/payslip-batches/${encodeURIComponent(id)}/assign-unmatched`,
      body,
    );
  }

  /** Lists the change requests of the employees. Needs access to personal data. */
  listChangeRequests(
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<ProfileChangeRequest[]>> {
    return this.http.get<ApiResponse<ProfileChangeRequest[]>>(`${this.base}/hcm/change-requests`, {
      params: toHttpParams(query),
    });
  }

  /** Approves or rejects a change request. */
  reviewChangeRequest(
    id: string,
    body: ReviewChangeRequestRequest,
  ): Observable<ApiResponse<ProfileChangeRequest>> {
    return this.http.post<ApiResponse<ProfileChangeRequest>>(
      `${this.base}/hcm/change-requests/${encodeURIComponent(id)}/review`,
      body,
    );
  }

  /** Searches the border municipalities. */
  listReferenceBorderMunicipalities(
    query: EmployeesQuery = {},
  ): Observable<ApiResponse<BorderMunicipality[]>> {
    return this.http.get<ApiResponse<BorderMunicipality[]>>(
      `${this.base}/hcm/reference/border-municipalities`,
      { params: toHttpParams(query) },
    );
  }
}

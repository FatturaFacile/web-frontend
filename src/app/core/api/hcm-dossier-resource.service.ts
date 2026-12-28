import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  HcmEmployeesQuery,
  EmployeeDossier,
  CreateHcmEmployeeRequest,
  UpdateHcmEmployeeRequest,
  DossierHistory,
  DocumentDelivery,
  PermitProfile,
  UpdateHcmEmployeePermitProfileRequest,
  RemoteWorkSummary,
  RemoteWorkLog,
  CreateHcmEmployeeRemoteWorkLogRequest,
  CreateHcmEmployeeAmendmentRequest,
  EmploymentContract,
  DeliveryProof,
  TenantMember,
  HrTimeBankBalanceQuery,
  TimeBankBalance,
  UpdateHrTimeBankSettingRequest,
  RecordHrTimeBankOpeningBalanceRequest,
  TimeBankEntry,
  RecordHrTimeBankTimeOffRequest,
  PayslipBatch,
  SplitAndPublishHcmPayslipBatchesRequest,
  AssignUnmatchedHcmPayslipBatchRequest,
  ProfileChangeRequest,
  ReviewHcmChangeRequestRequest,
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
      this.listHcmChangeRequests(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/hcm/change-requests/{id}/review', ({ params, body }) =>
      this.reviewHcmChangeRequest(params['id'], body as ReviewHcmChangeRequestRequest),
    ),
    resourceRoute('GET', '/hcm/documents/{id}/delivery-proof', ({ params }) =>
      this.getHcmDocumentDeliveryProof(params['id']),
    ),
    resourceRoute('GET', '/hcm/employees', ({ query }) =>
      this.listHcmEmployees(query as HcmEmployeesQuery),
    ),
    resourceRoute('POST', '/hcm/employees', ({ body }) =>
      this.createHcmEmployee(body as CreateHcmEmployeeRequest),
    ),
    resourceRoute('GET', '/hcm/employees/{id}', ({ params }) => this.getHcmEmployee(params['id'])),
    resourceRoute('PUT', '/hcm/employees/{id}', ({ params, body }) =>
      this.updateHcmEmployee(params['id'], body as UpdateHcmEmployeeRequest),
    ),
    resourceRoute('DELETE', '/hcm/employees/{id}', ({ params }) =>
      this.deleteHcmEmployee(params['id']),
    ),
    resourceRoute('POST', '/hcm/employees/{id}/amendments', ({ params, body }) =>
      this.createHcmEmployeeAmendment(params['id'], body as CreateHcmEmployeeAmendmentRequest),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/documents', ({ params, query }) =>
      this.listHcmEmployeeDocuments(params['id'], query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/history', ({ params }) =>
      this.listHcmEmployeeHistory(params['id']),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/permit-profile', ({ params }) =>
      this.getHcmEmployeePermitProfile(params['id']),
    ),
    resourceRoute('PUT', '/hcm/employees/{id}/permit-profile', ({ params, body }) =>
      this.updateHcmEmployeePermitProfile(
        params['id'],
        body as UpdateHcmEmployeePermitProfileRequest,
      ),
    ),
    resourceRoute('POST', '/hcm/employees/{id}/remote-work-logs', ({ params, body }) =>
      this.createHcmEmployeeRemoteWorkLog(
        params['id'],
        body as CreateHcmEmployeeRemoteWorkLogRequest,
      ),
    ),
    resourceRoute('GET', '/hcm/employees/{id}/remote-work-summary', ({ params }) =>
      this.getHcmEmployeeRemoteWorkSummary(params['id']),
    ),
    resourceRoute('GET', '/hcm/payslip-batches', ({ query }) =>
      this.listHcmPayslipBatches(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/hcm/payslip-batches/split-and-publish', ({ body }) =>
      this.splitAndPublishHcmPayslipBatches(body as SplitAndPublishHcmPayslipBatchesRequest),
    ),
    resourceRoute('GET', '/hcm/payslip-batches/{id}', ({ params }) =>
      this.getHcmPayslipBatch(params['id']),
    ),
    resourceRoute('POST', '/hcm/payslip-batches/{id}/assign-unmatched', ({ params, body }) =>
      this.assignUnmatchedHcmPayslipBatch(
        params['id'],
        body as AssignUnmatchedHcmPayslipBatchRequest,
      ),
    ),
    resourceRoute('GET', '/hcm/reference/border-municipalities', ({ query }) =>
      this.listHcmReferenceBorderMunicipalities(query as HcmEmployeesQuery),
    ),
    resourceRoute('GET', '/hr/time-bank/balance', ({ query }) =>
      this.getHrTimeBankBalance(query as HrTimeBankBalanceQuery),
    ),
    resourceRoute('POST', '/hr/time-bank/opening-balance', ({ body }) =>
      this.recordHrTimeBankOpeningBalance(body as RecordHrTimeBankOpeningBalanceRequest),
    ),
    resourceRoute('PUT', '/hr/time-bank/settings/{id}', ({ params, body }) =>
      this.updateHrTimeBankSetting(params['id'], body as UpdateHrTimeBankSettingRequest),
    ),
    resourceRoute('POST', '/hr/time-bank/time-off', ({ body }) =>
      this.recordHrTimeBankTimeOff(body as RecordHrTimeBankTimeOffRequest),
    ),
    resourceRoute('GET', '/settings/users', ({ query }) =>
      this.listSettingsUsers(query as ResourcePageQuery),
    ),
  ];

  /** Lists the employee dossiers. */
  listHcmEmployees(query: HcmEmployeesQuery = {}): Observable<ApiResponse<EmployeeDossier[]>> {
    return this.http.get<ApiResponse<EmployeeDossier[]>>(`${this.base}/hcm/employees`, {
      params: toHttpParams(query),
    });
  }

  /** Reads a dossier. */
  getHcmEmployee(id: string): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.get<ApiResponse<EmployeeDossier>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}`,
    );
  }

  /** Creates a dossier. */
  createHcmEmployee(body: CreateHcmEmployeeRequest): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.post<ApiResponse<EmployeeDossier>>(`${this.base}/hcm/employees`, body);
  }

  /** Updates a dossier. */
  updateHcmEmployee(
    id: string,
    body: UpdateHcmEmployeeRequest,
  ): Observable<ApiResponse<EmployeeDossier>> {
    return this.http.put<ApiResponse<EmployeeDossier>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Lists the dossier history. */
  listHcmEmployeeHistory(id: string): Observable<ApiResponse<DossierHistory[]>> {
    return this.http.get<ApiResponse<DossierHistory[]>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/history`,
    );
  }

  /** Lists the delivered documents. */
  listHcmEmployeeDocuments(
    id: string,
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<DocumentDelivery[]>> {
    return this.http.get<ApiResponse<DocumentDelivery[]>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/documents`,
      { params: toHttpParams(query) },
    );
  }

  /** Reads the work permit profile. */
  getHcmEmployeePermitProfile(id: string): Observable<ApiResponse<PermitProfile>> {
    return this.http.get<ApiResponse<PermitProfile>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/permit-profile`,
    );
  }

  /** Saves the work permit profile. */
  updateHcmEmployeePermitProfile(
    id: string,
    body: UpdateHcmEmployeePermitProfileRequest,
  ): Observable<ApiResponse<PermitProfile>> {
    return this.http.put<ApiResponse<PermitProfile>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/permit-profile`,
      body,
    );
  }

  /** Summarises the remote work. */
  getHcmEmployeeRemoteWorkSummary(id: string): Observable<ApiResponse<RemoteWorkSummary>> {
    return this.http.get<ApiResponse<RemoteWorkSummary>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/remote-work-summary`,
    );
  }

  /** Records remote work. */
  createHcmEmployeeRemoteWorkLog(
    id: string,
    body: CreateHcmEmployeeRemoteWorkLogRequest,
  ): Observable<ApiResponse<RemoteWorkLog>> {
    return this.http.post<ApiResponse<RemoteWorkLog>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/remote-work-logs`,
      body,
    );
  }

  /** Records a contract amendment. */
  createHcmEmployeeAmendment(
    id: string,
    body: CreateHcmEmployeeAmendmentRequest,
  ): Observable<ApiResponse<EmploymentContract>> {
    return this.http.post<ApiResponse<EmploymentContract>>(
      `${this.base}/hcm/employees/${encodeURIComponent(id)}/amendments`,
      body,
    );
  }

  /** Archives an employee. */
  deleteHcmEmployee(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/hcm/employees/${encodeURIComponent(id)}`);
  }

  /** Reads the delivery proof of a document. */
  getHcmDocumentDeliveryProof(id: string): Observable<ApiResponse<DeliveryProof>> {
    return this.http.get<ApiResponse<DeliveryProof>>(
      `${this.base}/hcm/documents/${encodeURIComponent(id)}/delivery-proof`,
    );
  }

  /** Lists the members, suspended ones included, ordered by name. */
  listSettingsUsers(query: ResourcePageQuery = {}): Observable<ApiResponse<TenantMember[]>> {
    return this.http.get<ApiResponse<TenantMember[]>>(`${this.base}/settings/users`, {
      params: toHttpParams(query),
    });
  }

  /** Reads the balance of a time bank: the balance in minutes at today minus the expired credits, the credits about to expire and the cap and expiry rules. Query: "employee_id" (a user; the signed-in user by default). */
  getHrTimeBankBalance(
    query: HrTimeBankBalanceQuery = {},
  ): Observable<ApiResponse<TimeBankBalance>> {
    return this.http.get<ApiResponse<TimeBankBalance>>(`${this.base}/hr/time-bank/balance`, {
      params: toHttpParams(query),
    });
  }

  /** Sets the cap and the credit lifetime of the time bank of an employee; a null limit removes it. */
  updateHrTimeBankSetting(
    id: string,
    body: UpdateHrTimeBankSettingRequest,
  ): Observable<ApiResponse<TimeBankBalance>> {
    return this.http.put<ApiResponse<TimeBankBalance>>(
      `${this.base}/hr/time-bank/settings/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Enters the opening balance of a time bank, once per employee. Send an "Idempotency-Key" header to make retries safe. */
  recordHrTimeBankOpeningBalance(
    body: RecordHrTimeBankOpeningBalanceRequest,
  ): Observable<ApiResponse<TimeBankEntry>> {
    return this.http.post<ApiResponse<TimeBankEntry>>(
      `${this.base}/hr/time-bank/opening-balance`,
      body,
    );
  }

  /** Takes time off from the time bank; refused when the balance does not cover it. Send an "Idempotency-Key" header to make retries safe. */
  recordHrTimeBankTimeOff(
    body: RecordHrTimeBankTimeOffRequest,
  ): Observable<ApiResponse<TimeBankEntry>> {
    return this.http.post<ApiResponse<TimeBankEntry>>(`${this.base}/hr/time-bank/time-off`, body);
  }

  /** Lists the payslip batches. Needs access to pay data. */
  listHcmPayslipBatches(query: ResourcePageQuery = {}): Observable<ApiResponse<PayslipBatch[]>> {
    return this.http.get<ApiResponse<PayslipBatch[]>>(`${this.base}/hcm/payslip-batches`, {
      params: toHttpParams(query),
    });
  }

  /** Reads a payslip batch with its documents. Needs access to pay data. */
  getHcmPayslipBatch(id: string): Observable<ApiResponse<PayslipBatch>> {
    return this.http.get<ApiResponse<PayslipBatch>>(
      `${this.base}/hcm/payslip-batches/${encodeURIComponent(id)}`,
    );
  }

  /** Splits a cumulative payroll PDF. Send an "Idempotency-Key" header to make retries safe. */
  splitAndPublishHcmPayslipBatches(
    body: SplitAndPublishHcmPayslipBatchesRequest,
  ): Observable<ApiResponse<PayslipBatch>> {
    return this.http.post<ApiResponse<PayslipBatch>>(
      `${this.base}/hcm/payslip-batches/split-and-publish`,
      toFormData(body),
    );
  }

  /** Gives an unrecognised page to an employee. Send an "Idempotency-Key" header to make retries safe. */
  assignUnmatchedHcmPayslipBatch(
    id: string,
    body: AssignUnmatchedHcmPayslipBatchRequest,
  ): Observable<ApiResponse<DocumentDelivery>> {
    return this.http.post<ApiResponse<DocumentDelivery>>(
      `${this.base}/hcm/payslip-batches/${encodeURIComponent(id)}/assign-unmatched`,
      body,
    );
  }

  /** Lists the change requests of the employees. Needs access to personal data. */
  listHcmChangeRequests(
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<ProfileChangeRequest[]>> {
    return this.http.get<ApiResponse<ProfileChangeRequest[]>>(`${this.base}/hcm/change-requests`, {
      params: toHttpParams(query),
    });
  }

  /** Approves or rejects a change request. */
  reviewHcmChangeRequest(
    id: string,
    body: ReviewHcmChangeRequestRequest,
  ): Observable<ApiResponse<ProfileChangeRequest>> {
    return this.http.post<ApiResponse<ProfileChangeRequest>>(
      `${this.base}/hcm/change-requests/${encodeURIComponent(id)}/review`,
      body,
    );
  }

  /** Searches the border municipalities. */
  listHcmReferenceBorderMunicipalities(
    query: HcmEmployeesQuery = {},
  ): Observable<ApiResponse<BorderMunicipality[]>> {
    return this.http.get<ApiResponse<BorderMunicipality[]>>(
      `${this.base}/hcm/reference/border-municipalities`,
      { params: toHttpParams(query) },
    );
  }
}

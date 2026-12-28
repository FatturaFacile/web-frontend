import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ComplianceAlertsResponse,
  EmployeeDocumentDelivery,
  EmployeeDossier,
  PayslipSplitBatch,
} from './hcm.models';

@Injectable({ providedIn: 'root' })
export class HcmDossierService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/hcm`;

  listEmployees(filters?: { search?: string; status?: string }): Observable<{ data: EmployeeDossier[] }> {
    let params = new HttpParams();
    if (filters?.search) params = params.set('search', filters.search);
    if (filters?.status) params = params.set('status', filters.status);
    return this.http.get<{ data: EmployeeDossier[] }>(`${this.baseUrl}/employees`, { params });
  }

  getEmployee(id: string): Observable<{ data: EmployeeDossier }> {
    return this.http.get<{ data: EmployeeDossier }>(`${this.baseUrl}/employees/${id}`);
  }

  getEmployeeHistory(id: string): Observable<{ data: unknown[] }> {
    return this.http.get<{ data: unknown[] }>(`${this.baseUrl}/employees/${id}/history`);
  }

  getEmployeeDocuments(id: string): Observable<{ data: EmployeeDocumentDelivery[] }> {
    return this.http.get<{ data: EmployeeDocumentDelivery[] }>(`${this.baseUrl}/employees/${id}/documents`);
  }

  getComplianceAlerts(): Observable<{ data: ComplianceAlertsResponse }> {
    return this.http.get<{ data: ComplianceAlertsResponse }>(`${this.baseUrl}/dashboard/compliance-alerts`);
  }

  splitAndPublishPayslips(formData: FormData): Observable<{ data: PayslipSplitBatch }> {
    return this.http.post<{ data: PayslipSplitBatch }>(`${this.baseUrl}/payslip-batches/split-and-publish`, formData);
  }

  getMyDossier(): Observable<{ data: EmployeeDossier }> {
    return this.http.get<{ data: EmployeeDossier }>(`${this.baseUrl}/me/dossier`);
  }

  getMyDocuments(): Observable<{ data: EmployeeDocumentDelivery[] }> {
    return this.http.get<{ data: EmployeeDocumentDelivery[] }>(`${this.baseUrl}/me/documents`);
  }

  submitChangeRequest(fieldGroup: string, proposedPayload: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/me/change-requests`, {
      field_group: fieldGroup,
      proposed_payload: proposedPayload,
    });
  }
}

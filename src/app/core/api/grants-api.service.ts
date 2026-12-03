import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  GrAuditorPayload,
  GrBalance,
  GrDashboard,
  GrDeferredIncome,
  GrDictionary,
  GrDossier,
  GrDossierPayload,
  GrEnvelope,
  GrGsePayload,
  GrInterconnectionPayload,
  GrInvoiceCheck,
  GrInvoiceFilters,
  GrMatrixRow,
  GrMilestone,
  GrPartnerPayment,
  GrPartnerPaymentPayload,
  GrProject,
  GrProjectFilters,
  GrProjectPayload,
  GrQuota,
  GrRegularizationDocument,
  GrScanPayload,
  GrSignatureRole,
  GrSimulation,
  GrSyncResult,
  GrTimesheet,
  GrTimesheetPayload,
  GrPillarsState,
} from '../models';

type Envelope<T> = Observable<GrEnvelope<T>>;

/** Endpoints of the grants, R&D tax credits, Transizione 5.0 and Innosuisse module (Mod 385). */
@Service()
export class GrantsApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/grants`;

  // --- Dictionary and dashboard ---

  getDictionary(): Envelope<GrDictionary> {
    return this.http.get<GrEnvelope<GrDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<GrDashboard> {
    return this.http.get<GrEnvelope<GrDashboard>>(`${this.base}/dashboard`);
  }

  // --- Projects, milestones and partner payments ---

  listProjects(filters: GrProjectFilters = {}): Envelope<GrProject[]> {
    return this.http.get<GrEnvelope<GrProject[]>>(`${this.base}/projects`, {
      params: toHttpParams(filters),
    });
  }

  getProject(id: string): Envelope<GrProject> {
    return this.http.get<GrEnvelope<GrProject>>(`${this.base}/projects/${id}`);
  }

  saveProject(payload: GrProjectPayload, id?: string): Envelope<GrProject> {
    return id
      ? this.http.put<GrEnvelope<GrProject>>(`${this.base}/projects/${id}`, payload)
      : this.http.post<GrEnvelope<GrProject>>(`${this.base}/projects`, payload);
  }

  deleteProject(id: string): Envelope<null> {
    return this.http.delete<GrEnvelope<null>>(`${this.base}/projects/${id}`);
  }

  getBalance(projectId: string): Envelope<GrBalance> {
    return this.http.get<GrEnvelope<GrBalance>>(`${this.base}/projects/${projectId}/balance`);
  }

  listMilestones(projectId: string): Envelope<GrMilestone[]> {
    return this.http.get<GrEnvelope<GrMilestone[]>>(
      `${this.base}/projects/${projectId}/milestones`,
    );
  }

  listPartnerPayments(projectId: string): Envelope<GrPartnerPayment[]> {
    return this.http.get<GrEnvelope<GrPartnerPayment[]>>(
      `${this.base}/projects/${projectId}/partner-payments`,
    );
  }

  addPartnerPayment(
    projectId: string,
    payload: GrPartnerPaymentPayload,
  ): Envelope<GrPartnerPayment> {
    return this.http.post<GrEnvelope<GrPartnerPayment>>(
      `${this.base}/projects/${projectId}/partner-payments`,
      payload,
    );
  }

  linkPurchaseOrder(projectId: string, purchaseOrderId: string): Envelope<unknown> {
    return this.http.post<GrEnvelope<unknown>>(
      `${this.base}/projects/${projectId}/purchase-orders`,
      {
        purchase_order_id: purchaseOrderId,
      },
    );
  }

  // --- Dossiers ---

  listDossiers(filters: { project_id?: string; status?: string } = {}): Envelope<GrDossier[]> {
    return this.http.get<GrEnvelope<GrDossier[]>>(`${this.base}/dossiers`, {
      params: toHttpParams(filters),
    });
  }

  getDossier(id: string): Envelope<GrDossier> {
    return this.http.get<GrEnvelope<GrDossier>>(`${this.base}/dossiers/${id}`);
  }

  simulate(payload: GrDossierPayload): Envelope<GrSimulation> {
    return this.http.post<GrEnvelope<GrSimulation>>(`${this.base}/dossiers/simulate`, payload);
  }

  createDossier(projectId: string, payload: GrDossierPayload): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(
      `${this.base}/projects/${projectId}/dossiers`,
      payload,
    );
  }

  updateDossier(id: string, payload: GrDossierPayload): Envelope<GrDossier> {
    return this.http.put<GrEnvelope<GrDossier>>(`${this.base}/dossiers/${id}`, payload);
  }

  exAnte(id: string, payload: GrGsePayload): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(`${this.base}/dossiers/${id}/ex-ante`, payload);
  }

  interconnection(id: string, payload: GrInterconnectionPayload): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(
      `${this.base}/dossiers/${id}/interconnection`,
      payload,
    );
  }

  exPost(id: string, payload: GrGsePayload): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(`${this.base}/dossiers/${id}/ex-post`, payload);
  }

  auditorCertification(id: string, payload: GrAuditorPayload): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(
      `${this.base}/dossiers/${id}/auditor-certification`,
      payload,
    );
  }

  closeDossier(id: string): Envelope<GrDossier> {
    return this.http.post<GrEnvelope<GrDossier>>(`${this.base}/dossiers/${id}/close`, {});
  }

  getPillars(id: string): Envelope<GrPillarsState> {
    return this.http.get<GrEnvelope<GrPillarsState>>(`${this.base}/dossiers/${id}/pillars`);
  }

  syncDossier(id: string, firstQuotaYear: number | null = null): Envelope<GrSyncResult> {
    return this.http.post<GrEnvelope<GrSyncResult>>(`${this.base}/dossiers/${id}/sync`, {
      first_quota_year: firstQuotaYear,
    });
  }

  getDeferredIncome(id: string): Envelope<GrDeferredIncome[]> {
    return this.http.get<GrEnvelope<GrDeferredIncome[]>>(
      `${this.base}/dossiers/${id}/deferred-income`,
    );
  }

  // --- FatturaPA compliance inspector ---

  listInvoiceChecks(filters: GrInvoiceFilters = {}): Envelope<GrInvoiceCheck[]> {
    return this.http.get<GrEnvelope<GrInvoiceCheck[]>>(`${this.base}/invoice-checks`, {
      params: toHttpParams({ ...filters, open_only: filters.open_only ? 1 : undefined }),
    });
  }

  scanInvoice(payload: GrScanPayload): Envelope<GrInvoiceCheck> {
    return this.http.post<GrEnvelope<GrInvoiceCheck>>(`${this.base}/invoice-checks/scan`, payload);
  }

  getInvoiceCheck(id: string): Envelope<GrInvoiceCheck> {
    return this.http.get<GrEnvelope<GrInvoiceCheck>>(`${this.base}/invoice-checks/${id}`);
  }

  draftRegularization(
    id: string,
    documentType: GrRegularizationDocument,
    notes: string | null,
  ): Envelope<GrInvoiceCheck> {
    return this.http.post<GrEnvelope<GrInvoiceCheck>>(
      `${this.base}/invoice-checks/${id}/regularization`,
      { document_type: documentType, notes },
    );
  }

  completeRegularization(id: string, notes: string | null): Envelope<GrInvoiceCheck> {
    return this.http.post<GrEnvelope<GrInvoiceCheck>>(
      `${this.base}/invoice-checks/${id}/regularization/complete`,
      { notes },
    );
  }

  // --- Timesheets ---

  getMatrix(projectId: string, year: number, month: number): Envelope<GrMatrixRow[]> {
    return this.http.get<GrEnvelope<GrMatrixRow[]>>(`${this.base}/timesheets/matrix`, {
      params: toHttpParams({ project_id: projectId, year, month }),
    });
  }

  saveTimesheet(payload: GrTimesheetPayload, id?: string): Envelope<GrTimesheet> {
    return id
      ? this.http.put<GrEnvelope<GrTimesheet>>(`${this.base}/timesheets/${id}`, payload)
      : this.http.post<GrEnvelope<GrTimesheet>>(`${this.base}/timesheets`, payload);
  }

  submitTimesheet(id: string): Envelope<GrTimesheet> {
    return this.http.post<GrEnvelope<GrTimesheet>>(`${this.base}/timesheets/${id}/submit`, {});
  }

  signTimesheet(id: string, role: GrSignatureRole): Envelope<GrTimesheet> {
    return this.http.post<GrEnvelope<GrTimesheet>>(`${this.base}/timesheets/${id}/sign`, { role });
  }

  certifyTimesheet(id: string): Envelope<GrTimesheet> {
    return this.http.post<GrEnvelope<GrTimesheet>>(`${this.base}/timesheets/${id}/certify`, {});
  }

  deleteTimesheet(id: string): Envelope<null> {
    return this.http.delete<GrEnvelope<null>>(`${this.base}/timesheets/${id}`);
  }

  // --- F24 quotas ---

  listQuotas(filters: { project_id?: string; dossier_id?: string } = {}): Envelope<GrQuota[]> {
    return this.http.get<GrEnvelope<GrQuota[]>>(`${this.base}/f24-ceilings`, {
      params: toHttpParams(filters),
    });
  }

  utilizeQuota(id: string, amount: number): Envelope<GrQuota> {
    return this.http.post<GrEnvelope<GrQuota>>(`${this.base}/f24-ceilings/${id}/utilize`, {
      amount,
    });
  }
}

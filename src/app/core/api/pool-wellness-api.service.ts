import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  PwAsset,
  PwAssetPayload,
  PwCampaignPayload,
  PwCampaignPreview,
  PwCampaignResult,
  PwChemistryLog,
  PwContract,
  PwContractFilters,
  PwContractPayload,
  PwDashboard,
  PwDictionary,
  PwDosingRule,
  PwDosingRulePayload,
  PwEnvelope,
  PwEvaluatePayload,
  PwEvaluation,
  PwIngestPayload,
  PwInstallation,
  PwInstallationFilters,
  PwInstallationPayload,
  PwLogFilters,
  PwLogPayload,
  PwPendingBillingGroup,
  PwRegisterData,
  PwRegisterEntry,
  PwRegisterEntryPayload,
  PwRegisterFilters,
  PwVisit,
  PwVisitCompletePayload,
  PwVisitCompleteResult,
  PwVisitFilters,
  PwVisitReport,
  PwVisitUpdatePayload,
  PwWeeklyRoute,
} from '../models';

type Envelope<T> = Observable<PwEnvelope<T>>;

/** Endpoints of the swimming pool, wellness center and water treatment module (Mod 362). */
@Service()
export class PoolWellnessApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/verticals/pool-wellness`;

  // --- Dictionary and dashboard ---

  getDictionary(): Envelope<PwDictionary> {
    return this.http.get<PwEnvelope<PwDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<PwDashboard> {
    return this.http.get<PwEnvelope<PwDashboard>>(`${this.base}/dashboard`);
  }

  // --- Installations and technical room assets ---

  listInstallations(filters: PwInstallationFilters = {}): Envelope<PwInstallation[]> {
    return this.http.get<PwEnvelope<PwInstallation[]>>(`${this.base}/installations`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getInstallation(id: string): Envelope<PwInstallation> {
    return this.http.get<PwEnvelope<PwInstallation>>(`${this.base}/installations/${id}`);
  }

  saveInstallation(
    payload: PwInstallationPayload,
    id: string | null = null,
  ): Envelope<PwInstallation> {
    return id === null
      ? this.http.post<PwEnvelope<PwInstallation>>(`${this.base}/installations`, payload)
      : this.http.put<PwEnvelope<PwInstallation>>(`${this.base}/installations/${id}`, payload);
  }

  deleteInstallation(id: string): Envelope<null> {
    return this.http.delete<PwEnvelope<null>>(`${this.base}/installations/${id}`);
  }

  listAssets(installationId: string): Envelope<PwAsset[]> {
    return this.http.get<PwEnvelope<PwAsset[]>>(
      `${this.base}/installations/${installationId}/assets`,
    );
  }

  createAsset(installationId: string, payload: PwAssetPayload): Envelope<PwAsset> {
    return this.http.post<PwEnvelope<PwAsset>>(
      `${this.base}/installations/${installationId}/assets`,
      payload,
    );
  }

  updateAsset(id: string, payload: PwAssetPayload): Envelope<PwAsset> {
    return this.http.put<PwEnvelope<PwAsset>>(`${this.base}/assets/${id}`, payload);
  }

  deleteAsset(id: string): Envelope<null> {
    return this.http.delete<PwEnvelope<null>>(`${this.base}/assets/${id}`);
  }

  // --- Contracts and dosing rules ---

  listContracts(filters: PwContractFilters = {}): Envelope<PwContract[]> {
    return this.http.get<PwEnvelope<PwContract[]>>(`${this.base}/contracts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getContract(id: string): Envelope<PwContract> {
    return this.http.get<PwEnvelope<PwContract>>(`${this.base}/contracts/${id}`);
  }

  saveContract(payload: PwContractPayload, id: string | null = null): Envelope<PwContract> {
    return id === null
      ? this.http.post<PwEnvelope<PwContract>>(`${this.base}/contracts`, payload)
      : this.http.put<PwEnvelope<PwContract>>(`${this.base}/contracts/${id}`, payload);
  }

  listDosingRules(): Envelope<PwDosingRule[]> {
    return this.http.get<PwEnvelope<PwDosingRule[]>>(`${this.base}/dosing-rules`);
  }

  saveDosingRule(payload: PwDosingRulePayload, id: string | null = null): Envelope<PwDosingRule> {
    return id === null
      ? this.http.post<PwEnvelope<PwDosingRule>>(`${this.base}/dosing-rules`, payload)
      : this.http.put<PwEnvelope<PwDosingRule>>(`${this.base}/dosing-rules/${id}`, payload);
  }

  // --- Water chemistry ---

  evaluate(payload: PwEvaluatePayload): Envelope<PwEvaluation> {
    return this.http.post<PwEnvelope<PwEvaluation>>(`${this.base}/chemistry/evaluate`, payload);
  }

  saveLog(payload: PwLogPayload): Envelope<PwChemistryLog> {
    return this.http.post<PwEnvelope<PwChemistryLog>>(`${this.base}/chemistry/logs`, payload);
  }

  listLogs(filters: PwLogFilters = {}): Envelope<PwChemistryLog[]> {
    return this.http.get<PwEnvelope<PwChemistryLog[]>>(`${this.base}/chemistry/logs`, {
      params: toHttpParams({ ...filters }),
    });
  }

  ingest(payload: PwIngestPayload): Envelope<PwChemistryLog> {
    return this.http.post<PwEnvelope<PwChemistryLog>>(`${this.base}/chemistry/ingest`, payload);
  }

  // --- Campaigns and routes ---

  previewCampaign(payload: PwCampaignPayload): Envelope<PwCampaignPreview> {
    return this.http.post<PwEnvelope<PwCampaignPreview>>(`${this.base}/campaigns/preview`, payload);
  }

  createCampaign(payload: PwCampaignPayload): Envelope<PwCampaignResult> {
    return this.http.post<PwEnvelope<PwCampaignResult>>(`${this.base}/campaigns`, payload);
  }

  getWeeklyRoute(weekStart: string, technicianId?: string): Envelope<PwWeeklyRoute> {
    return this.http.get<PwEnvelope<PwWeeklyRoute>>(`${this.base}/routes/weekly`, {
      params: toHttpParams({ week_start: weekStart, technician_id: technicianId }),
    });
  }

  // --- Visits ---

  listVisits(filters: PwVisitFilters = {}): Envelope<PwVisit[]> {
    return this.http.get<PwEnvelope<PwVisit[]>>(`${this.base}/visits`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getVisit(id: string): Envelope<PwVisit> {
    return this.http.get<PwEnvelope<PwVisit>>(`${this.base}/visits/${id}`);
  }

  updateVisit(id: string, payload: PwVisitUpdatePayload): Envelope<PwVisit> {
    return this.http.patch<PwEnvelope<PwVisit>>(`${this.base}/visits/${id}`, payload);
  }

  completeVisit(id: string, payload: PwVisitCompletePayload): Envelope<PwVisitCompleteResult> {
    return this.http.post<PwEnvelope<PwVisitCompleteResult>>(
      `${this.base}/visits/${id}/complete`,
      payload,
    );
  }

  getVisitReport(id: string): Envelope<PwVisitReport> {
    return this.http.get<PwEnvelope<PwVisitReport>>(`${this.base}/visits/${id}/report`);
  }

  /** The printable HTML of the report as a blob: the authenticated request cannot be opened with a plain link. */
  getVisitReportPrint(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/visits/${id}/report/print`, { responseType: 'blob' });
  }

  getPendingBillingLines(): Envelope<PwPendingBillingGroup[]> {
    return this.http.get<PwEnvelope<PwPendingBillingGroup[]>>(`${this.base}/billing/pending-lines`);
  }

  // --- Self-control register ---

  getRegister(filters: PwRegisterFilters = {}): Envelope<PwRegisterData> {
    return this.http.get<PwEnvelope<PwRegisterData>>(`${this.base}/register`, {
      params: toHttpParams({ ...filters }),
    });
  }

  addRegisterEntry(payload: PwRegisterEntryPayload): Envelope<PwRegisterEntry> {
    return this.http.post<PwEnvelope<PwRegisterEntry>>(`${this.base}/register/entries`, payload);
  }

  /** CSV of the register with the same filters as the list (pagination excluded). */
  exportRegister(filters: Omit<PwRegisterFilters, 'page' | 'per_page'> = {}): Observable<Blob> {
    return this.http.get(`${this.base}/register/export`, {
      params: toHttpParams({ ...filters, format: 'csv' }),
      responseType: 'blob',
    });
  }
}

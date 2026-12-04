import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  TpAgreement,
  TpAgreementFilters,
  TpAgreementPayload,
  TpBenchmark,
  TpBenchmarkFilters,
  TpBenchmarkPayload,
  TpBenefitTestPayload,
  TpDictionary,
  TpDossier,
  TpDossierFilters,
  TpEnvelope,
  TpExportFormat,
  TpExportSection,
  TpIndicatorResult,
  TpLineFilters,
  TpMonitor,
  TpMonitorFilters,
  TpPage,
  TpReclassifyPayload,
  TpRun,
  TpRunDetail,
  TpRunFilters,
  TpRunLine,
  TpRunPayload,
  TpRunPreview,
  TpYearEndPayload,
} from '../models';

type Envelope<T> = Observable<TpEnvelope<T>>;

/** Endpoints of the transfer pricing module (Mod 226). */
@Service()
export class TransferPricingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/transfer-pricing`;

  getDictionary(): Envelope<TpDictionary> {
    return this.http.get<TpEnvelope<TpDictionary>>(`${this.base}/dictionary`);
  }

  // --- Agreements ---

  listAgreements(filters: TpAgreementFilters = {}): Observable<TpPage<TpAgreement>> {
    return this.http.get<TpPage<TpAgreement>>(`${this.base}/agreements`, {
      params: toHttpParams(filters),
    });
  }

  getAgreement(id: string): Envelope<TpAgreement> {
    return this.http.get<TpEnvelope<TpAgreement>>(`${this.base}/agreements/${id}`);
  }

  createAgreement(payload: TpAgreementPayload): Envelope<TpAgreement> {
    return this.http.post<TpEnvelope<TpAgreement>>(`${this.base}/agreements`, payload);
  }

  updateAgreement(id: string, payload: TpAgreementPayload): Envelope<TpAgreement> {
    return this.http.put<TpEnvelope<TpAgreement>>(`${this.base}/agreements/${id}`, payload);
  }

  deleteAgreement(id: string): Envelope<null> {
    return this.http.delete<TpEnvelope<null>>(`${this.base}/agreements/${id}`);
  }

  activateAgreement(id: string): Envelope<TpAgreement> {
    return this.http.post<TpEnvelope<TpAgreement>>(`${this.base}/agreements/${id}/activate`, {});
  }

  suspendAgreement(id: string): Envelope<TpAgreement> {
    return this.http.post<TpEnvelope<TpAgreement>>(`${this.base}/agreements/${id}/suspend`, {});
  }

  saveBenefitTest(id: string, payload: TpBenefitTestPayload): Envelope<TpAgreement> {
    return this.http.post<TpEnvelope<TpAgreement>>(
      `${this.base}/agreements/${id}/benefit-test`,
      payload,
    );
  }

  uploadAttachment(id: string, file: File): Envelope<TpAgreement> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<TpEnvelope<TpAgreement>>(
      `${this.base}/agreements/${id}/attachment`,
      form,
    );
  }

  downloadAttachment(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/agreements/${id}/attachment`, { responseType: 'blob' });
  }

  // --- Benchmarks ---

  listBenchmarks(filters: TpBenchmarkFilters = {}): Observable<TpPage<TpBenchmark>> {
    return this.http.get<TpPage<TpBenchmark>>(`${this.base}/benchmarks`, {
      params: toHttpParams(filters),
    });
  }

  createBenchmark(payload: TpBenchmarkPayload): Envelope<TpBenchmark> {
    return this.http.post<TpEnvelope<TpBenchmark>>(`${this.base}/benchmarks`, payload);
  }

  updateBenchmark(id: string, payload: TpBenchmarkPayload): Envelope<TpBenchmark> {
    return this.http.put<TpEnvelope<TpBenchmark>>(`${this.base}/benchmarks/${id}`, payload);
  }

  deleteBenchmark(id: string): Envelope<null> {
    return this.http.delete<TpEnvelope<null>>(`${this.base}/benchmarks/${id}`);
  }

  // --- Runs ---

  listRuns(filters: TpRunFilters = {}): Observable<TpPage<TpRun>> {
    return this.http.get<TpPage<TpRun>>(`${this.base}/runs`, { params: toHttpParams(filters) });
  }

  previewRun(payload: TpRunPayload): Envelope<TpRunPreview> {
    return this.http.post<TpEnvelope<TpRunPreview>>(`${this.base}/runs/preview`, payload);
  }

  createRun(payload: TpRunPayload): Envelope<TpRunDetail> {
    return this.http.post<TpEnvelope<TpRunDetail>>(`${this.base}/runs`, payload);
  }

  getRun(id: string): Envelope<TpRunDetail> {
    return this.http.get<TpEnvelope<TpRunDetail>>(`${this.base}/runs/${id}`);
  }

  listRunLines(id: string, filters: TpLineFilters = {}): Observable<TpPage<TpRunLine>> {
    return this.http.get<TpPage<TpRunLine>>(`${this.base}/runs/${id}/lines`, {
      params: toHttpParams(filters),
    });
  }

  reclassifyLine(id: string, payload: TpReclassifyPayload): Envelope<TpRunDetail> {
    return this.http.put<TpEnvelope<TpRunDetail>>(
      `${this.base}/runs/${id}/lines/reclassify`,
      payload,
    );
  }

  recalculateRun(id: string): Envelope<TpRunDetail> {
    return this.http.post<TpEnvelope<TpRunDetail>>(`${this.base}/runs/${id}/recalculate`, {});
  }

  approveRun(id: string): Envelope<TpRunDetail> {
    return this.http.post<TpEnvelope<TpRunDetail>>(`${this.base}/runs/${id}/approve`, {});
  }

  reverseRun(id: string, reason: string): Envelope<TpRunDetail> {
    return this.http.post<TpEnvelope<TpRunDetail>>(`${this.base}/runs/${id}/reverse`, { reason });
  }

  // --- Corridor monitor ---

  getMonitor(filters: TpMonitorFilters = {}): Envelope<TpMonitor> {
    return this.http.get<TpEnvelope<TpMonitor>>(`${this.base}/corridor-monitor`, {
      params: toHttpParams(filters),
    });
  }

  previewYearEnd(id: string, payload: TpYearEndPayload): Envelope<TpIndicatorResult> {
    return this.http.post<TpEnvelope<TpIndicatorResult>>(
      `${this.base}/agreements/${id}/year-end-adjustment/preview`,
      payload,
    );
  }

  createYearEnd(id: string, payload: TpYearEndPayload): Envelope<TpRunDetail> {
    return this.http.post<TpEnvelope<TpRunDetail>>(
      `${this.base}/agreements/${id}/year-end-adjustment`,
      payload,
    );
  }

  // --- Dossiers ---

  listDossiers(filters: TpDossierFilters = {}): Observable<TpPage<TpDossier>> {
    return this.http.get<TpPage<TpDossier>>(`${this.base}/dossiers`, {
      params: toHttpParams(filters),
    });
  }

  getDossier(id: string): Envelope<TpDossier> {
    return this.http.get<TpEnvelope<TpDossier>>(`${this.base}/dossiers/${id}`);
  }

  getRunDossier(runId: string): Envelope<TpDossier> {
    return this.http.get<TpEnvelope<TpDossier>>(`${this.base}/runs/${runId}/dossier`);
  }

  generateRunDossier(runId: string): Envelope<TpDossier> {
    return this.http.post<TpEnvelope<TpDossier>>(`${this.base}/runs/${runId}/dossier/generate`, {});
  }

  previewFiscalYearDossier(year: number): Envelope<TpDossier> {
    return this.http.get<TpEnvelope<TpDossier>>(`${this.base}/dossiers/fiscal-year/${year}`);
  }

  generateFiscalYearDossier(year: number): Envelope<TpDossier> {
    return this.http.post<TpEnvelope<TpDossier>>(
      `${this.base}/dossiers/fiscal-year/${year}/generate`,
      {},
    );
  }

  verifyDossier(id: string, note: string | null): Envelope<TpDossier> {
    return this.http.post<TpEnvelope<TpDossier>>(`${this.base}/dossiers/${id}/verify`, { note });
  }

  exportDossier(
    id: string,
    format: TpExportFormat,
    section: TpExportSection = 'all',
  ): Observable<Blob> {
    return this.http.get(`${this.base}/dossiers/${id}/export`, {
      params: toHttpParams({ format, section }),
      responseType: 'blob',
    });
  }
}

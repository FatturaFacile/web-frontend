import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CapaListFilters,
  NcrAnalysis,
  NcrAnalysisPayload,
  NcrCapa,
  NcrCapaPayload,
  NcrEvent,
  NcrEvidence,
  NcrFormPayload,
  NcrKpis,
  NcrListFilters,
  NcrPage,
  NcrRecord,
  NcrStatus,
} from '../models/quality-ncr.model';

/** Non-conformity workspace API: NCR, containment, evidence, root cause analyses, CAPA and delayed effectiveness checks. */
@Service()
export class QualityNcrApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/quality`;

  getKpis(): Observable<NcrPage<NcrKpis>> {
    return this.http.get<NcrPage<NcrKpis>>(`${this.base}/kpis`);
  }

  // Non-conformities
  list(filters?: NcrListFilters): Observable<NcrPage<NcrRecord[]>> {
    return this.http.get<NcrPage<NcrRecord[]>>(`${this.base}/nonconformities`, {
      params: filters ? toHttpParams(filters) : undefined,
    });
  }

  get(id: string): Observable<NcrPage<NcrRecord>> {
    return this.http.get<NcrPage<NcrRecord>>(`${this.base}/nonconformities/${id}`);
  }

  create(payload: NcrFormPayload): Observable<NcrPage<NcrRecord>> {
    return this.http.post<NcrPage<NcrRecord>>(`${this.base}/nonconformities`, payload);
  }

  update(id: string, payload: Partial<NcrFormPayload>): Observable<NcrPage<NcrRecord>> {
    return this.http.put<NcrPage<NcrRecord>>(`${this.base}/nonconformities/${id}`, payload);
  }

  transition(id: string, to: NcrStatus, notes?: string | null): Observable<NcrPage<NcrRecord>> {
    return this.http.post<NcrPage<NcrRecord>>(`${this.base}/nonconformities/${id}/transition`, {
      to,
      notes: notes ?? null,
    });
  }

  completeContainment(id: string): Observable<NcrPage<NcrRecord>> {
    return this.http.post<NcrPage<NcrRecord>>(
      `${this.base}/nonconformities/${id}/complete-containment`,
      {},
    );
  }

  close(id: string, closureNotes?: string | null): Observable<NcrPage<NcrRecord>> {
    return this.http.post<NcrPage<NcrRecord>>(`${this.base}/nonconformities/${id}/close`, {
      closure_notes: closureNotes ?? null,
    });
  }

  cancel(id: string, reason: string): Observable<NcrPage<NcrRecord>> {
    return this.http.post<NcrPage<NcrRecord>>(`${this.base}/nonconformities/${id}/cancel`, {
      reason,
    });
  }

  timeline(id: string): Observable<NcrPage<NcrEvent[]>> {
    return this.http.get<NcrPage<NcrEvent[]>>(`${this.base}/nonconformities/${id}/timeline`);
  }

  /** The printable NCR and 8D summary as a PDF blob. */
  report(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/nonconformities/${id}/report`, { responseType: 'blob' });
  }

  // Evidence
  listEvidence(id: string): Observable<NcrPage<NcrEvidence[]>> {
    return this.http.get<NcrPage<NcrEvidence[]>>(`${this.base}/nonconformities/${id}/evidence`);
  }

  uploadEvidence(
    id: string,
    file: File,
    caption?: string | null,
  ): Observable<NcrPage<NcrEvidence>> {
    return this.http.post<NcrPage<NcrEvidence>>(
      `${this.base}/nonconformities/${id}/evidence`,
      this.uploadBody(file, caption),
    );
  }

  uploadCapaEvidence(
    capaId: string,
    file: File,
    caption?: string | null,
  ): Observable<NcrPage<NcrEvidence>> {
    return this.http.post<NcrPage<NcrEvidence>>(
      `${this.base}/capa-actions/${capaId}/evidence`,
      this.uploadBody(file, caption),
    );
  }

  updateEvidence(evidenceId: string, caption: string | null): Observable<NcrPage<NcrEvidence>> {
    return this.http.put<NcrPage<NcrEvidence>>(`${this.base}/evidence/${evidenceId}`, { caption });
  }

  deleteEvidence(evidenceId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/evidence/${evidenceId}`);
  }

  /** The evidence content (authenticated request, used by the preview and the download). */
  evidenceFile(
    evidenceId: string,
    disposition: 'inline' | 'attachment' = 'inline',
  ): Observable<Blob> {
    return this.http.get(`${this.base}/evidence/${evidenceId}/file`, {
      params: { disposition },
      responseType: 'blob',
    });
  }

  // Root cause analyses
  listAnalyses(id: string): Observable<NcrPage<NcrAnalysis[]>> {
    return this.http.get<NcrPage<NcrAnalysis[]>>(`${this.base}/nonconformities/${id}/analyses`);
  }

  createAnalysis(id: string, payload: NcrAnalysisPayload): Observable<NcrPage<NcrAnalysis>> {
    return this.http.post<NcrPage<NcrAnalysis>>(
      `${this.base}/nonconformities/${id}/analyses`,
      payload,
    );
  }

  updateAnalysis(
    analysisId: string,
    payload: Partial<NcrAnalysisPayload>,
  ): Observable<NcrPage<NcrAnalysis>> {
    return this.http.put<NcrPage<NcrAnalysis>>(`${this.base}/analyses/${analysisId}`, payload);
  }

  concludeAnalysis(
    analysisId: string,
    rootCause?: string | null,
  ): Observable<NcrPage<NcrAnalysis>> {
    return this.http.post<NcrPage<NcrAnalysis>>(`${this.base}/analyses/${analysisId}/conclude`, {
      root_cause: rootCause ?? null,
    });
  }

  deleteAnalysis(analysisId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/analyses/${analysisId}`);
  }

  // CAPA
  listCapa(filters?: CapaListFilters): Observable<NcrPage<NcrCapa[]>> {
    return this.http.get<NcrPage<NcrCapa[]>>(`${this.base}/capa-actions`, {
      params: filters ? toHttpParams(filters) : undefined,
    });
  }

  createCapa(payload: NcrCapaPayload): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(`${this.base}/capa-actions`, payload);
  }

  updateCapa(id: string, payload: Partial<NcrCapaPayload>): Observable<NcrPage<NcrCapa>> {
    return this.http.put<NcrPage<NcrCapa>>(`${this.base}/capa-actions/${id}`, payload);
  }

  startCapa(id: string): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(`${this.base}/capa-actions/${id}/start`, {});
  }

  completeCapa(
    id: string,
    implementationNotes?: string | null,
    effectivenessCheckDueDate?: string | null,
  ): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(`${this.base}/capa-actions/${id}/complete`, {
      implementation_notes: implementationNotes ?? null,
      effectiveness_check_due_date: effectivenessCheckDueDate ?? null,
    });
  }

  cancelCapa(id: string): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(`${this.base}/capa-actions/${id}/cancel`, {});
  }

  scheduleVerification(
    id: string,
    payload: {
      effectiveness_check_due_date: string | null;
      verification_delay_days: number | null;
      verification_criteria: string | null;
    },
  ): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(
      `${this.base}/capa-actions/${id}/schedule-verification`,
      payload,
    );
  }

  /** Records the effectiveness check; a not effective result can raise a follow-up action in the same step. */
  verifyEffectiveness(
    id: string,
    payload: {
      result: 'effective' | 'not_effective';
      notes: string | null;
      raise_follow_up?: boolean;
      follow_up_due_date?: string | null;
    },
  ): Observable<NcrPage<NcrCapa>> {
    return this.http.post<NcrPage<NcrCapa>>(
      `${this.base}/capa-actions/${id}/verify-effectiveness`,
      payload,
    );
  }

  private uploadBody(file: File, caption?: string | null): FormData {
    const body = new FormData();
    body.append('file', file, file.name);
    if (caption) {
      body.append('caption', caption);
    }

    return body;
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  QiActionPayload,
  QiActionUpdatePayload,
  QiAqlPlan,
  QiAqlQuery,
  QiCertificate,
  QiCertificatePayload,
  QiControlPlan,
  QiControlPlanFilters,
  QiControlPlanPayload,
  QiCopqAnalytics,
  QiCopqQuery,
  QiDispositionPayload,
  QiEightD,
  QiEightDCreatePayload,
  QiEightDFilters,
  QiEightDUpdatePayload,
  QiEnvelope,
  QiEvidencePayload,
  QiInspection,
  QiInspectionFilters,
  QiLookups,
  QiMeasurementsPayload,
  QiNcr,
  QiNcrFilters,
  QiNcrPayload,
  QiNcrUpdatePayload,
  QiReleaseCheck,
  QiSpcChart,
  QiSpcQuery,
  QiTriggerPayload,
  QiVerifyPayload,
} from '../models';

type Envelope<T> = Observable<QiEnvelope<T>>;

/** Endpoints of the quality inspection module (Mod 066): control plans, inspections, NCR, 8D / CAPA, SPC and COPQ. */
@Service()
export class QualityInspectionApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/quality`;

  getLookups(): Envelope<QiLookups> {
    return this.http.get<QiEnvelope<QiLookups>>(`${this.base}/inspection-lookups`);
  }

  // --- Control plans ---

  previewAql(query: QiAqlQuery): Envelope<QiAqlPlan> {
    return this.http.get<QiEnvelope<QiAqlPlan>>(`${this.base}/control-plans-aql`, {
      params: toHttpParams(query),
    });
  }

  listControlPlans(filters: QiControlPlanFilters = {}): Envelope<QiControlPlan[]> {
    return this.http.get<QiEnvelope<QiControlPlan[]>>(`${this.base}/control-plans`, {
      params: toHttpParams(filters),
    });
  }

  getControlPlan(id: string): Envelope<QiControlPlan> {
    return this.http.get<QiEnvelope<QiControlPlan>>(`${this.base}/control-plans/${id}`);
  }

  createControlPlan(payload: QiControlPlanPayload): Envelope<QiControlPlan> {
    return this.http.post<QiEnvelope<QiControlPlan>>(`${this.base}/control-plans`, payload);
  }

  updateControlPlan(id: string, payload: Partial<QiControlPlanPayload>): Envelope<QiControlPlan> {
    return this.http.put<QiEnvelope<QiControlPlan>>(`${this.base}/control-plans/${id}`, payload);
  }

  deleteControlPlan(id: string): Envelope<null> {
    return this.http.delete<QiEnvelope<null>>(`${this.base}/control-plans/${id}`);
  }

  newControlPlanVersion(id: string): Envelope<QiControlPlan> {
    return this.http.post<QiEnvelope<QiControlPlan>>(
      `${this.base}/control-plans/${id}/new-version`,
      {},
    );
  }

  // --- Inspections ---

  listInspections(filters: QiInspectionFilters = {}): Envelope<QiInspection[]> {
    return this.http.get<QiEnvelope<QiInspection[]>>(`${this.base}/inspections`, {
      params: toHttpParams(filters),
    });
  }

  getInspection(id: string): Envelope<QiInspection> {
    return this.http.get<QiEnvelope<QiInspection>>(`${this.base}/inspections/${id}`);
  }

  triggerInspections(payload: QiTriggerPayload): Envelope<QiInspection[]> {
    return this.http.post<QiEnvelope<QiInspection[]>>(`${this.base}/inspections`, payload);
  }

  recordMeasurements(id: string, payload: QiMeasurementsPayload): Envelope<QiInspection> {
    return this.http.post<QiEnvelope<QiInspection>>(
      `${this.base}/inspections/${id}/measurements`,
      payload,
    );
  }

  attachEvidence(id: string, payload: QiEvidencePayload): Envelope<QiInspection> {
    const form = new FormData();
    form.append('parameter_id', payload.parameter_id);
    form.append('sample_index', String(payload.sample_index));
    form.append('file', payload.file, payload.file.name);
    if (payload.note) {
      form.append('note', payload.note);
    }

    return this.http.post<QiEnvelope<QiInspection>>(
      `${this.base}/inspections/${id}/evidence`,
      form,
    );
  }

  concedeInspection(id: string, concessionNotes: string): Envelope<QiInspection> {
    return this.http.post<QiEnvelope<QiInspection>>(`${this.base}/inspections/${id}/concede`, {
      concession_notes: concessionNotes,
    });
  }

  cancelInspection(id: string): Envelope<QiInspection> {
    return this.http.post<QiEnvelope<QiInspection>>(`${this.base}/inspections/${id}/cancel`, {});
  }

  getReleaseCheck(sourceType: string, sourceId: string): Envelope<QiReleaseCheck> {
    return this.http.get<QiEnvelope<QiReleaseCheck>>(`${this.base}/release-check`, {
      params: toHttpParams({ source_type: sourceType, source_id: sourceId }),
    });
  }

  listCertificates(inspectionId: string): Envelope<QiCertificate[]> {
    return this.http.get<QiEnvelope<QiCertificate[]>>(
      `${this.base}/inspections/${inspectionId}/certificates`,
    );
  }

  generateCertificate(
    inspectionId: string,
    payload: QiCertificatePayload,
  ): Envelope<QiCertificate> {
    return this.http.post<QiEnvelope<QiCertificate>>(
      `${this.base}/inspections/${inspectionId}/certificates`,
      payload,
    );
  }

  /** The PDF of a certificate, fetched with the session so it can be shown from a blob URL. */
  downloadCertificate(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/certificates/${id}/download`, { responseType: 'blob' });
  }

  // --- NCR ---

  listNcrs(filters: QiNcrFilters = {}): Envelope<QiNcr[]> {
    return this.http.get<QiEnvelope<QiNcr[]>>(`${this.base}/ncrs`, {
      params: toHttpParams(filters),
    });
  }

  getNcr(id: string): Envelope<QiNcr> {
    return this.http.get<QiEnvelope<QiNcr>>(`${this.base}/ncrs/${id}`);
  }

  createNcr(payload: QiNcrPayload): Envelope<QiNcr> {
    return this.http.post<QiEnvelope<QiNcr>>(`${this.base}/ncrs`, payload);
  }

  updateNcr(id: string, payload: QiNcrUpdatePayload): Envelope<QiNcr> {
    return this.http.put<QiEnvelope<QiNcr>>(`${this.base}/ncrs/${id}`, payload);
  }

  dispositionNcr(id: string, payload: QiDispositionPayload): Envelope<QiNcr> {
    return this.http.post<QiEnvelope<QiNcr>>(`${this.base}/ncrs/${id}/disposition`, payload);
  }

  closeNcr(id: string): Envelope<QiNcr> {
    return this.http.post<QiEnvelope<QiNcr>>(`${this.base}/ncrs/${id}/close`, {});
  }

  // --- 8D / CAPA ---

  listEightD(filters: QiEightDFilters = {}): Envelope<QiEightD[]> {
    return this.http.get<QiEnvelope<QiEightD[]>>(`${this.base}/eight-d`, {
      params: toHttpParams(filters),
    });
  }

  getEightD(id: string): Envelope<QiEightD> {
    return this.http.get<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}`);
  }

  createEightD(payload: QiEightDCreatePayload): Envelope<QiEightD> {
    return this.http.post<QiEnvelope<QiEightD>>(`${this.base}/eight-d`, payload);
  }

  updateEightD(id: string, payload: QiEightDUpdatePayload): Envelope<QiEightD> {
    return this.http.put<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}`, payload);
  }

  linkEightDNcr(id: string, ncrId: string): Envelope<QiEightD> {
    return this.http.post<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}/ncrs`, {
      ncr_id: ncrId,
    });
  }

  addEightDAction(id: string, payload: QiActionPayload): Envelope<QiEightD> {
    return this.http.post<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}/actions`, payload);
  }

  updateEightDAction(
    id: string,
    actionId: string,
    payload: QiActionUpdatePayload,
  ): Envelope<QiEightD> {
    return this.http.put<QiEnvelope<QiEightD>>(
      `${this.base}/eight-d/${id}/actions/${actionId}`,
      payload,
    );
  }

  removeEightDAction(id: string, actionId: string): Envelope<QiEightD> {
    return this.http.delete<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}/actions/${actionId}`);
  }

  advanceEightD(id: string): Envelope<QiEightD> {
    return this.http.post<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}/advance`, {});
  }

  verifyEightD(id: string, payload: QiVerifyPayload): Envelope<QiEightD> {
    return this.http.post<QiEnvelope<QiEightD>>(`${this.base}/eight-d/${id}/verify`, payload);
  }

  // --- Analytics ---

  getSpcChart(query: QiSpcQuery): Envelope<QiSpcChart> {
    return this.http.get<QiEnvelope<QiSpcChart>>(`${this.base}/spc-charts`, {
      params: toHttpParams(query),
    });
  }

  getCopqAnalytics(query: QiCopqQuery = {}): Envelope<QiCopqAnalytics> {
    return this.http.get<QiEnvelope<QiCopqAnalytics>>(`${this.base}/copq-analytics`, {
      params: toHttpParams(query),
    });
  }
}

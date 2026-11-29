import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  BeAnalysisPayload,
  BeApiary,
  BeApiaryLock,
  BeApiaryPayload,
  BeBatch,
  BeBatchPayload,
  BeCensus,
  BeCountry,
  BeDashboard,
  BeEnvelope,
  BeHive,
  BeHivePayload,
  BeInspection,
  BeInspectionPayload,
  BeIntake,
  BeIntakePayload,
  BeJarringPayload,
  BeJarringRun,
  BeLookups,
  BeMapData,
  BeMovement,
  BeMovementPayload,
  BeMovementStatus,
  BeTaxProfile,
  BeTaxProfilePayload,
  BeTaxQuote,
  BeTaxQuotePayload,
  BeTrace,
  BeTreatment,
  BeTreatmentPayload,
  BeVarroaCount,
  BeVarroaCountPayload,
} from '../models';

type Envelope<T> = Observable<BeEnvelope<T>>;

/** Endpoints of the beekeeping and honey production module (Mod 296). */
@Service()
export class BeekeepingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/beekeeping`;

  getLookups(): Envelope<BeLookups> {
    return this.http.get<BeEnvelope<BeLookups>>(`${this.base}/lookups`);
  }

  getDashboard(): Envelope<BeDashboard> {
    return this.http.get<BeEnvelope<BeDashboard>>(`${this.base}/dashboard`);
  }

  getMap(): Envelope<BeMapData> {
    return this.http.get<BeEnvelope<BeMapData>>(`${this.base}/map`);
  }

  // --- Apiaries ---

  listApiaries(): Envelope<BeApiary[]> {
    return this.http.get<BeEnvelope<BeApiary[]>>(`${this.base}/apiaries`);
  }

  createApiary(payload: BeApiaryPayload): Envelope<BeApiary> {
    return this.http.post<BeEnvelope<BeApiary>>(`${this.base}/apiaries`, payload);
  }

  updateApiary(id: string, payload: Partial<BeApiaryPayload>): Envelope<BeApiary> {
    return this.http.put<BeEnvelope<BeApiary>>(`${this.base}/apiaries/${id}`, payload);
  }

  deleteApiary(id: string): Envelope<null> {
    return this.http.delete<BeEnvelope<null>>(`${this.base}/apiaries/${id}`);
  }

  getApiaryLocks(id: string): Envelope<BeApiaryLock[]> {
    return this.http.get<BeEnvelope<BeApiaryLock[]>>(`${this.base}/apiaries/${id}/locks`);
  }

  // --- Hives and inspections ---

  listHives(
    filters: { apiary_id?: string | null; status?: string | null } = {},
  ): Envelope<BeHive[]> {
    return this.http.get<BeEnvelope<BeHive[]>>(`${this.base}/hives`, {
      params: toHttpParams(filters),
    });
  }

  createHive(payload: BeHivePayload): Envelope<BeHive> {
    return this.http.post<BeEnvelope<BeHive>>(`${this.base}/hives`, payload);
  }

  updateHive(id: string, payload: Partial<BeHivePayload>): Envelope<BeHive> {
    return this.http.put<BeEnvelope<BeHive>>(`${this.base}/hives/${id}`, payload);
  }

  deleteHive(id: string): Envelope<null> {
    return this.http.delete<BeEnvelope<null>>(`${this.base}/hives/${id}`);
  }

  getHiveByQr(token: string): Envelope<BeHive> {
    return this.http.get<BeEnvelope<BeHive>>(`${this.base}/hives/by-qr/${token}`);
  }

  listInspections(hiveId: string): Envelope<BeInspection[]> {
    return this.http.get<BeEnvelope<BeInspection[]>>(`${this.base}/hives/${hiveId}/inspections`);
  }

  createInspection(hiveId: string, payload: BeInspectionPayload): Envelope<BeInspection> {
    return this.http.post<BeEnvelope<BeInspection>>(
      `${this.base}/hives/${hiveId}/inspections`,
      payload,
    );
  }

  createBatchInspection(payload: BeInspectionPayload): Envelope<BeInspection[]> {
    return this.http.post<BeEnvelope<BeInspection[]>>(`${this.base}/inspections/batch`, payload);
  }

  // --- Veterinary register ---

  listTreatments(
    filters: { apiary_id?: string | null; year?: number | null } = {},
  ): Envelope<BeTreatment[]> {
    return this.http.get<BeEnvelope<BeTreatment[]>>(`${this.base}/varroa/treatments`, {
      params: toHttpParams(filters),
    });
  }

  createTreatment(payload: BeTreatmentPayload): Envelope<BeTreatment> {
    return this.http.post<BeEnvelope<BeTreatment>>(`${this.base}/varroa/treatments`, payload);
  }

  listVarroaCounts(hiveId?: string | null): Envelope<BeVarroaCount[]> {
    return this.http.get<BeEnvelope<BeVarroaCount[]>>(`${this.base}/varroa/counts`, {
      params: toHttpParams({ hive_id: hiveId }),
    });
  }

  createVarroaCount(payload: BeVarroaCountPayload): Envelope<BeVarroaCount> {
    return this.http.post<BeEnvelope<BeVarroaCount>>(`${this.base}/varroa/counts`, payload);
  }

  // --- Movements and census ---

  listMovements(): Envelope<BeMovement[]> {
    return this.http.get<BeEnvelope<BeMovement[]>>(`${this.base}/movements`);
  }

  createMovement(payload: BeMovementPayload): Envelope<BeMovement> {
    return this.http.post<BeEnvelope<BeMovement>>(`${this.base}/movements`, payload);
  }

  changeMovementStatus(
    id: string,
    status: BeMovementStatus,
    arrivalDate?: string | null,
  ): Envelope<BeMovement> {
    return this.http.post<BeEnvelope<BeMovement>>(`${this.base}/movements/${id}/status`, {
      status,
      arrival_date: arrivalDate ?? null,
    });
  }

  listCensus(): Envelope<BeCensus[]> {
    return this.http.get<BeEnvelope<BeCensus[]>>(`${this.base}/census`);
  }

  generateCensus(censusYear: number, country: BeCountry): Envelope<BeCensus> {
    return this.http.post<BeEnvelope<BeCensus>>(`${this.base}/census/generate`, {
      census_year: censusYear,
      country,
    });
  }

  submitCensus(id: string, reference: string | null): Envelope<BeCensus> {
    return this.http.post<BeEnvelope<BeCensus>>(`${this.base}/census/${id}/submit`, {
      submission_reference: reference,
    });
  }

  exportCensus(id: string, format: 'csv' | 'xml'): Observable<Blob> {
    return this.http.get(`${this.base}/census/${id}/export/${format}`, { responseType: 'blob' });
  }

  // --- Honey room ---

  listIntakes(pendingOnly = false): Envelope<BeIntake[]> {
    return this.http.get<BeEnvelope<BeIntake[]>>(`${this.base}/intakes`, {
      params: toHttpParams({ pending: pendingOnly ? 1 : undefined }),
    });
  }

  createIntake(payload: BeIntakePayload): Envelope<BeIntake> {
    return this.http.post<BeEnvelope<BeIntake>>(`${this.base}/intakes`, payload);
  }

  listBatches(): Envelope<BeBatch[]> {
    return this.http.get<BeEnvelope<BeBatch[]>>(`${this.base}/batches`);
  }

  createBatch(payload: BeBatchPayload): Envelope<BeBatch> {
    return this.http.post<BeEnvelope<BeBatch>>(`${this.base}/batches`, payload);
  }

  getBatch(id: string): Envelope<BeBatch> {
    return this.http.get<BeEnvelope<BeBatch>>(`${this.base}/batches/${id}`);
  }

  saveAnalysis(id: string, payload: BeAnalysisPayload): Envelope<BeBatch> {
    return this.http.put<BeEnvelope<BeBatch>>(`${this.base}/batches/${id}/analysis`, payload);
  }

  createJarringRun(id: string, payload: BeJarringPayload): Envelope<BeJarringRun> {
    return this.http.post<BeEnvelope<BeJarringRun>>(`${this.base}/batches/${id}/jarring`, payload);
  }

  // --- Traceability ---

  traceBackward(lotCode: string): Envelope<BeTrace> {
    return this.http.get<BeEnvelope<BeTrace>>(
      `${this.base}/traceability/backward/${encodeURIComponent(lotCode)}`,
    );
  }

  traceForward(type: 'apiary' | 'batch' | 'intake', id: string): Envelope<BeTrace> {
    return this.http.get<BeEnvelope<BeTrace>>(`${this.base}/traceability/forward`, {
      params: toHttpParams({ type, id }),
    });
  }

  // --- Agricultural tax ---

  getTaxProfile(country: BeCountry): Envelope<BeTaxProfile> {
    return this.http.get<BeEnvelope<BeTaxProfile>>(`${this.base}/tax/profile`, {
      params: toHttpParams({ country }),
    });
  }

  saveTaxProfile(payload: BeTaxProfilePayload): Envelope<BeTaxProfile> {
    return this.http.put<BeEnvelope<BeTaxProfile>>(`${this.base}/tax/profile`, payload);
  }

  quoteTax(payload: BeTaxQuotePayload): Envelope<BeTaxQuote> {
    return this.http.post<BeEnvelope<BeTaxQuote>>(`${this.base}/tax/quote`, payload);
  }

  // --- PDF documents (downloaded with the credentials of the session) ---

  downloadDocument(
    path: string,
    params: Record<string, string | number | null | undefined> = {},
  ): Observable<Blob> {
    return this.http.get(`${this.base}/documents/${path}`, {
      params: toHttpParams(params),
      responseType: 'blob',
    });
  }
}

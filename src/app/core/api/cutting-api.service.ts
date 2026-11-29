import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CutDefectZone,
  CutDemandItem,
  CutDemandPayload,
  CutDictionary,
  CutEnvelope,
  CutExportFormat,
  CutImportSource,
  CutJob,
  CutJobFilters,
  CutJobPayload,
  CutPattern,
  CutPatternResult,
  CutProfileFilters,
  CutRemnantFilters,
  CutRemnantLot,
  CutRemnantPayload,
  CutStepResult,
  CutStockProfile,
  CutStockProfilePayload,
} from '../models';

type Envelope<T> = Observable<CutEnvelope<T>>;

/** Endpoints of the 1D / 2D cutting stock and nesting optimizer (Mod 359) and of the WMS reusable remnants. */
@Service()
export class CuttingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/manufacturing`;
  private readonly wms = `${environment.apiBaseUrl}/wms/reusable-remnants`;

  getDictionary(): Envelope<CutDictionary> {
    return this.http.get<CutEnvelope<CutDictionary>>(`${this.base}/cutting-dictionary`);
  }

  // --- Jobs ---

  listJobs(filters: CutJobFilters = {}): Envelope<CutJob[]> {
    return this.http.get<CutEnvelope<CutJob[]>>(`${this.base}/cutting-jobs`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getJob(id: string): Envelope<CutJob> {
    return this.http.get<CutEnvelope<CutJob>>(`${this.base}/cutting-jobs/${id}`);
  }

  saveJob(payload: CutJobPayload, id: string | null = null): Envelope<CutJob> {
    return id === null
      ? this.http.post<CutEnvelope<CutJob>>(`${this.base}/cutting-jobs`, payload)
      : this.http.put<CutEnvelope<CutJob>>(`${this.base}/cutting-jobs/${id}`, payload);
  }

  cancelJob(id: string): Envelope<CutJob> {
    return this.http.post<CutEnvelope<CutJob>>(`${this.base}/cutting-jobs/${id}/cancel`, {});
  }

  deleteJob(id: string): Envelope<null> {
    return this.http.delete<CutEnvelope<null>>(`${this.base}/cutting-jobs/${id}`);
  }

  // --- Demand items ---

  addItems(jobId: string, items: CutDemandPayload[]): Envelope<CutDemandItem[]> {
    return this.http.post<CutEnvelope<CutDemandItem[]>>(
      `${this.base}/cutting-jobs/${jobId}/demand-items`,
      { items },
    );
  }

  importSources(jobId: string, sources: CutImportSource[]): Envelope<CutDemandItem[]> {
    return this.http.post<CutEnvelope<CutDemandItem[]>>(
      `${this.base}/cutting-jobs/${jobId}/demand-items/import`,
      { sources },
    );
  }

  updateItem(
    jobId: string,
    itemId: string,
    payload: Partial<CutDemandPayload>,
  ): Envelope<CutDemandItem> {
    return this.http.put<CutEnvelope<CutDemandItem>>(
      `${this.base}/cutting-jobs/${jobId}/demand-items/${itemId}`,
      payload,
    );
  }

  deleteItem(jobId: string, itemId: string): Envelope<null> {
    return this.http.delete<CutEnvelope<null>>(
      `${this.base}/cutting-jobs/${jobId}/demand-items/${itemId}`,
    );
  }

  // --- Solving and execution ---

  solve(jobId: string, options: { simulate?: boolean; seed?: number } = {}): Envelope<CutJob> {
    return this.http.post<CutEnvelope<CutJob>>(`${this.base}/cutting-jobs/${jobId}/solve`, options);
  }

  listPatterns(jobId: string): Envelope<CutPattern[]> {
    return this.http.get<CutEnvelope<CutPattern[]>>(`${this.base}/cutting-jobs/${jobId}/patterns`);
  }

  confirmPattern(
    jobId: string,
    patternId: string,
    body: { location?: string | null; warehouse_id?: string | null } = {},
  ): Envelope<CutPatternResult> {
    return this.http.post<CutEnvelope<CutPatternResult>>(
      `${this.base}/cutting-jobs/${jobId}/patterns/${patternId}/confirm`,
      body,
    );
  }

  confirmStep(jobId: string, patternId: string, step: number): Envelope<CutStepResult> {
    return this.http.post<CutEnvelope<CutStepResult>>(
      `${this.base}/cutting-jobs/${jobId}/patterns/${patternId}/steps/${step}/confirm`,
      {},
    );
  }

  // --- Exports ---

  /** CNC / shop-floor file of a solved job: CSV, XML, DXF, ISO G-code or the PDF with cut sheets and labels. */
  exportJob(jobId: string, format: CutExportFormat): Observable<Blob> {
    const path = format === 'labels' ? 'labels/pdf' : `export/${format}`;
    return this.http.get(`${this.base}/cutting-jobs/${jobId}/${path}`, { responseType: 'blob' });
  }

  // --- Stock profiles ---

  listProfiles(filters: CutProfileFilters = {}): Envelope<CutStockProfile[]> {
    return this.http.get<CutEnvelope<CutStockProfile[]>>(`${this.base}/cutting-stock-profiles`, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveProfile(
    payload: CutStockProfilePayload,
    id: string | null = null,
  ): Envelope<CutStockProfile> {
    return id === null
      ? this.http.post<CutEnvelope<CutStockProfile>>(`${this.base}/cutting-stock-profiles`, payload)
      : this.http.put<CutEnvelope<CutStockProfile>>(
          `${this.base}/cutting-stock-profiles/${id}`,
          payload,
        );
  }

  deleteProfile(id: string): Envelope<null> {
    return this.http.delete<CutEnvelope<null>>(`${this.base}/cutting-stock-profiles/${id}`);
  }

  // --- WMS reusable remnants ---

  listRemnants(filters: CutRemnantFilters = {}): Envelope<CutRemnantLot[]> {
    return this.http.get<CutEnvelope<CutRemnantLot[]>>(this.wms, {
      params: toHttpParams({ ...filters }),
    });
  }

  saveRemnant(payload: CutRemnantPayload, id: string | null = null): Envelope<CutRemnantLot> {
    return id === null
      ? this.http.post<CutEnvelope<CutRemnantLot>>(this.wms, payload)
      : this.http.put<CutEnvelope<CutRemnantLot>>(`${this.wms}/${id}`, payload);
  }

  saveDefectZones(id: string, zones: CutDefectZone[]): Envelope<CutRemnantLot> {
    return this.http.put<CutEnvelope<CutRemnantLot>>(`${this.wms}/${id}/defect-zones`, { zones });
  }

  deleteRemnant(id: string): Envelope<null> {
    return this.http.delete<CutEnvelope<null>>(`${this.wms}/${id}`);
  }
}

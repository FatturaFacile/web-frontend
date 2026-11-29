import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { PaginatedResponse } from '../models/api.models';
import {
  LotRecallDossierDto,
  PrecautionaryBlockPayload,
  StockLotDto,
  StockSerialDto,
  TraceabilityGraphPayload,
} from '../models/lot-traceability.models';

@Injectable({ providedIn: 'root' })
export class LotTraceabilityApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/v1/inventory`;

  listLots(params?: Record<string, string | number | boolean | undefined | null>): Observable<PaginatedResponse<StockLotDto>> {
    let httpParams = new HttpParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          httpParams = httpParams.set(k, String(v));
        }
      }
    }
    return this.http.get<PaginatedResponse<StockLotDto>>(`${this.baseUrl}/lots`, { params: httpParams });
  }

  getLot(id: string): Observable<StockLotDto> {
    return this.http.get<StockLotDto>(`${this.baseUrl}/lots/${id}`);
  }

  createLot(payload: Partial<StockLotDto>): Observable<StockLotDto> {
    return this.http.post<StockLotDto>(`${this.baseUrl}/lots`, payload);
  }

  updateLot(id: string, payload: Partial<StockLotDto>): Observable<StockLotDto> {
    return this.http.patch<StockLotDto>(`${this.baseUrl}/lots/${id}`, payload);
  }

  uploadLotCoa(id: string, file: File, coaReference?: string): Observable<StockLotDto> {
    const formData = new FormData();
    formData.append('file', file);
    if (coaReference) {
      formData.append('coa_reference', coaReference);
    }
    return this.http.post<StockLotDto>(`${this.baseUrl}/lots/${id}/coa`, formData);
  }

  downloadLotCoa(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/lots/${id}/coa`, { responseType: 'blob' });
  }

  blockLot(id: string, payload: PrecautionaryBlockPayload): Observable<StockLotDto> {
    return this.http.post<StockLotDto>(`${this.baseUrl}/lots/${id}/block`, payload);
  }

  quarantineLot(id: string, payload?: Partial<PrecautionaryBlockPayload>): Observable<StockLotDto> {
    return this.http.post<StockLotDto>(`${this.baseUrl}/lots/${id}/quarantine`, payload ?? {});
  }

  releaseLot(id: string, payload?: { reason?: string; cascade_downstream?: boolean }): Observable<StockLotDto> {
    return this.http.post<StockLotDto>(`${this.baseUrl}/lots/${id}/release`, payload ?? {});
  }

  getLotGraph(id: string, direction: 'backward' | 'forward' | 'both' = 'both'): Observable<TraceabilityGraphPayload> {
    return this.http.get<TraceabilityGraphPayload>(`${this.baseUrl}/lots/${id}/graph`, {
      params: { direction },
    });
  }

  getLotRecallReport(id: string): Observable<LotRecallDossierDto> {
    return this.http.get<LotRecallDossierDto>(`${this.baseUrl}/lots/${id}/recall`);
  }

  executeLotRecall(
    id: string,
    payload: { quarantine?: boolean; reason?: string; compliance_status?: 'quarantine' | 'blocked'; cascade_downstream?: boolean },
  ): Observable<LotRecallDossierDto> {
    return this.http.post<LotRecallDossierDto>(`${this.baseUrl}/lots/${id}/recall`, payload);
  }

  exportLotRecall(id: string, format: 'csv' | 'pdf'): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/lots/${id}/recall/export`, {
      params: { format },
      responseType: 'blob',
    });
  }

  listSerials(params?: Record<string, string | number | boolean | undefined | null>): Observable<PaginatedResponse<StockSerialDto>> {
    let httpParams = new HttpParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          httpParams = httpParams.set(k, String(v));
        }
      }
    }
    return this.http.get<PaginatedResponse<StockSerialDto>>(`${this.baseUrl}/serials`, { params: httpParams });
  }

  getSerial(id: string): Observable<StockSerialDto> {
    return this.http.get<StockSerialDto>(`${this.baseUrl}/serials/${id}`);
  }

  createSerial(payload: Partial<StockSerialDto>): Observable<StockSerialDto> {
    return this.http.post<StockSerialDto>(`${this.baseUrl}/serials`, payload);
  }

  updateSerial(id: string, payload: Partial<StockSerialDto>): Observable<StockSerialDto> {
    return this.http.patch<StockSerialDto>(`${this.baseUrl}/serials/${id}`, payload);
  }

  blockSerial(id: string, payload: PrecautionaryBlockPayload): Observable<StockSerialDto> {
    return this.http.post<StockSerialDto>(`${this.baseUrl}/serials/${id}/block`, payload);
  }

  releaseSerial(id: string, payload?: { reason?: string }): Observable<StockSerialDto> {
    return this.http.post<StockSerialDto>(`${this.baseUrl}/serials/${id}/release`, payload ?? {});
  }

  getSerialGraph(id: string, direction: 'backward' | 'forward' | 'both' = 'both'): Observable<TraceabilityGraphPayload> {
    return this.http.get<TraceabilityGraphPayload>(`${this.baseUrl}/serials/${id}/graph`, {
      params: { direction },
    });
  }

  getSerialRecallReport(id: string): Observable<LotRecallDossierDto> {
    return this.http.get<LotRecallDossierDto>(`${this.baseUrl}/serials/${id}/recall`);
  }

  lookupWarranty(serialNumber: string): Observable<StockSerialDto> {
    return this.http.get<StockSerialDto>(`${this.baseUrl}/serials/warranty-lookup`, {
      params: { serial_number: serialNumber },
    });
  }

  updateWarranty(
    id: string,
    payload: { warranty_months?: number; warranty_start_date?: string; warranty_end_date?: string; warranty_terms?: string; notes?: string },
  ): Observable<StockSerialDto> {
    return this.http.patch<StockSerialDto>(`${this.baseUrl}/serials/${id}/warranty`, payload);
  }

  getDdtGraph(deliveryNoteId: string, direction: 'backward' | 'forward' | 'both' = 'backward'): Observable<TraceabilityGraphPayload> {
    return this.http.get<TraceabilityGraphPayload>(`${this.baseUrl}/traceability/ddt/${deliveryNoteId}/graph`, {
      params: { direction },
    });
  }
}

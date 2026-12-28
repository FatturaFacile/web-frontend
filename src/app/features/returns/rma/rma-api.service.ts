import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { ApiResponse, PaginatedResponse, toHttpParams } from '@core';
import {
  RmaAnalytics,
  RmaAnalyticsFilter,
  RmaApprovePayload,
  RmaAuthorization,
  RmaCarrier,
  RmaCarrierOption,
  RmaCreatePayload,
  RmaInspectPayload,
  RmaPhoto,
  RmaQueueFilter,
  RmaSettlePayload,
  RmaSettlementPlan,
  RmaSource,
  RmaSourceType,
  RmaSummary,
} from './rma.models';

/** HTTP client of the RMA engine API (returns, replacements, inspection, settlement and return rate analytics). */
@Service()
export class RmaApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/rma-engine`;

  getQueue(filter?: RmaQueueFilter): Observable<PaginatedResponse<RmaAuthorization>> {
    return this.http.get<PaginatedResponse<RmaAuthorization>>(`${this.base}/rmas`, { params: filter ? toHttpParams(filter) : undefined });
  }

  getSummary(): Observable<ApiResponse<RmaSummary>> {
    return this.http.get<ApiResponse<RmaSummary>>(`${this.base}/summary`);
  }

  getCarriers(): Observable<ApiResponse<RmaCarrierOption[]>> {
    return this.http.get<ApiResponse<RmaCarrierOption[]>>(`${this.base}/carriers`);
  }

  getSources(customerId: string | null, type: RmaSourceType | null, search: string | null): Observable<ApiResponse<RmaSource[]>> {
    return this.http.get<ApiResponse<RmaSource[]>>(`${this.base}/sources`, {
      params: toHttpParams({ customer_id: customerId, type, search }),
    });
  }

  getRma(id: string): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.get<ApiResponse<RmaAuthorization>>(`${this.base}/rmas/${id}`);
  }

  createRma(payload: RmaCreatePayload): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.post<ApiResponse<RmaAuthorization>>(`${this.base}/rmas`, payload);
  }

  approve(id: string, payload: RmaApprovePayload): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.post<ApiResponse<RmaAuthorization>>(`${this.base}/rmas/${id}/approve`, payload);
  }

  generateLabel(id: string, carrier: RmaCarrier): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.post<ApiResponse<RmaAuthorization>>(`${this.base}/rmas/${id}/label`, { carrier_code: carrier });
  }

  /** The printable label markup (HTML) of a return with a waybill. */
  getLabelHtml(id: string): Observable<string> {
    return this.http.get(`${this.base}/rmas/${id}/label`, { responseType: 'text' });
  }

  receiveAndInspect(id: string, payload: RmaInspectPayload): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.post<ApiResponse<RmaAuthorization>>(`${this.base}/rmas/${id}/receive-inspect`, payload);
  }

  previewSettlement(id: string, payload: RmaSettlePayload): Observable<ApiResponse<RmaSettlementPlan>> {
    return this.http.post<ApiResponse<RmaSettlementPlan>>(`${this.base}/rmas/${id}/settlement/preview`, payload);
  }

  settle(id: string, payload: RmaSettlePayload): Observable<ApiResponse<RmaAuthorization>> {
    return this.http.post<ApiResponse<RmaAuthorization>>(`${this.base}/rmas/${id}/settle`, payload);
  }

  /** The image of an uploaded photo, read by its storage path. */
  getPhoto(path: string): Observable<Blob> {
    return this.http.get(`${this.base}/photos`, { params: { path }, responseType: 'blob' });
  }

  uploadPhotos(files: File[], kind: 'customer' | 'warehouse'): Observable<ApiResponse<RmaPhoto[]>> {
    const form = new FormData();
    files.forEach((file) => form.append('photos[]', file));
    form.append('kind', kind);
    return this.http.post<ApiResponse<RmaPhoto[]>>(`${this.base}/photos`, form);
  }

  getAnalytics(filter?: RmaAnalyticsFilter): Observable<ApiResponse<RmaAnalytics>> {
    return this.http.get<ApiResponse<RmaAnalytics>>(`${this.base}/analytics/return-rates`, { params: filter ? toHttpParams(filter) : undefined });
  }
}

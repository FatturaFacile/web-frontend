import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ApiResponse,
  IpaLookupResult,
  IpaOffice,
  IpaVerifyResult,
  NsoImportPayload,
  NsoInvoiceResult,
  NsoOrder,
  NsoOrderFilters,
  NsoRespondPayload,
  NsoResolvePayload,
  NsoSummary,
  PaDictionary,
  PaInvoiceValidation,
  PaginatedResponse,
  SplitPreviewRequest,
  SplitPreviewResult,
} from '../models';

/** Endpoints of the public administration invoicing, CIG / CUP and NSO orders module (issue #285). */
@Service()
export class PublicAdministrationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/public-administration`;

  getDictionary(): Observable<ApiResponse<PaDictionary>> {
    return this.http.get<ApiResponse<PaDictionary>>(`${this.base}/dictionary`);
  }

  // --- IPA registry ---

  lookupIpa(code: string, refresh = false): Observable<ApiResponse<IpaLookupResult>> {
    return this.http.get<ApiResponse<IpaLookupResult>>(`${this.base}/ipa/lookup`, {
      params: toHttpParams({ code, refresh: refresh ? 1 : undefined }),
    });
  }

  searchIpa(q: string, limit = 10): Observable<ApiResponse<IpaOffice[]>> {
    return this.http.get<ApiResponse<IpaOffice[]>>(`${this.base}/ipa/search`, {
      params: toHttpParams({ q, limit }),
    });
  }

  verifyContactIpa(contactId: string): Observable<ApiResponse<IpaVerifyResult>> {
    return this.http.post<ApiResponse<IpaVerifyResult>>(
      `${this.base}/contacts/${contactId}/verify-ipa`,
      {},
    );
  }

  importIpaRegistry(file: File): Observable<ApiResponse<Record<string, number>>> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<ApiResponse<Record<string, number>>>(`${this.base}/ipa/import`, body);
  }

  // --- Invoices ---

  validateInvoice(invoiceId: string): Observable<ApiResponse<PaInvoiceValidation>> {
    return this.http.get<ApiResponse<PaInvoiceValidation>>(
      `${this.base}/invoices/${invoiceId}/validation`,
    );
  }

  previewSplitPayment(body: SplitPreviewRequest): Observable<ApiResponse<SplitPreviewResult>> {
    return this.http.post<ApiResponse<SplitPreviewResult>>(
      `${this.base}/split-payment/preview`,
      body,
    );
  }

  // --- NSO orders ---

  getNsoSummary(): Observable<ApiResponse<NsoSummary>> {
    return this.http.get<ApiResponse<NsoSummary>>(`${this.base}/nso/summary`);
  }

  listNsoOrders(filters: NsoOrderFilters = {}): Observable<PaginatedResponse<NsoOrder>> {
    return this.http.get<PaginatedResponse<NsoOrder>>(`${this.base}/nso/orders`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getNsoOrder(id: string): Observable<ApiResponse<NsoOrder>> {
    return this.http.get<ApiResponse<NsoOrder>>(`${this.base}/nso/orders/${id}`);
  }

  /** Imports a UBL document: a file goes as multipart, pasted XML as JSON. */
  importNsoOrder(payload: NsoImportPayload): Observable<ApiResponse<NsoOrder>> {
    if (payload.file) {
      const body = new FormData();
      body.append('file', payload.file);
      if (payload.cycle) {
        body.append('cycle', payload.cycle);
      }
      return this.http.post<ApiResponse<NsoOrder>>(`${this.base}/nso/orders/import`, body);
    }
    return this.http.post<ApiResponse<NsoOrder>>(`${this.base}/nso/orders/import`, {
      xml: payload.xml,
      ...(payload.cycle ? { cycle: payload.cycle } : {}),
    });
  }

  resolveNsoOrder(id: string, payload: NsoResolvePayload): Observable<ApiResponse<NsoOrder>> {
    return this.http.post<ApiResponse<NsoOrder>>(`${this.base}/nso/orders/${id}/resolve`, payload);
  }

  respondNsoOrder(id: string, payload: NsoRespondPayload): Observable<ApiResponse<NsoOrder>> {
    return this.http.post<ApiResponse<NsoOrder>>(`${this.base}/nso/orders/${id}/respond`, payload);
  }

  invoiceNsoOrder(id: string): Observable<ApiResponse<NsoInvoiceResult>> {
    return this.http.post<ApiResponse<NsoInvoiceResult>>(
      `${this.base}/nso/orders/${id}/invoice`,
      {},
    );
  }
}

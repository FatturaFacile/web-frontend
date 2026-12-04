import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { ApiResponse, PaginatedResponse } from '../models';

/** A numbering series (sezionale): one per document type and fiscal year. */
export interface NumberingSeries {
  id: string;
  document_type: string;
  fiscal_year: number;
  prefix: string;
  padding: number;
  last_number: number;
  next_number: number;
  /** The number the next document of the series will get, e.g. `FT/A-2027-0001`. */
  next_document_number: string;
  /** True once the series has issued numbers: prefix and next number are then frozen. */
  in_use: boolean;
  updated_at: string | null;
}

export interface NumberingDocumentType {
  document_type: string;
  default_prefix: string;
}

export interface NumberingSeriesFilters {
  document_type?: string;
  fiscal_year?: number;
}

export interface NumberingSeriesRequest {
  document_type?: string;
  fiscal_year?: number;
  prefix?: string;
  padding?: number;
  next_number?: number;
}

/** Numbering series of the sales documents (`/invoicing/numbering-series`). */
@Service()
export class NumberingSeriesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/invoicing/numbering-series`;

  list(filters: NumberingSeriesFilters = {}): Observable<PaginatedResponse<NumberingSeries>> {
    return this.http.get<PaginatedResponse<NumberingSeries>>(this.base, {
      params: toHttpParams({ ...filters, per_page: 200 }),
    });
  }

  documentTypes(): Observable<ApiResponse<NumberingDocumentType[]>> {
    return this.http.get<ApiResponse<NumberingDocumentType[]>>(`${this.base}/document-types`);
  }

  create(payload: NumberingSeriesRequest): Observable<ApiResponse<NumberingSeries>> {
    return this.http.post<ApiResponse<NumberingSeries>>(this.base, payload);
  }

  update(id: string, payload: NumberingSeriesRequest): Observable<ApiResponse<NumberingSeries>> {
    return this.http.put<ApiResponse<NumberingSeries>>(`${this.base}/${id}`, payload);
  }
}

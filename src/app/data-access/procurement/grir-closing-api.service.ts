import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ApiResponse } from '@core/models';
import {
  GrIrClosingPreview,
  GrIrClosingRun,
  ReverseGrIrClosingPayload,
} from '@domain/procurement/grir-closing.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';

/**
 * Typed HTTP gateway for the month-end GR/IR closing (Mod 048). Every endpoint answers with the
 * `{success, message, data, meta?}` envelope, unwrapped here.
 */
@Injectable({ providedIn: 'root' })
export class GrIrClosingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/procurement/grir-closings`;

  preview(period: string): Observable<GrIrClosingPreview> {
    return this.http
      .get<ApiResponse<GrIrClosingPreview>>(`${this.base}/preview`, { params: { period } })
      .pipe(map((res) => res.data));
  }

  list(): Observable<GrIrClosingRun[]> {
    return this.http.get<ApiResponse<GrIrClosingRun[]>>(this.base).pipe(map((res) => res.data ?? []));
  }

  get(id: string): Observable<GrIrClosingRun> {
    return this.http.get<ApiResponse<GrIrClosingRun>>(`${this.base}/${id}`).pipe(map((res) => res.data));
  }

  run(period: string): Observable<GrIrClosingRun> {
    return this.http.post<ApiResponse<GrIrClosingRun>>(this.base, { period }).pipe(map((res) => res.data));
  }

  reverse(id: string, payload: ReverseGrIrClosingPayload = {}): Observable<GrIrClosingRun> {
    return this.http
      .post<ApiResponse<GrIrClosingRun>>(`${this.base}/${id}/reverse`, payload)
      .pipe(map((res) => res.data));
  }
}

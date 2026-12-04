import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  ClosePeriodPayload,
  InventoryDataEnvelope,
  InventoryListEnvelope,
  InventoryPeriodClosing,
  InventoryPeriodClosingFilterParams,
  PaginatedResponse,
} from '../models';
import { toHttpParams } from '../http/laravel-http.utils';
import { toInventoryPage, unwrapInventoryData } from './inventory-valuation-api.service';

/** Monthly inventory closing: list, close a month, reopen with a reason. */
@Service()
export class InventoryPeriodClosingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/inventory/period-closings`;

  list(filters?: InventoryPeriodClosingFilterParams): Observable<PaginatedResponse<InventoryPeriodClosing>> {
    return this.http
      .get<InventoryListEnvelope<InventoryPeriodClosing>>(this.base, {
        params: filters ? toHttpParams(filters) : undefined,
      })
      .pipe(map((res) => toInventoryPage(res)));
  }

  get(id: string): Observable<InventoryPeriodClosing> {
    return this.http
      .get<InventoryPeriodClosing | InventoryDataEnvelope<InventoryPeriodClosing>>(`${this.base}/${id}`)
      .pipe(map((res) => unwrapInventoryData(res)));
  }

  close(payload: ClosePeriodPayload): Observable<InventoryPeriodClosing[]> {
    return this.http
      .post<InventoryDataEnvelope<InventoryPeriodClosing[]>>(this.base, payload)
      .pipe(map((res) => res.data ?? []));
  }

  reopen(id: string, reason: string): Observable<InventoryPeriodClosing> {
    return this.http
      .post<InventoryPeriodClosing | InventoryDataEnvelope<InventoryPeriodClosing>>(`${this.base}/${id}/reopen`, { reason })
      .pipe(map((res) => unwrapInventoryData(res)));
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  RcCenter,
  RcCenterFilters,
  RcCenterNode,
  RcCenterPayload,
  RcDictionary,
  RcEnvelope,
  RcPage,
  RcPeriod,
  RcPnl,
  RcPnlOverviewRow,
  RcTransfer,
  RcTransferFilters,
  RcTransferPayload,
} from '../models';

type Envelope<T> = Observable<RcEnvelope<T>>;

/** Endpoints of the responsibility center accounting (Mod 226). */
@Service()
export class ResponsibilityCentersApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/responsibility-centers`;

  getDictionary(): Envelope<RcDictionary> {
    return this.http.get<RcEnvelope<RcDictionary>>(`${this.base}/dictionary`);
  }

  listCenters(filters: RcCenterFilters = {}): Observable<RcPage<RcCenter>> {
    return this.http.get<RcPage<RcCenter>>(this.base, { params: toHttpParams(filters) });
  }

  getTree(): Envelope<RcCenterNode[]> {
    return this.http.get<RcEnvelope<RcCenterNode[]>>(`${this.base}/tree`);
  }

  getCenter(id: string): Envelope<RcCenter> {
    return this.http.get<RcEnvelope<RcCenter>>(`${this.base}/${id}`);
  }

  createCenter(payload: RcCenterPayload): Envelope<RcCenter> {
    return this.http.post<RcEnvelope<RcCenter>>(this.base, payload);
  }

  updateCenter(id: string, payload: RcCenterPayload): Envelope<RcCenter> {
    return this.http.put<RcEnvelope<RcCenter>>(`${this.base}/${id}`, payload);
  }

  deleteCenter(id: string): Envelope<null> {
    return this.http.delete<RcEnvelope<null>>(`${this.base}/${id}`);
  }

  getPnl(id: string, period: RcPeriod): Envelope<RcPnl> {
    return this.http.get<RcEnvelope<RcPnl>>(`${this.base}/${id}/pnl`, {
      params: toHttpParams(period),
    });
  }

  getPnlOverview(period: RcPeriod): Envelope<RcPnlOverviewRow[]> {
    return this.http.get<RcEnvelope<RcPnlOverviewRow[]>>(`${this.base}/pnl-overview`, {
      params: toHttpParams(period),
    });
  }

  listTransfers(filters: RcTransferFilters = {}): Observable<RcPage<RcTransfer>> {
    return this.http.get<RcPage<RcTransfer>>(`${this.base}/internal-transfers`, {
      params: toHttpParams(filters),
    });
  }

  createTransfer(payload: RcTransferPayload): Envelope<RcTransfer> {
    return this.http.post<RcEnvelope<RcTransfer>>(`${this.base}/internal-transfers`, payload);
  }

  deleteTransfer(id: string): Envelope<null> {
    return this.http.delete<RcEnvelope<null>>(`${this.base}/internal-transfers/${id}`);
  }
}

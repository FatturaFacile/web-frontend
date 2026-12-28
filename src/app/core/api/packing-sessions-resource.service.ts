import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import { SessionsQuery, PackingSession } from '../models/packing-sessions-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `WMS_PACKING_SESSIONS_PAGE` screen. */
@Service()
export class PackingSessionsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/wms/packing/sessions', ({ query }) =>
      this.listSessions(query as SessionsQuery),
    ),
    resourceRoute('GET', '/wms/packing/sessions/{id}', ({ params }) =>
      this.getSession(params['id']),
    ),
  ];

  /** Lists the packing sessions, latest first. */
  listSessions(query: SessionsQuery = {}): Observable<ApiResponse<PackingSession[]>> {
    return this.http.get<ApiResponse<PackingSession[]>>(`${this.base}/wms/packing/sessions`, {
      params: toHttpParams(query),
    });
  }

  /** Shows a packing session with the order, what is left to pack, the parcels and the next order. */
  getSession(id: string): Observable<ApiResponse<PackingSession>> {
    return this.http.get<ApiResponse<PackingSession>>(
      `${this.base}/wms/packing/sessions/${encodeURIComponent(id)}`,
    );
  }
}

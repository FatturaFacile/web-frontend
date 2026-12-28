import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  SignalMap,
  CreateMachineSignalMapRequest,
} from '../models/machine-signals-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `MACHINE_SIGNALS_PAGE` screen. */
@Service()
export class MachineSignalsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/manufacturing/machine-signal-maps', ({ query }) =>
      this.listMachineSignalMaps(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/manufacturing/machine-signal-maps', ({ body }) =>
      this.createMachineSignalMap(body as CreateMachineSignalMapRequest),
    ),
    resourceRoute('PUT', '/manufacturing/machine-signal-maps/{id}', ({ params, body }) =>
      this.updateMachineSignalMap(params['id'], body as CreateMachineSignalMapRequest),
    ),
    resourceRoute('DELETE', '/manufacturing/machine-signal-maps/{id}', ({ params }) =>
      this.deleteMachineSignalMap(params['id']),
    ),
  ];

  /** Lists the signal mappings. */
  listMachineSignalMaps(query: ResourcePageQuery = {}): Observable<ApiResponse<SignalMap[]>> {
    return this.http.get<ApiResponse<SignalMap[]>>(
      `${this.base}/manufacturing/machine-signal-maps`,
      { params: toHttpParams(query) },
    );
  }

  /** Creates a signal mapping. */
  createMachineSignalMap(body: CreateMachineSignalMapRequest): Observable<ApiResponse<SignalMap>> {
    return this.http.post<ApiResponse<SignalMap>>(
      `${this.base}/manufacturing/machine-signal-maps`,
      body,
    );
  }

  /** Replaces a signal mapping. */
  updateMachineSignalMap(
    id: string,
    body: CreateMachineSignalMapRequest,
  ): Observable<ApiResponse<SignalMap>> {
    return this.http.put<ApiResponse<SignalMap>>(
      `${this.base}/manufacturing/machine-signal-maps/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a signal mapping. */
  deleteMachineSignalMap(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/manufacturing/machine-signal-maps/${encodeURIComponent(id)}`,
    );
  }
}

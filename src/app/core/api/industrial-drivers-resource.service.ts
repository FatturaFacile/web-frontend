import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  AllocationDriver,
  CreateDriverRequest,
} from '../models/industrial-drivers-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `INDUSTRIAL_DRIVERS_PAGE` screen. */
@Service()
export class IndustrialDriversResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/industrial-accounting/drivers', ({ query }) =>
      this.listDrivers(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/industrial-accounting/drivers', ({ body }) =>
      this.createDriver(body as CreateDriverRequest),
    ),
    resourceRoute('PUT', '/industrial-accounting/drivers/{id}', ({ params, body }) =>
      this.updateDriver(params['id'], body as CreateDriverRequest),
    ),
  ];

  /** Lists the shared and own drivers. */
  listDrivers(query: ResourcePageQuery = {}): Observable<ApiResponse<AllocationDriver[]>> {
    return this.http.get<ApiResponse<AllocationDriver[]>>(
      `${this.base}/industrial-accounting/drivers`,
      { params: toHttpParams(query) },
    );
  }

  /** Creates a driver. Send an "Idempotency-Key" header to make retries safe. */
  createDriver(body: CreateDriverRequest): Observable<ApiResponse<AllocationDriver>> {
    return this.http.post<ApiResponse<AllocationDriver>>(
      `${this.base}/industrial-accounting/drivers`,
      body,
    );
  }

  /** Changes an own driver. */
  updateDriver(id: string, body: CreateDriverRequest): Observable<ApiResponse<AllocationDriver>> {
    return this.http.put<ApiResponse<AllocationDriver>>(
      `${this.base}/industrial-accounting/drivers/${encodeURIComponent(id)}`,
      body,
    );
  }
}

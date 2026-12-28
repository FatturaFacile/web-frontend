import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  Driver,
  CreateDriverRequest,
  DriverValue,
  UpdateDriverValuesRequest,
  Center,
  CenterRow,
} from '../models/analytical-drivers-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `ANALYTICAL_DRIVERS_PAGE` screen. */
@Service()
export class AnalyticalDriversResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/analytical/centers', ({ query }) =>
      this.listCenters(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/analytical/centers/{id}/ancestors', ({ params }) =>
      this.listCenterAncestors(params['id']),
    ),
    resourceRoute('GET', '/analytical/centers/{id}/descendants', ({ params }) =>
      this.listCenterDescendants(params['id']),
    ),
    resourceRoute('GET', '/analytical/drivers', ({ query }) =>
      this.listDrivers(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/analytical/drivers', ({ body }) =>
      this.createDriver(body as CreateDriverRequest),
    ),
    resourceRoute('PUT', '/analytical/drivers/{id}', ({ params, body }) =>
      this.updateDriver(params['id'], body as CreateDriverRequest),
    ),
    resourceRoute('DELETE', '/analytical/drivers/{id}', ({ params }) =>
      this.deleteDriver(params['id']),
    ),
    resourceRoute('GET', '/analytical/drivers/{id}/values', ({ params }) =>
      this.listDriverValues(params['id']),
    ),
    resourceRoute('PUT', '/analytical/drivers/{id}/values', ({ params, body }) =>
      this.updateDriverValues(params['id'], body as UpdateDriverValuesRequest),
    ),
  ];

  /** Lists the drivers by code, a page at a time; the system drivers a company is missing are created first. */
  listDrivers(query: ResourcePageQuery = {}): Observable<ApiResponse<Driver[]>> {
    return this.http.get<ApiResponse<Driver[]>>(`${this.base}/analytical/drivers`, {
      params: toHttpParams(query),
    });
  }

  /** Creates an allocation driver. Send an "Idempotency-Key" header to make retries safe. */
  createDriver(body: CreateDriverRequest): Observable<ApiResponse<Driver>> {
    return this.http.post<ApiResponse<Driver>>(`${this.base}/analytical/drivers`, body);
  }

  /** Lists the values of a driver by period, a page at a time; the query "period_key" keeps one month. */
  listDriverValues(id: string): Observable<ApiResponse<DriverValue[]>> {
    return this.http.get<ApiResponse<DriverValue[]>>(
      `${this.base}/analytical/drivers/${encodeURIComponent(id)}/values`,
    );
  }

  /** Sets the values of a driver for one month: a value that exists is changed, a new one is created. */
  updateDriverValues(
    id: string,
    body: UpdateDriverValuesRequest,
  ): Observable<ApiResponse<DriverValue[]>> {
    return this.http.put<ApiResponse<DriverValue[]>>(
      `${this.base}/analytical/drivers/${encodeURIComponent(id)}/values`,
      body,
    );
  }

  /** Changes an allocation driver; the code and the type of a system driver are kept. */
  updateDriver(id: string, body: CreateDriverRequest): Observable<ApiResponse<Driver>> {
    return this.http.put<ApiResponse<Driver>>(
      `${this.base}/analytical/drivers/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes an allocation driver (soft delete); a system driver cannot be deleted. */
  deleteDriver(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/analytical/drivers/${encodeURIComponent(id)}`);
  }

  /** Lists the centers by code, a page at a time; filters "center_type", "category" and "is_active". */
  listCenters(query: ResourcePageQuery = {}): Observable<ApiResponse<Center[]>> {
    return this.http.get<ApiResponse<Center[]>>(`${this.base}/analytical/centers`, {
      params: toHttpParams(query),
    });
  }

  /** Gets the ancestors of a center, by code. */
  listCenterAncestors(id: string): Observable<ApiResponse<CenterRow[]>> {
    return this.http.get<ApiResponse<CenterRow[]>>(
      `${this.base}/analytical/centers/${encodeURIComponent(id)}/ancestors`,
    );
  }

  /** Gets the descendants of a center, by code. */
  listCenterDescendants(id: string): Observable<ApiResponse<CenterRow[]>> {
    return this.http.get<ApiResponse<CenterRow[]>>(
      `${this.base}/analytical/centers/${encodeURIComponent(id)}/descendants`,
    );
  }
}

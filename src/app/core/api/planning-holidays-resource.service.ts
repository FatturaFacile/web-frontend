import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  HolidaysQuery,
  RpHoliday,
  RpLocalHoliday,
  CreateLocalHolidayRequest,
  RpSnapshot,
  RecalculateCapacitySnapshotsRequest,
  RpRecalculation,
  AllocationsQuery,
  RpAllocation,
  RpActuals,
} from '../models/planning-holidays-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PLANNING_HOLIDAYS_PAGE` screen. */
@Service()
export class PlanningHolidaysResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/resource-planning/allocations', ({ query }) =>
      this.listAllocations(query as AllocationsQuery),
    ),
    resourceRoute('GET', '/resource-planning/allocations/{id}/actuals', ({ params }) =>
      this.getAllocationActuals(params['id']),
    ),
    resourceRoute('GET', '/resource-planning/capacity/snapshots', ({ query }) =>
      this.listCapacitySnapshots(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/resource-planning/capacity/snapshots/recalculate', ({ body }) =>
      this.recalculateCapacitySnapshots(body as RecalculateCapacitySnapshotsRequest),
    ),
    resourceRoute('GET', '/resource-planning/holidays', ({ query }) =>
      this.listHolidays(query as HolidaysQuery),
    ),
    resourceRoute('GET', '/resource-planning/local-holidays', ({ query }) =>
      this.listLocalHolidays(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/resource-planning/local-holidays', ({ body }) =>
      this.createLocalHoliday(body as CreateLocalHolidayRequest),
    ),
    resourceRoute('DELETE', '/resource-planning/local-holidays/{id}', ({ params }) =>
      this.deleteLocalHoliday(params['id']),
    ),
  ];

  /** Resolves the holidays of a working location. */
  listHolidays(query: HolidaysQuery = {}): Observable<ApiResponse<RpHoliday[]>> {
    return this.http.get<ApiResponse<RpHoliday[]>>(`${this.base}/resource-planning/holidays`, {
      params: toHttpParams(query),
    });
  }

  /** Lists the recorded local holidays. */
  listLocalHolidays(query: ResourcePageQuery = {}): Observable<ApiResponse<RpLocalHoliday[]>> {
    return this.http.get<ApiResponse<RpLocalHoliday[]>>(
      `${this.base}/resource-planning/local-holidays`,
      { params: toHttpParams(query) },
    );
  }

  /** Records a local holiday. */
  createLocalHoliday(body: CreateLocalHolidayRequest): Observable<ApiResponse<RpLocalHoliday>> {
    return this.http.post<ApiResponse<RpLocalHoliday>>(
      `${this.base}/resource-planning/local-holidays`,
      body,
    );
  }

  /** Removes a local holiday of the tenant. */
  deleteLocalHoliday(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/resource-planning/local-holidays/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the weekly capacity snapshots. */
  listCapacitySnapshots(query: ResourcePageQuery = {}): Observable<ApiResponse<RpSnapshot[]>> {
    return this.http.get<ApiResponse<RpSnapshot[]>>(
      `${this.base}/resource-planning/capacity/snapshots`,
      { params: toHttpParams(query) },
    );
  }

  /** Recomputes the weekly capacity snapshots of a window. Send an "Idempotency-Key" header to make retries safe. */
  recalculateCapacitySnapshots(
    body: RecalculateCapacitySnapshotsRequest,
  ): Observable<ApiResponse<RpRecalculation>> {
    return this.http.post<ApiResponse<RpRecalculation>>(
      `${this.base}/resource-planning/capacity/snapshots/recalculate`,
      body,
    );
  }

  /** Lists the allocations that overlap a window. */
  listAllocations(query: AllocationsQuery = {}): Observable<ApiResponse<RpAllocation[]>> {
    return this.http.get<ApiResponse<RpAllocation[]>>(
      `${this.base}/resource-planning/allocations`,
      { params: toHttpParams(query) },
    );
  }

  /** Planned against actual hours of an allocation. */
  getAllocationActuals(id: string): Observable<ApiResponse<RpActuals>> {
    return this.http.get<ApiResponse<RpActuals>>(
      `${this.base}/resource-planning/allocations/${encodeURIComponent(id)}/actuals`,
    );
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import {
  HolidaysQuery,
  CreateLocalHolidayRequest,
  RecalculateCapacitySnapshotsRequest,
} from '../models/planning-holidays-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PLANNING_HOLIDAYS_PAGE` screen. */
@Service()
export class PlanningHolidaysResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/resource-planning/capacity/snapshots', ({ query }) =>
      this.getCapacitySnapshots(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/resource-planning/capacity/snapshots/recalculate', ({ body }) =>
      this.recalculateCapacitySnapshots(body as RecalculateCapacitySnapshotsRequest),
    ),
    resourceRoute('GET', '/resource-planning/holidays', ({ query }) =>
      this.getHolidays(query as HolidaysQuery),
    ),
    resourceRoute('GET', '/resource-planning/local-holidays', ({ query }) =>
      this.getLocalHolidays(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/resource-planning/local-holidays', ({ body }) =>
      this.createLocalHoliday(body as CreateLocalHolidayRequest),
    ),
    resourceRoute('DELETE', '/resource-planning/local-holidays/{id}', ({ params }) =>
      this.deleteLocalHoliday(params['id']),
    ),
  ];

  /** Resolves the holidays of a working location. */
  getHolidays(query: HolidaysQuery = {}): Observable<unknown> {
    return this.http.get<unknown>(`${this.base}/resource-planning/holidays`, {
      params: toHttpParams(query),
    });
  }

  /** Lists the recorded local holidays. */
  getLocalHolidays(query: ResourcePageQuery = {}): Observable<unknown> {
    return this.http.get<unknown>(`${this.base}/resource-planning/local-holidays`, {
      params: toHttpParams(query),
    });
  }

  /** Records a local holiday. */
  createLocalHoliday(body: CreateLocalHolidayRequest): Observable<unknown> {
    return this.http.post<unknown>(`${this.base}/resource-planning/local-holidays`, body);
  }

  /** Removes a local holiday of the tenant. */
  deleteLocalHoliday(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/resource-planning/local-holidays/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the weekly capacity snapshots. */
  getCapacitySnapshots(query: ResourcePageQuery = {}): Observable<unknown> {
    return this.http.get<unknown>(`${this.base}/resource-planning/capacity/snapshots`, {
      params: toHttpParams(query),
    });
  }

  /** Recomputes the weekly capacity snapshots of a window. Send an "Idempotency-Key" header to make retries safe. */
  recalculateCapacitySnapshots(body: RecalculateCapacitySnapshotsRequest): Observable<unknown> {
    return this.http.post<unknown>(
      `${this.base}/resource-planning/capacity/snapshots/recalculate`,
      body,
    );
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../../../core/http/laravel-http.utils';
import { Envelope, HcmDashboard, HcmDashboardQuery } from './hcm-dashboard.models';

/** HTTP access to `/api/v1/hr/hcm-dashboard`. */
@Service()
export class HcmDashboardApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/hr`;

  dashboard(query: HcmDashboardQuery = {}): Observable<Envelope<HcmDashboard>> {
    return this.http.get<Envelope<HcmDashboard>>(`${this.base}/hcm-dashboard`, {
      params: toHttpParams({ days: query.days, year: query.year, month: query.month }),
    });
  }
}

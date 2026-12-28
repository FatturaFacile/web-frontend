import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api.models';
import { DashboardKpis } from '../models/platform-figures-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PLATFORM_FIGURES_PAGE` screen. */
@Service()
export class PlatformFiguresResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/platform/dashboard-kpis', () => this.getDashboardKpis()),
  ];

  /** Reads the figures of the tenant. */
  getDashboardKpis(): Observable<ApiResponse<DashboardKpis>> {
    return this.http.get<ApiResponse<DashboardKpis>>(`${this.base}/platform/dashboard-kpis`);
  }
}

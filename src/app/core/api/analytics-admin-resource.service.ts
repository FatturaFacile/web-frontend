import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  DesignedReport,
  PivotResult,
  DssReconciliation,
  DssConsolidation,
} from '../models/analytics-admin-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `ANALYTICS_ADMIN_PAGE` screen. */
@Service()
export class AnalyticsAdminResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/analytics/designed-reports', ({ query }) =>
      this.listDesignedReports(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/analytics/designed-reports/{id}/pivot', ({ params }) =>
      this.getDesignedReportPivot(params['id']),
    ),
    resourceRoute('POST', '/analytics/dss/admin/consolidate', () => this.consolidateDssAdmin()),
    resourceRoute('GET', '/analytics/dss/admin/reconciliation', () =>
      this.getDssAdminReconciliation(),
    ),
  ];

  /** The reports the caller sees. */
  listDesignedReports(query: ResourcePageQuery = {}): Observable<ApiResponse<DesignedReport[]>> {
    return this.http.get<ApiResponse<DesignedReport[]>>(`${this.base}/analytics/designed-reports`, {
      params: toHttpParams(query),
    });
  }

  /** The pivot matrix of a saved report. */
  getDesignedReportPivot(id: string): Observable<ApiResponse<PivotResult>> {
    return this.http.get<ApiResponse<PivotResult>>(
      `${this.base}/analytics/designed-reports/${encodeURIComponent(id)}/pivot`,
    );
  }

  /** Compares the analytical figures with the ledger. */
  getDssAdminReconciliation(): Observable<ApiResponse<DssReconciliation>> {
    return this.http.get<ApiResponse<DssReconciliation>>(
      `${this.base}/analytics/dss/admin/reconciliation`,
    );
  }

  /** Consolidates the analytical figures and reconciles them. */
  consolidateDssAdmin(): Observable<ApiResponse<DssConsolidation>> {
    return this.http.post<ApiResponse<DssConsolidation>>(
      `${this.base}/analytics/dss/admin/consolidate`,
      {},
    );
  }
}

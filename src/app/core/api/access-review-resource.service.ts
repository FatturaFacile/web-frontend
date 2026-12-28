import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  AccessReviewRow,
  AuditLogsArchiveQuery,
  AuditRestore,
  AuditEntry,
} from '../models/access-review-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `ACCESS_REVIEW_PAGE` screen. */
@Service()
export class AccessReviewResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/settings/access-review', ({ query }) =>
      this.listAccessReview(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/settings/audit-logs/archive', ({ query }) =>
      this.getAuditLogsArchive(query as AuditLogsArchiveQuery),
    ),
  ];

  /** Lists every member with roles, last activity and inactivity flag. */
  listAccessReview(query: ResourcePageQuery = {}): Observable<ApiResponse<AccessReviewRow[]>> {
    return this.http.get<ApiResponse<AccessReviewRow[]>>(`${this.base}/settings/access-review`, {
      params: toHttpParams(query),
    });
  }

  /** Reads the audit entries carried by restored backups (a restore never replaces the active ledger). Without "restore_id" it lists the restores; with it, the archived entries and, with "verify=1", the verification of their chain. */
  getAuditLogsArchive(
    query: AuditLogsArchiveQuery = {},
  ): Observable<ApiResponse<AuditRestore[] | AuditEntry[]>> {
    return this.http.get<ApiResponse<AuditRestore[] | AuditEntry[]>>(
      `${this.base}/settings/audit-logs/archive`,
      { params: toHttpParams(query) },
    );
  }
}

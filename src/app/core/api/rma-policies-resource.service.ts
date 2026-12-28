import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import { RmaPolicy, UpdatePoliciesRequest } from '../models/rma-policies-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `RMA_POLICIES_PAGE` screen. */
@Service()
export class RmaPoliciesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/rma-engine/policies', ({ query }) =>
      this.listPolicies(query as ResourcePageQuery),
    ),
    resourceRoute('PUT', '/rma-engine/policies', ({ body }) =>
      this.updatePolicies(body as UpdatePoliciesRequest),
    ),
  ];

  /** Lists the return policies of the company. */
  listPolicies(query: ResourcePageQuery = {}): Observable<ApiResponse<RmaPolicy[]>> {
    return this.http.get<ApiResponse<RmaPolicy[]>>(`${this.base}/rma-engine/policies`, {
      params: toHttpParams(query),
    });
  }

  /** Creates or changes the return policy of a legal entity; only an approver can. */
  updatePolicies(body: UpdatePoliciesRequest): Observable<ApiResponse<RmaPolicy>> {
    return this.http.put<ApiResponse<RmaPolicy>>(`${this.base}/rma-engine/policies`, body);
  }
}

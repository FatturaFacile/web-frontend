import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  MarginOverridesQuery,
  MarginOverrideApproval,
} from '../models/margin-overrides-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `MARGIN_OVERRIDES_PAGE` screen. */
@Service()
export class MarginOverridesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/pricing/margin-overrides', ({ query }) =>
      this.listMarginOverrides(query as MarginOverridesQuery),
    ),
  ];

  /** Lists the approvals as a grid page, latest first; the document narrows the list. */
  listMarginOverrides(
    query: MarginOverridesQuery = {},
  ): Observable<ApiResponse<MarginOverrideApproval[]>> {
    return this.http.get<ApiResponse<MarginOverrideApproval[]>>(
      `${this.base}/pricing/margin-overrides`,
      { params: toHttpParams(query) },
    );
  }
}

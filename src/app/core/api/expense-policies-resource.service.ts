import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import { ExpensePolicy } from '../models/expense-policies-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `EXPENSE_POLICIES_PAGE` screen. */
@Service()
export class ExpensePoliciesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/expense-management/policies', ({ query }) =>
      this.listPolicies(query as ResourcePageQuery),
    ),
  ];

  /** Lists the expense policies and their limits. */
  listPolicies(query: ResourcePageQuery = {}): Observable<ApiResponse<ExpensePolicy[]>> {
    return this.http.get<ApiResponse<ExpensePolicy[]>>(`${this.base}/expense-management/policies`, {
      params: toHttpParams(query),
    });
  }
}

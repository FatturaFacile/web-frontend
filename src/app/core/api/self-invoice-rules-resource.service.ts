import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import { SelfInvoiceRule, CreateRuleRequest } from '../models/self-invoice-rules-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `SELF_INVOICE_RULES_PAGE` screen. */
@Service()
export class SelfInvoiceRulesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/esterometro/rules', ({ query }) =>
      this.listRules(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/esterometro/rules', ({ body }) =>
      this.createRule(body as CreateRuleRequest),
    ),
    resourceRoute('PUT', '/esterometro/rules/{id}', ({ params, body }) =>
      this.updateRule(params['id'], body as CreateRuleRequest),
    ),
    resourceRoute('DELETE', '/esterometro/rules/{id}', ({ params }) =>
      this.deleteRule(params['id']),
    ),
  ];

  /** Lists the global rules and the rules of the company, by priority. */
  listRules(query: ResourcePageQuery = {}): Observable<ApiResponse<SelfInvoiceRule[]>> {
    return this.http.get<ApiResponse<SelfInvoiceRule[]>>(`${this.base}/esterometro/rules`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a rule of the company. */
  createRule(body: CreateRuleRequest): Observable<ApiResponse<SelfInvoiceRule>> {
    return this.http.post<ApiResponse<SelfInvoiceRule>>(`${this.base}/esterometro/rules`, body);
  }

  /** Changes a rule of the company; global rules cannot be changed. */
  updateRule(id: string, body: CreateRuleRequest): Observable<ApiResponse<SelfInvoiceRule>> {
    return this.http.put<ApiResponse<SelfInvoiceRule>>(
      `${this.base}/esterometro/rules/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Deletes a rule of the company; global rules cannot be deleted. */
  deleteRule(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/esterometro/rules/${encodeURIComponent(id)}`,
    );
  }
}

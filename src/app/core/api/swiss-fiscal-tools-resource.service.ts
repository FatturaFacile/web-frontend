import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  SwissVatRate,
  ReadCamt054Request,
  Camt054Entry,
} from '../models/swiss-fiscal-tools-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `SWISS_FISCAL_TOOLS_PAGE` screen. */
@Service()
export class SwissFiscalToolsResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('POST', '/swiss-fiscal/camt054', ({ body }) =>
      this.readCamt054(body as ReadCamt054Request),
    ),
    resourceRoute('GET', '/swiss-fiscal/vat-rates', ({ query }) =>
      this.listVatRates(query as ResourcePageQuery),
    ),
  ];

  /** Lists the Swiss VAT rates. */
  listVatRates(query: ResourcePageQuery = {}): Observable<ApiResponse<SwissVatRate[]>> {
    return this.http.get<ApiResponse<SwissVatRate[]>>(`${this.base}/swiss-fiscal/vat-rates`, {
      params: toHttpParams(query),
    });
  }

  /** Reads the entries of a camt.054 notification sent as XML text. */
  readCamt054(body: ReadCamt054Request): Observable<ApiResponse<Camt054Entry[]>> {
    return this.http.post<ApiResponse<Camt054Entry[]>>(`${this.base}/swiss-fiscal/camt054`, body);
  }
}

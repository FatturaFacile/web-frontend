import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  MarketRate,
  CreateMarketRateRequest,
  ImportMarketRatesRequest,
} from '../models/fx-market-rates-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `FX_MARKET_RATES_PAGE` screen. */
@Service()
export class FxMarketRatesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/fx-hedging/market-rates', ({ query }) =>
      this.listMarketRates(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/fx-hedging/market-rates', ({ body }) =>
      this.createMarketRate(body as CreateMarketRateRequest),
    ),
    resourceRoute('POST', '/fx-hedging/market-rates/import', ({ body }) =>
      this.importMarketRates(body as ImportMarketRatesRequest),
    ),
    resourceRoute('DELETE', '/fx-hedging/market-rates/{id}', ({ params }) =>
      this.deleteMarketRate(params['id']),
    ),
  ];

  /** Lists the rates of the company and the baseline, the newest day first. Query filters: base_currency, quote_currency, source, date (the rates quoted on it or before) and tenor_days. */
  listMarketRates(query: ResourcePageQuery = {}): Observable<ApiResponse<MarketRate[]>> {
    return this.http.get<ApiResponse<MarketRate[]>>(`${this.base}/fx-hedging/market-rates`, {
      params: toHttpParams(query),
    });
  }

  /** Stores a manual override of a spot or a forward point; the same day, pair, tenor and source replace the earlier one. Send an "Idempotency-Key" header to make retries safe. */
  createMarketRate(body: CreateMarketRateRequest): Observable<ApiResponse<MarketRate>> {
    return this.http.post<ApiResponse<MarketRate>>(`${this.base}/fx-hedging/market-rates`, body);
  }

  /** Deletes a rate of the company (soft delete); a baseline rate is read-only and answers 404. */
  deleteMarketRate(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/fx-hedging/market-rates/${encodeURIComponent(id)}`);
  }

  /** Imports the daily fixing of the ECB (foreign currencies per EUR) or of the SNB (CHF per foreign currency). Send an "Idempotency-Key" header to make retries safe. */
  importMarketRates(body: ImportMarketRatesRequest): Observable<ApiResponse<MarketRate[]>> {
    return this.http.post<ApiResponse<MarketRate[]>>(
      `${this.base}/fx-hedging/market-rates/import`,
      body,
    );
  }
}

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
  CashPool,
  CashPoolDetail,
  Participant,
  Liquidation,
  UpdateCashPoolRequest,
  UpdateCashPoolParticipantRequest,
} from '../models/fx-market-rates-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `FX_MARKET_RATES_PAGE` screen. */
@Service()
export class FxMarketRatesResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/fx-hedging/cash-pools', ({ query }) =>
      this.listCashPools(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/fx-hedging/cash-pools/{id}', ({ params }) =>
      this.getCashPool(params['id']),
    ),
    resourceRoute('PUT', '/fx-hedging/cash-pools/{id}', ({ params, body }) =>
      this.updateCashPool(params['id'], body as UpdateCashPoolRequest),
    ),
    resourceRoute('GET', '/fx-hedging/cash-pools/{id}/liquidations', ({ params }) =>
      this.listCashPoolLiquidations(params['id']),
    ),
    resourceRoute(
      'PUT',
      '/fx-hedging/cash-pools/{id}/participants/{participantId}',
      ({ params, body }) =>
        this.updateCashPoolParticipant(
          params['id'],
          params['participantId'],
          body as UpdateCashPoolParticipantRequest,
        ),
    ),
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

  /** Lists the group cash pool structures by name. Query filters: status and pooling_type. */
  listCashPools(query: ResourcePageQuery = {}): Observable<ApiResponse<CashPool[]>> {
    return this.http.get<ApiResponse<CashPool[]>>(`${this.base}/fx-hedging/cash-pools`, {
      params: toHttpParams(query),
    });
  }

  /** Shows a cash pool with its participants. */
  getCashPool(id: string): Observable<ApiResponse<CashPoolDetail>> {
    return this.http.get<ApiResponse<CashPoolDetail>>(
      `${this.base}/fx-hedging/cash-pools/${encodeURIComponent(id)}`,
    );
  }

  /** Lists the posted quarterly liquidations of the pool with their notes. */
  listCashPoolLiquidations(id: string): Observable<ApiResponse<Liquidation[]>> {
    return this.http.get<ApiResponse<Liquidation[]>>(
      `${this.base}/fx-hedging/cash-pools/${encodeURIComponent(id)}/liquidations`,
    );
  }

  /** Changes a cash pool that is not closed; the fields that are not sent keep their value. Send an "Idempotency-Key" header to make retries safe. */
  updateCashPool(id: string, body: UpdateCashPoolRequest): Observable<ApiResponse<CashPool>> {
    return this.http.put<ApiResponse<CashPool>>(
      `${this.base}/fx-hedging/cash-pools/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Changes a participant (band, intercompany account, jurisdiction, active flag); the fields that are not sent keep their value. Send an "Idempotency-Key" header to make retries safe. */
  updateCashPoolParticipant(
    id: string,
    participantId: string,
    body: UpdateCashPoolParticipantRequest,
  ): Observable<ApiResponse<Participant>> {
    return this.http.put<ApiResponse<Participant>>(
      `${this.base}/fx-hedging/cash-pools/${encodeURIComponent(id)}/participants/${encodeURIComponent(participantId)}`,
      body,
    );
  }
}

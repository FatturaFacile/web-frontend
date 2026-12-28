import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  TaxJurisdiction,
  TaxRateVersion,
  CreateRateVersionRequest,
  CreateExchangeRateRequest,
  ExchangeRatesStored,
  ValidateVatRequest,
  VatValidation,
  TaxMatrixRule,
  CreateMatrixRuleRequest,
  CreateTransactionRequest,
  TaxDetermination,
  BuildPeppolXmlRequest,
  PeppolXml,
} from '../models/tax-engine-setup-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `TAX_ENGINE_SETUP_PAGE` screen. */
@Service()
export class TaxEngineSetupResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('POST', '/tax-engine/exchange-rates', ({ body }) =>
      this.createExchangeRate(body as CreateExchangeRateRequest),
    ),
    resourceRoute('GET', '/tax-engine/jurisdictions', ({ query }) =>
      this.listJurisdictions(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/tax-engine/peppol-xml', ({ body }) =>
      this.buildPeppolXml(body as BuildPeppolXmlRequest),
    ),
    resourceRoute('POST', '/tax-engine/rate-versions', ({ body }) =>
      this.createRateVersion(body as CreateRateVersionRequest),
    ),
    resourceRoute('GET', '/tax-engine/rules-matrix', ({ query }) =>
      this.listRulesMatrix(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/tax-engine/rules-matrix', ({ body }) =>
      this.createMatrixRule(body as CreateMatrixRuleRequest),
    ),
    resourceRoute('POST', '/tax-engine/transactions', ({ body }) =>
      this.createTransaction(body as CreateTransactionRequest),
    ),
    resourceRoute('POST', '/tax-engine/validate-vat', ({ body }) =>
      this.validateVat(body as ValidateVatRequest),
    ),
  ];

  /** Lists the active jurisdictions with their rates. */
  listJurisdictions(query: ResourcePageQuery = {}): Observable<ApiResponse<TaxJurisdiction[]>> {
    return this.http.get<ApiResponse<TaxJurisdiction[]>>(`${this.base}/tax-engine/jurisdictions`, {
      params: toHttpParams(query),
    });
  }

  /** Stores a rate of the company. Send an "Idempotency-Key" header to make retries safe. */
  createRateVersion(body: CreateRateVersionRequest): Observable<ApiResponse<TaxRateVersion>> {
    return this.http.post<ApiResponse<TaxRateVersion>>(
      `${this.base}/tax-engine/rate-versions`,
      body,
    );
  }

  /** Stores euro reference rates. Send an "Idempotency-Key" header to make retries safe. */
  createExchangeRate(
    body: CreateExchangeRateRequest,
  ): Observable<ApiResponse<ExchangeRatesStored>> {
    return this.http.post<ApiResponse<ExchangeRatesStored>>(
      `${this.base}/tax-engine/exchange-rates`,
      body,
    );
  }

  /** Checks the format of a VAT or UID number. */
  validateVat(body: ValidateVatRequest): Observable<ApiResponse<VatValidation>> {
    return this.http.post<ApiResponse<VatValidation>>(`${this.base}/tax-engine/validate-vat`, body);
  }

  /** Lists the active rules by priority. */
  listRulesMatrix(query: ResourcePageQuery = {}): Observable<ApiResponse<TaxMatrixRule[]>> {
    return this.http.get<ApiResponse<TaxMatrixRule[]>>(`${this.base}/tax-engine/rules-matrix`, {
      params: toHttpParams(query),
    });
  }

  /** Stores a rule of the company. Send an "Idempotency-Key" header to make retries safe. */
  createMatrixRule(body: CreateMatrixRuleRequest): Observable<ApiResponse<TaxMatrixRule>> {
    return this.http.post<ApiResponse<TaxMatrixRule>>(`${this.base}/tax-engine/rules-matrix`, body);
  }

  /** Records a posted cross-border line in the ledger. Send an "Idempotency-Key" header to make retries safe. */
  createTransaction(body: CreateTransactionRequest): Observable<ApiResponse<TaxDetermination>> {
    return this.http.post<ApiResponse<TaxDetermination>>(
      `${this.base}/tax-engine/transactions`,
      body,
    );
  }

  /** Builds the UBL 2.1 document of a supply. */
  buildPeppolXml(body: BuildPeppolXmlRequest): Observable<ApiResponse<PeppolXml>> {
    return this.http.post<ApiResponse<PeppolXml>>(`${this.base}/tax-engine/peppol-xml`, body);
  }
}

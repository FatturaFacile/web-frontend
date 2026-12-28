import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  VerrechnungssteuerDeclarationsQuery,
  TaxVstDeclaration,
  CreateVerrechnungssteuerDeclarationRequest,
  RecordVerrechnungssteuerDeclarationPaymentRequest,
  PreviewVerrechnungssteuerRequest,
  TaxVstPreview,
  VerrechnungssteuerRefundClaimsQuery,
  TaxVstRefundClaim,
  CreateVerrechnungssteuerRefundClaimRequest,
  TaxVstDeadline,
  ComputeLatePaymentCostRequest,
  TaxSwissLateCost,
} from '../models/verrechnungssteuer-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `VERRECHNUNGSSTEUER_PAGE` screen. */
@Service()
export class VerrechnungssteuerResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('POST', '/tax-payments/swiss/late-payment-cost', ({ body }) =>
      this.computeLatePaymentCost(body as ComputeLatePaymentCostRequest),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/deadlines', ({ query }) =>
      this.listVerrechnungssteuerDeadlines(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/declarations', ({ query }) =>
      this.listVerrechnungssteuerDeclarations(query as VerrechnungssteuerDeclarationsQuery),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/declarations', ({ body }) =>
      this.createVerrechnungssteuerDeclaration(body as CreateVerrechnungssteuerDeclarationRequest),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/declarations/{id}', ({ params }) =>
      this.getVerrechnungssteuerDeclaration(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/declarations/{id}/declare',
      ({ params }) => this.declareVerrechnungssteuerDeclaration(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/declarations/{id}/payment',
      ({ params, body }) =>
        this.recordVerrechnungssteuerDeclarationPayment(
          params['id'],
          body as RecordVerrechnungssteuerDeclarationPaymentRequest,
        ),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/preview', ({ body }) =>
      this.previewVerrechnungssteuer(body as PreviewVerrechnungssteuerRequest),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/refund-claims', ({ query }) =>
      this.listVerrechnungssteuerRefundClaims(query as VerrechnungssteuerRefundClaimsQuery),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/refund-claims', ({ body }) =>
      this.createVerrechnungssteuerRefundClaim(body as CreateVerrechnungssteuerRefundClaimRequest),
    ),
    resourceRoute(
      'GET',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}',
      ({ params }) => this.getVerrechnungssteuerRefundClaim(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}/file',
      ({ params }) => this.fileVerrechnungssteuerRefundClaim(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}/refund',
      ({ params, body }) =>
        this.refundVerrechnungssteuerRefundClaim(
          params['id'],
          body as RecordVerrechnungssteuerDeclarationPaymentRequest,
        ),
    ),
  ];

  /** Lists the declarations. */
  listVerrechnungssteuerDeclarations(
    query: VerrechnungssteuerDeclarationsQuery = {},
  ): Observable<ApiResponse<TaxVstDeclaration[]>> {
    return this.http.get<ApiResponse<TaxVstDeclaration[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations`,
      { params: toHttpParams(query) },
    );
  }

  /** Shows a declaration. */
  getVerrechnungssteuerDeclaration(id: string): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.get<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}`,
    );
  }

  /** Declares a taxable benefit (form 103 or 102). Send an "Idempotency-Key" header to make retries safe. */
  createVerrechnungssteuerDeclaration(
    body: CreateVerrechnungssteuerDeclarationRequest,
  ): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations`,
      body,
    );
  }

  /** Marks a declaration as filed with the ESTV. */
  declareVerrechnungssteuerDeclaration(id: string): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}/declare`,
      {},
    );
  }

  /** Records the payment of the tax to the ESTV. */
  recordVerrechnungssteuerDeclarationPayment(
    id: string,
    body: RecordVerrechnungssteuerDeclarationPaymentRequest,
  ): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}/payment`,
      body,
    );
  }

  /** Computes the tax and the deadlines of a benefit without storing anything. */
  previewVerrechnungssteuer(
    body: PreviewVerrechnungssteuerRequest,
  ): Observable<ApiResponse<TaxVstPreview>> {
    return this.http.post<ApiResponse<TaxVstPreview>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/preview`,
      body,
    );
  }

  /** Lists the refund claims (form 25). */
  listVerrechnungssteuerRefundClaims(
    query: VerrechnungssteuerRefundClaimsQuery = {},
  ): Observable<ApiResponse<TaxVstRefundClaim[]>> {
    return this.http.get<ApiResponse<TaxVstRefundClaim[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims`,
      { params: toHttpParams(query) },
    );
  }

  /** Shows a refund claim. */
  getVerrechnungssteuerRefundClaim(id: string): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.get<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}`,
    );
  }

  /** Prepares a refund claim. Send an "Idempotency-Key" header to make retries safe. */
  createVerrechnungssteuerRefundClaim(
    body: CreateVerrechnungssteuerRefundClaimRequest,
  ): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims`,
      body,
    );
  }

  /** Files a refund claim; refused once it has expired. */
  fileVerrechnungssteuerRefundClaim(id: string): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}/file`,
      {},
    );
  }

  /** Records the refund received from the ESTV. */
  refundVerrechnungssteuerRefundClaim(
    id: string,
    body: RecordVerrechnungssteuerDeclarationPaymentRequest,
  ): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}/refund`,
      body,
    );
  }

  /** Lists the open payment and refund claim deadlines, nearest first. */
  listVerrechnungssteuerDeadlines(
    query: ResourcePageQuery = {},
  ): Observable<ApiResponse<TaxVstDeadline[]>> {
    return this.http.get<ApiResponse<TaxVstDeadline[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/deadlines`,
      { params: toHttpParams(query) },
    );
  }

  /** Computes the interest of a late payment. */
  computeLatePaymentCost(
    body: ComputeLatePaymentCostRequest,
  ): Observable<ApiResponse<TaxSwissLateCost>> {
    return this.http.post<ApiResponse<TaxSwissLateCost>>(
      `${this.base}/tax-payments/swiss/late-payment-cost`,
      body,
    );
  }
}

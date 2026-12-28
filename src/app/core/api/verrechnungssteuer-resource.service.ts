import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  DeclarationsQuery,
  TaxVstDeclaration,
  CreateDeclarationRequest,
  RecordDeclarationPaymentRequest,
  PreviewRequest,
  TaxVstPreview,
  RefundClaimsQuery,
  TaxVstRefundClaim,
  CreateRefundClaimRequest,
  TaxVstDeadline,
} from '../models/verrechnungssteuer-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `VERRECHNUNGSSTEUER_PAGE` screen. */
@Service()
export class VerrechnungssteuerResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/deadlines', ({ query }) =>
      this.listDeadlines(query as ResourcePageQuery),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/declarations', ({ query }) =>
      this.listDeclarations(query as DeclarationsQuery),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/declarations', ({ body }) =>
      this.createDeclaration(body as CreateDeclarationRequest),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/declarations/{id}', ({ params }) =>
      this.getDeclaration(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/declarations/{id}/declare',
      ({ params }) => this.declareDeclaration(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/declarations/{id}/payment',
      ({ params, body }) =>
        this.recordDeclarationPayment(params['id'], body as RecordDeclarationPaymentRequest),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/preview', ({ body }) =>
      this.preview(body as PreviewRequest),
    ),
    resourceRoute('GET', '/tax-payments/swiss/verrechnungssteuer/refund-claims', ({ query }) =>
      this.listRefundClaims(query as RefundClaimsQuery),
    ),
    resourceRoute('POST', '/tax-payments/swiss/verrechnungssteuer/refund-claims', ({ body }) =>
      this.createRefundClaim(body as CreateRefundClaimRequest),
    ),
    resourceRoute(
      'GET',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}',
      ({ params }) => this.getRefundClaim(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}/file',
      ({ params }) => this.fileRefundClaim(params['id']),
    ),
    resourceRoute(
      'POST',
      '/tax-payments/swiss/verrechnungssteuer/refund-claims/{id}/refund',
      ({ params, body }) =>
        this.refundRefundClaim(params['id'], body as RecordDeclarationPaymentRequest),
    ),
  ];

  /** Lists the declarations. */
  listDeclarations(query: DeclarationsQuery = {}): Observable<ApiResponse<TaxVstDeclaration[]>> {
    return this.http.get<ApiResponse<TaxVstDeclaration[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations`,
      { params: toHttpParams(query) },
    );
  }

  /** Shows a declaration. */
  getDeclaration(id: string): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.get<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}`,
    );
  }

  /** Declares a taxable benefit (form 103 or 102). Send an "Idempotency-Key" header to make retries safe. */
  createDeclaration(body: CreateDeclarationRequest): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations`,
      body,
    );
  }

  /** Marks a declaration as filed with the ESTV. */
  declareDeclaration(id: string): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}/declare`,
      {},
    );
  }

  /** Records the payment of the tax to the ESTV. */
  recordDeclarationPayment(
    id: string,
    body: RecordDeclarationPaymentRequest,
  ): Observable<ApiResponse<TaxVstDeclaration>> {
    return this.http.post<ApiResponse<TaxVstDeclaration>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/declarations/${encodeURIComponent(id)}/payment`,
      body,
    );
  }

  /** Computes the tax and the deadlines of a benefit without storing anything. */
  preview(body: PreviewRequest): Observable<ApiResponse<TaxVstPreview>> {
    return this.http.post<ApiResponse<TaxVstPreview>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/preview`,
      body,
    );
  }

  /** Lists the refund claims (form 25). */
  listRefundClaims(query: RefundClaimsQuery = {}): Observable<ApiResponse<TaxVstRefundClaim[]>> {
    return this.http.get<ApiResponse<TaxVstRefundClaim[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims`,
      { params: toHttpParams(query) },
    );
  }

  /** Shows a refund claim. */
  getRefundClaim(id: string): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.get<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}`,
    );
  }

  /** Prepares a refund claim. Send an "Idempotency-Key" header to make retries safe. */
  createRefundClaim(body: CreateRefundClaimRequest): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims`,
      body,
    );
  }

  /** Files a refund claim; refused once it has expired. */
  fileRefundClaim(id: string): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}/file`,
      {},
    );
  }

  /** Records the refund received from the ESTV. */
  refundRefundClaim(
    id: string,
    body: RecordDeclarationPaymentRequest,
  ): Observable<ApiResponse<TaxVstRefundClaim>> {
    return this.http.post<ApiResponse<TaxVstRefundClaim>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/refund-claims/${encodeURIComponent(id)}/refund`,
      body,
    );
  }

  /** Lists the open payment and refund claim deadlines, nearest first. */
  listDeadlines(query: ResourcePageQuery = {}): Observable<ApiResponse<TaxVstDeadline[]>> {
    return this.http.get<ApiResponse<TaxVstDeadline[]>>(
      `${this.base}/tax-payments/swiss/verrechnungssteuer/deadlines`,
      { params: toHttpParams(query) },
    );
  }
}

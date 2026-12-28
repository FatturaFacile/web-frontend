import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  OpenItemsQuery,
  OpenItem,
  CreateOpenItemRequest,
  OpenItemEvent,
  UpdateOpenItemSkontoTermsRequest,
  BlockOpenItemRequest,
  PaymentRunsQuery,
  PaymentRun,
  CreatePaymentRunRequest,
  CancelPaymentRunRequest,
  PaymentRunPlan,
  AgingQuery,
  LedgerAging,
  SupplierTerm,
  CreateSupplierTermRequest,
  ParseSupplierTermsRequest,
  SupplierTermClause,
} from '../models/payables-ledger-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PAYABLES_LEDGER_PAGE` screen. */
@Service()
export class PayablesLedgerResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/accounts-payable/aging', ({ query }) =>
      this.getAging(query as AgingQuery),
    ),
    resourceRoute('GET', '/accounts-payable/open-items', ({ query }) =>
      this.listOpenItems(query as OpenItemsQuery),
    ),
    resourceRoute('POST', '/accounts-payable/open-items', ({ body }) =>
      this.createOpenItem(body as CreateOpenItemRequest),
    ),
    resourceRoute('GET', '/accounts-payable/open-items/{id}', ({ params }) =>
      this.getOpenItem(params['id']),
    ),
    resourceRoute('POST', '/accounts-payable/open-items/{id}/block', ({ params, body }) =>
      this.blockOpenItem(params['id'], body as BlockOpenItemRequest),
    ),
    resourceRoute('POST', '/accounts-payable/open-items/{id}/dispute', ({ params, body }) =>
      this.disputeOpenItem(params['id'], body as BlockOpenItemRequest),
    ),
    resourceRoute('GET', '/accounts-payable/open-items/{id}/history', ({ params }) =>
      this.listOpenItemHistory(params['id']),
    ),
    resourceRoute('POST', '/accounts-payable/open-items/{id}/release', ({ params, body }) =>
      this.releaseOpenItem(params['id'], body as BlockOpenItemRequest),
    ),
    resourceRoute('PUT', '/accounts-payable/open-items/{id}/skonto-terms', ({ params, body }) =>
      this.updateOpenItemSkontoTerms(params['id'], body as UpdateOpenItemSkontoTermsRequest),
    ),
    resourceRoute('GET', '/accounts-payable/payment-runs', ({ query }) =>
      this.listPaymentRuns(query as PaymentRunsQuery),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs', ({ body }) =>
      this.createPaymentRun(body as CreatePaymentRunRequest),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/preview', ({ body }) =>
      this.previewPaymentRuns(body as CreatePaymentRunRequest),
    ),
    resourceRoute('GET', '/accounts-payable/payment-runs/{id}', ({ params }) =>
      this.getPaymentRun(params['id']),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/approve', ({ params }) =>
      this.approvePaymentRun(params['id']),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/cancel', ({ params, body }) =>
      this.cancelPaymentRun(params['id'], body as CancelPaymentRunRequest),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/execute', ({ params }) =>
      this.executePaymentRun(params['id']),
    ),
    resourceRoute('DELETE', '/accounts-payable/payment-runs/{id}/items/{itemId}', ({ params }) =>
      this.deletePaymentRunItem(params['id'], params['itemId']),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/recall', ({ params }) =>
      this.recallPaymentRun(params['id']),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/reject', ({ params, body }) =>
      this.rejectPaymentRun(params['id'], body as BlockOpenItemRequest),
    ),
    resourceRoute('POST', '/accounts-payable/payment-runs/{id}/submit', ({ params }) =>
      this.submitPaymentRun(params['id']),
    ),
    resourceRoute('GET', '/accounts-payable/supplier-terms', ({ query }) =>
      this.listSupplierTerms(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/accounts-payable/supplier-terms', ({ body }) =>
      this.createSupplierTerm(body as CreateSupplierTermRequest),
    ),
    resourceRoute('POST', '/accounts-payable/supplier-terms/parse', ({ body }) =>
      this.parseSupplierTerms(body as ParseSupplierTermsRequest),
    ),
    resourceRoute('PUT', '/accounts-payable/supplier-terms/{id}', ({ params, body }) =>
      this.updateSupplierTerm(params['id'], body as CreateSupplierTermRequest),
    ),
    resourceRoute('DELETE', '/accounts-payable/supplier-terms/{id}', ({ params }) =>
      this.deleteSupplierTerm(params['id']),
    ),
  ];

  /** Lists the supplier open items with their cash discount figures. */
  listOpenItems(query: OpenItemsQuery = {}): Observable<ApiResponse<OpenItem[]>> {
    return this.http.get<ApiResponse<OpenItem[]>>(`${this.base}/accounts-payable/open-items`, {
      params: toHttpParams(query),
    });
  }

  /** Shows a supplier open item. */
  getOpenItem(id: string): Observable<ApiResponse<OpenItem>> {
    return this.http.get<ApiResponse<OpenItem>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}`,
    );
  }

  /** Registers a manual supplier open item. */
  createOpenItem(body: CreateOpenItemRequest): Observable<ApiResponse<OpenItem>> {
    return this.http.post<ApiResponse<OpenItem>>(`${this.base}/accounts-payable/open-items`, body);
  }

  /** Lists the audit history of an open item, oldest first. */
  listOpenItemHistory(id: string): Observable<ApiResponse<OpenItemEvent[]>> {
    return this.http.get<ApiResponse<OpenItemEvent[]>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}/history`,
    );
  }

  /** Sets or clears the cash discount terms of one document, overriding the supplier terms. */
  updateOpenItemSkontoTerms(
    id: string,
    body: UpdateOpenItemSkontoTermsRequest,
  ): Observable<ApiResponse<OpenItem>> {
    return this.http.put<ApiResponse<OpenItem>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}/skonto-terms`,
      body,
    );
  }

  /** Puts an open item under administrative block. */
  blockOpenItem(id: string, body: BlockOpenItemRequest): Observable<ApiResponse<OpenItem>> {
    return this.http.post<ApiResponse<OpenItem>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}/block`,
      body,
    );
  }

  /** Puts an open item in dispute. */
  disputeOpenItem(id: string, body: BlockOpenItemRequest): Observable<ApiResponse<OpenItem>> {
    return this.http.post<ApiResponse<OpenItem>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}/dispute`,
      body,
    );
  }

  /** Lifts the dispute or the administrative block of an open item. */
  releaseOpenItem(id: string, body: BlockOpenItemRequest): Observable<ApiResponse<OpenItem>> {
    return this.http.post<ApiResponse<OpenItem>>(
      `${this.base}/accounts-payable/open-items/${encodeURIComponent(id)}/release`,
      body,
    );
  }

  /** Lists the payment runs, newest first. */
  listPaymentRuns(query: PaymentRunsQuery = {}): Observable<ApiResponse<PaymentRun[]>> {
    return this.http.get<ApiResponse<PaymentRun[]>>(`${this.base}/accounts-payable/payment-runs`, {
      params: toHttpParams(query),
    });
  }

  /** Shows a payment run with its rows, transfers and offsets. */
  getPaymentRun(id: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.get<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}`,
    );
  }

  /** Prepares a draft payment run and reserves its open items. */
  createPaymentRun(body: CreatePaymentRunRequest): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs`,
      body,
    );
  }

  /** Sends a draft run to the CFO. */
  submitPaymentRun(id: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/submit`,
      {},
    );
  }

  /** Takes a run back from the CFO. */
  recallPaymentRun(id: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/recall`,
      {},
    );
  }

  /** Takes an invoice out of a draft run: the credit notes, the cash discount and the transfers are worked out again. */
  deletePaymentRunItem(id: string, itemId: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.delete<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`,
    );
  }

  /** Cancels a run that was not executed. */
  cancelPaymentRun(id: string, body: CancelPaymentRunRequest): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/cancel`,
      body,
    );
  }

  /** Previews a payment run without saving it. */
  previewPaymentRuns(body: CreatePaymentRunRequest): Observable<ApiResponse<PaymentRunPlan>> {
    return this.http.post<ApiResponse<PaymentRunPlan>>(
      `${this.base}/accounts-payable/payment-runs/preview`,
      body,
    );
  }

  /** Approves a pending run (not the person who prepared or submitted it). */
  approvePaymentRun(id: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/approve`,
      {},
    );
  }

  /** Rejects a pending run, which frees its items. */
  rejectPaymentRun(id: string, body: BlockOpenItemRequest): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/reject`,
      body,
    );
  }

  /** Executes an authorized run: the payments are recorded and the items closed. */
  executePaymentRun(id: string): Observable<ApiResponse<PaymentRun>> {
    return this.http.post<ApiResponse<PaymentRun>>(
      `${this.base}/accounts-payable/payment-runs/${encodeURIComponent(id)}/execute`,
      {},
    );
  }

  /** The aging report of the open supplier invoices, with the detail lines of each supplier unless "detail" is off. */
  getAging(query: AgingQuery = {}): Observable<ApiResponse<LedgerAging>> {
    return this.http.get<ApiResponse<LedgerAging>>(`${this.base}/accounts-payable/aging`, {
      params: toHttpParams(query),
    });
  }

  /** Lists the cash-discount agreements, optionally of one supplier. */
  listSupplierTerms(query: ResourcePageQuery = {}): Observable<ApiResponse<SupplierTerm[]>> {
    return this.http.get<ApiResponse<SupplierTerm[]>>(
      `${this.base}/accounts-payable/supplier-terms`,
      { params: toHttpParams(query) },
    );
  }

  /** Registers a cash-discount agreement, given as a percentage and days or as the text of the payment clause. */
  createSupplierTerm(body: CreateSupplierTermRequest): Observable<ApiResponse<SupplierTerm>> {
    return this.http.post<ApiResponse<SupplierTerm>>(
      `${this.base}/accounts-payable/supplier-terms`,
      body,
    );
  }

  /** Changes a cash-discount agreement. */
  updateSupplierTerm(
    id: string,
    body: CreateSupplierTermRequest,
  ): Observable<ApiResponse<SupplierTerm>> {
    return this.http.put<ApiResponse<SupplierTerm>>(
      `${this.base}/accounts-payable/supplier-terms/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Removes a cash-discount agreement. */
  deleteSupplierTerm(id: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/accounts-payable/supplier-terms/${encodeURIComponent(id)}`,
    );
  }

  /** Reads the cash-discount terms of a payment clause without saving anything. */
  parseSupplierTerms(body: ParseSupplierTermsRequest): Observable<ApiResponse<SupplierTermClause>> {
    return this.http.post<ApiResponse<SupplierTermClause>>(
      `${this.base}/accounts-payable/supplier-terms/parse`,
      body,
    );
  }
}

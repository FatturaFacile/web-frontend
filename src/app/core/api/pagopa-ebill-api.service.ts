import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  EbillHubBiller,
  EbillHubBillerPayload,
  EbillHubDictionary,
  EbillHubDispatchPayload,
  EbillHubLookupPayload,
  EbillHubSubscription,
  EbillHubSubscriptionFilters,
  EbillHubTransmission,
  EbillHubTransmissionFilters,
  PagoPaBoard,
  PagoPaBoardFilters,
  PagoPaConfig,
  PagoPaConfigPayload,
  PagoPaDebtPosition,
  PagoPaDebtPositionFilters,
  PagoPaDebtPositionPayload,
  PagoPaDictionary,
  PagoPaFlow,
  PagoPaManualReconcilePayload,
  PagoPaPayloadImport,
  PagoPaPublishBatchPayload,
  PagoPaPublishResult,
  PagoPaReceipt,
  PeConnectionTest,
  PeEnvelope,
} from '../models';

type Envelope<T> = Observable<PeEnvelope<T>>;

/** Endpoints of the PagoPA national node (`fiscal/pagopa`) and of the Swiss eBill hub (`fiscal/ebill`), Mod 351. */
@Service()
export class PagoPaEbillApiService {
  private readonly http = inject(HttpClient);
  private readonly pagopa = `${environment.apiBaseUrl}/fiscal/pagopa`;
  private readonly ebill = `${environment.apiBaseUrl}/fiscal/ebill`;

  // --- PagoPA: dictionary and configuration ---

  getPagoPaDictionary(): Envelope<PagoPaDictionary> {
    return this.http.get<PeEnvelope<PagoPaDictionary>>(`${this.pagopa}/dictionary`);
  }

  listConfigs(): Envelope<PagoPaConfig[]> {
    return this.http.get<PeEnvelope<PagoPaConfig[]>>(`${this.pagopa}/configs`);
  }

  saveConfig(payload: PagoPaConfigPayload, id: string | null = null): Envelope<PagoPaConfig> {
    return id === null
      ? this.http.post<PeEnvelope<PagoPaConfig>>(`${this.pagopa}/configs`, payload)
      : this.http.put<PeEnvelope<PagoPaConfig>>(`${this.pagopa}/configs/${id}`, payload);
  }

  deleteConfig(id: string): Envelope<null> {
    return this.http.delete<PeEnvelope<null>>(`${this.pagopa}/configs/${id}`);
  }

  testConfig(id: string): Envelope<PeConnectionTest> {
    return this.http.post<PeEnvelope<PeConnectionTest>>(
      `${this.pagopa}/configs/${id}/test-connection`,
      {},
    );
  }

  // --- PagoPA: debt positions and notices ---

  listDebtPositions(filters: PagoPaDebtPositionFilters = {}): Envelope<PagoPaDebtPosition[]> {
    return this.http.get<PeEnvelope<PagoPaDebtPosition[]>>(`${this.pagopa}/debt-positions`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getDebtPosition(id: string): Envelope<PagoPaDebtPosition> {
    return this.http.get<PeEnvelope<PagoPaDebtPosition>>(`${this.pagopa}/debt-positions/${id}`);
  }

  createDebtPosition(payload: PagoPaDebtPositionPayload): Envelope<PagoPaDebtPosition> {
    return this.http.post<PeEnvelope<PagoPaDebtPosition>>(`${this.pagopa}/debt-positions`, payload);
  }

  publishBatch(payload: PagoPaPublishBatchPayload): Envelope<PagoPaPublishResult> {
    return this.http.post<PeEnvelope<PagoPaPublishResult>>(
      `${this.pagopa}/debt-positions/publish-batch`,
      payload,
    );
  }

  cancelDebtPosition(id: string): Envelope<PagoPaDebtPosition> {
    return this.http.post<PeEnvelope<PagoPaDebtPosition>>(
      `${this.pagopa}/debt-positions/${id}/cancel`,
      {},
    );
  }

  notifyAppIo(id: string): Envelope<PagoPaDebtPosition> {
    return this.http.post<PeEnvelope<PagoPaDebtPosition>>(
      `${this.pagopa}/debt-positions/${id}/notify-app-io`,
      {},
    );
  }

  /** The payment notice (avviso di pagamento) as a PDF. */
  downloadNotice(id: string): Observable<Blob> {
    return this.http.get(`${this.pagopa}/debt-positions/${id}/notice`, { responseType: 'blob' });
  }

  /** The debt position of an invoice; the API answers 404 when the invoice has none. */
  getDebtPositionByInvoice(invoiceId: string): Envelope<PagoPaDebtPosition> {
    return this.http.get<PeEnvelope<PagoPaDebtPosition>>(
      `${this.pagopa}/debt-positions/by-invoice/${invoiceId}`,
    );
  }

  exportDebtPositions(filters: PagoPaDebtPositionFilters = {}): Observable<Blob> {
    return this.http.get(`${this.pagopa}/debt-positions/export`, {
      params: toHttpParams({ ...filters }),
      responseType: 'blob',
    });
  }

  // --- PagoPA: receipts, flows and reconciliation ---

  listReceipts(filters: { page?: number; per_page?: number } = {}): Envelope<PagoPaReceipt[]> {
    return this.http.get<PeEnvelope<PagoPaReceipt[]>>(`${this.pagopa}/rt-receipts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  ingestReceipt(payload: PagoPaPayloadImport): Envelope<PagoPaReceipt> {
    return this.http.post<PeEnvelope<PagoPaReceipt>>(`${this.pagopa}/rt-receipts/ingest`, payload);
  }

  listFlows(filters: { page?: number; per_page?: number } = {}): Envelope<PagoPaFlow[]> {
    return this.http.get<PeEnvelope<PagoPaFlow[]>>(`${this.pagopa}/fdr-flows`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getFlow(id: string): Envelope<PagoPaFlow> {
    return this.http.get<PeEnvelope<PagoPaFlow>>(`${this.pagopa}/fdr-flows/${id}`);
  }

  importFlow(payload: PagoPaPayloadImport): Envelope<PagoPaFlow> {
    return this.http.post<PeEnvelope<PagoPaFlow>>(`${this.pagopa}/fdr-flows/import`, payload);
  }

  reconcileFlow(id: string, bankStatementLineId: string | null = null): Envelope<PagoPaFlow> {
    return this.http.post<PeEnvelope<PagoPaFlow>>(`${this.pagopa}/fdr-flows/${id}/reconcile`, {
      bank_statement_line_id: bankStatementLineId,
    });
  }

  getBoard(filters: PagoPaBoardFilters = {}): Envelope<PagoPaBoard> {
    return this.http.get<PeEnvelope<PagoPaBoard>>(`${this.pagopa}/reconciliation/board`, {
      params: toHttpParams({ ...filters }),
    });
  }

  reconcileManually(payload: PagoPaManualReconcilePayload): Envelope<PagoPaFlow> {
    return this.http.post<PeEnvelope<PagoPaFlow>>(`${this.pagopa}/reconciliation/manual`, payload);
  }

  // --- eBill hub ---

  getEbillDictionary(): Envelope<EbillHubDictionary> {
    return this.http.get<PeEnvelope<EbillHubDictionary>>(`${this.ebill}/dictionary`);
  }

  listBillers(): Envelope<EbillHubBiller[]> {
    return this.http.get<PeEnvelope<EbillHubBiller[]>>(`${this.ebill}/billers`);
  }

  saveBiller(payload: EbillHubBillerPayload, id: string | null = null): Envelope<EbillHubBiller> {
    return id === null
      ? this.http.post<PeEnvelope<EbillHubBiller>>(`${this.ebill}/billers`, payload)
      : this.http.put<PeEnvelope<EbillHubBiller>>(`${this.ebill}/billers/${id}`, payload);
  }

  deleteBiller(id: string): Envelope<null> {
    return this.http.delete<PeEnvelope<null>>(`${this.ebill}/billers/${id}`);
  }

  testBiller(id: string): Envelope<PeConnectionTest> {
    return this.http.post<PeEnvelope<PeConnectionTest>>(
      `${this.ebill}/billers/${id}/test-connection`,
      {},
    );
  }

  listRecipients(filters: EbillHubSubscriptionFilters = {}): Envelope<EbillHubSubscription[]> {
    return this.http.get<PeEnvelope<EbillHubSubscription[]>>(`${this.ebill}/recipients`, {
      params: toHttpParams({ ...filters }),
    });
  }

  lookupRecipient(payload: EbillHubLookupPayload): Envelope<EbillHubSubscription> {
    return this.http.post<PeEnvelope<EbillHubSubscription>>(
      `${this.ebill}/recipients/lookup`,
      payload,
    );
  }

  getRecipientsOfCustomer(customerId: string): Envelope<EbillHubSubscription[]> {
    return this.http.get<PeEnvelope<EbillHubSubscription[]>>(
      `${this.ebill}/recipients/by-customer/${customerId}`,
    );
  }

  listTransmissions(filters: EbillHubTransmissionFilters = {}): Envelope<EbillHubTransmission[]> {
    return this.http.get<PeEnvelope<EbillHubTransmission[]>>(`${this.ebill}/transmissions`, {
      params: toHttpParams({ ...filters }),
    });
  }

  dispatch(payload: EbillHubDispatchPayload): Envelope<EbillHubTransmission> {
    return this.http.post<PeEnvelope<EbillHubTransmission>>(
      `${this.ebill}/transmissions/dispatch`,
      payload,
    );
  }

  triggerFallback(id: string): Envelope<EbillHubTransmission> {
    return this.http.post<PeEnvelope<EbillHubTransmission>>(
      `${this.ebill}/transmissions/${id}/fallback`,
      {},
    );
  }

  redispatch(id: string): Envelope<EbillHubTransmission> {
    return this.http.post<PeEnvelope<EbillHubTransmission>>(
      `${this.ebill}/transmissions/${id}/redispatch`,
      {},
    );
  }

  syncTransmissions(): Envelope<{ updated: number }> {
    return this.http.post<PeEnvelope<{ updated: number }>>(`${this.ebill}/transmissions/sync`, {});
  }

  /** The latest transmission of an invoice; the API answers 404 when there is none. */
  getTransmissionByInvoice(invoiceId: string): Envelope<EbillHubTransmission> {
    return this.http.get<PeEnvelope<EbillHubTransmission>>(
      `${this.ebill}/transmissions/by-invoice/${invoiceId}`,
    );
  }
}

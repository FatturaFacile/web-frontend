import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  OaiAnnuairePayload,
  OaiApiLog,
  OaiCashier,
  OaiCashierPayload,
  OaiConfiguration,
  OaiConfigurationChanges,
  OaiConfigurationPayload,
  OaiConfigurableCountry,
  OaiConnectionTest,
  OaiDashboard,
  OaiEnvelope,
  OaiEreport,
  OaiEreportPayload,
  OaiForeignCountry,
  OaiForeignInvoicePayload,
  OaiFrResponsePayload,
  OaiImportPayload,
  OaiInvoice,
  OaiInvoiceEvent,
  OaiInvoiceFilters,
  OaiItalianSendPayload,
  OaiMeta,
  OaiReceipt,
  OaiReceiptFilters,
  OaiReceiptKind,
  OaiReceiptPayload,
  OaiReturnableItem,
  OaiReturnPayload,
  OaiSettings,
  OaiSettingsPayload,
  OaiStoreActionPayload,
  OaiStoreEvent,
  OaiSyncResult,
  OaiWebhookEvent,
  OaiXmlValidation,
} from '../models';

type Envelope<T> = Observable<OaiEnvelope<T>>;

/** Endpoints of the OpenAPI.com Invoice module: connection, company configurations, invoices (SDI / EU / WW), receipts, stores, reporting and logs. */
@Service()
export class OpenApiInvoiceApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/openapi-invoice`;

  // --- Settings, reference data, dashboard ---

  getSettings(): Envelope<OaiSettings> {
    return this.http.get<OaiEnvelope<OaiSettings>>(`${this.base}/settings`);
  }

  saveSettings(payload: OaiSettingsPayload): Envelope<OaiSettings> {
    return this.http.put<OaiEnvelope<OaiSettings>>(`${this.base}/settings`, payload);
  }

  testConnection(): Envelope<OaiConnectionTest> {
    return this.http.post<OaiEnvelope<OaiConnectionTest>>(
      `${this.base}/settings/test-connection`,
      {},
    );
  }

  rotateWebhookSecret(): Envelope<OaiSettings> {
    return this.http.post<OaiEnvelope<OaiSettings>>(
      `${this.base}/settings/rotate-webhook-secret`,
      {},
    );
  }

  getMeta(): Envelope<OaiMeta> {
    return this.http.get<OaiEnvelope<OaiMeta>>(`${this.base}/meta`);
  }

  getDashboard(): Envelope<OaiDashboard> {
    return this.http.get<OaiEnvelope<OaiDashboard>>(`${this.base}/dashboard`);
  }

  // --- Company configurations ---

  listConfigurations(country?: OaiConfigurableCountry): Envelope<OaiConfiguration[]> {
    return this.http.get<OaiEnvelope<OaiConfiguration[]>>(`${this.base}/configurations`, {
      params: toHttpParams({ country, per_page: 100 }),
    });
  }

  syncConfigurations(country?: OaiConfigurableCountry): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/configurations/sync`, {
      country,
    });
  }

  createConfiguration(payload: OaiConfigurationPayload): Envelope<OaiConfiguration> {
    return this.http.post<OaiEnvelope<OaiConfiguration>>(`${this.base}/configurations`, payload);
  }

  refreshConfiguration(id: string): Envelope<OaiConfiguration> {
    return this.http.post<OaiEnvelope<OaiConfiguration>>(
      `${this.base}/configurations/${id}/refresh`,
      {},
    );
  }

  updateConfiguration(id: string, changes: OaiConfigurationChanges): Envelope<OaiConfiguration> {
    return this.http.patch<OaiEnvelope<OaiConfiguration>>(
      `${this.base}/configurations/${id}`,
      changes,
    );
  }

  deleteConfiguration(id: string): Envelope<null> {
    return this.http.delete<OaiEnvelope<null>>(`${this.base}/configurations/${id}`);
  }

  registerCallbacks(id: string, events?: string[]): Envelope<OaiConfiguration> {
    return this.http.post<OaiEnvelope<OaiConfiguration>>(
      `${this.base}/configurations/${id}/callbacks`,
      events ? { events } : {},
    );
  }

  updateStoreCashRegisters(
    id: string,
    storeId: string,
    cashRegisters: { cr_id?: string; label: string }[],
  ): Envelope<OaiConfiguration> {
    return this.http.patch<OaiEnvelope<OaiConfiguration>>(
      `${this.base}/configurations/${id}/stores/${encodeURIComponent(storeId)}`,
      { cash_registers: cashRegisters },
    );
  }

  updateCashRegister(
    id: string,
    storeId: string,
    cashRegisterId: string,
    label: string,
  ): Envelope<OaiConfiguration> {
    return this.http.patch<OaiEnvelope<OaiConfiguration>>(
      `${this.base}/configurations/${id}/stores/${encodeURIComponent(storeId)}/cash-registers/${encodeURIComponent(cashRegisterId)}`,
      { label },
    );
  }

  getAnnuaire(id: string): Envelope<Record<string, unknown>> {
    return this.http.get<OaiEnvelope<Record<string, unknown>>>(
      `${this.base}/configurations/${id}/annuaire`,
    );
  }

  updateAnnuaire(id: string, payload: OaiAnnuairePayload): Envelope<Record<string, unknown>> {
    return this.http.patch<OaiEnvelope<Record<string, unknown>>>(
      `${this.base}/configurations/${id}/annuaire`,
      payload,
    );
  }

  deleteAnnuaire(id: string): Envelope<null> {
    return this.http.delete<OaiEnvelope<null>>(`${this.base}/configurations/${id}/annuaire`);
  }

  // --- Invoices ---

  listInvoices(filters: OaiInvoiceFilters = {}): Envelope<OaiInvoice[]> {
    return this.http.get<OaiEnvelope<OaiInvoice[]>>(`${this.base}/invoices`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getInvoice(id: string): Envelope<OaiInvoice> {
    return this.http.get<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/${id}`);
  }

  getInvoiceTimeline(id: string): Envelope<OaiInvoiceEvent[]> {
    return this.http.get<OaiEnvelope<OaiInvoiceEvent[]>>(`${this.base}/invoices/${id}/timeline`);
  }

  validateXml(xml: string): Envelope<OaiXmlValidation> {
    return this.http.post<OaiEnvelope<OaiXmlValidation>>(`${this.base}/invoices/validate`, { xml });
  }

  sendItalianInvoice(payload: OaiItalianSendPayload): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/italian`, payload);
  }

  sendForeignInvoice(
    country: OaiForeignCountry,
    payload: OaiForeignInvoicePayload,
  ): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(
      `${this.base}/invoices/${country}/send`,
      payload,
    );
  }

  importInvoice(payload: OaiImportPayload): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/import`, payload);
  }

  simulateSupplierInvoice(fiscalId: string, invoice?: string): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/simulate-supplier`, {
      fiscal_id: fiscalId,
      invoice,
    });
  }

  syncInvoices(country: OaiConfigurableCountry): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/invoices/sync`, { country });
  }

  refreshInvoice(id: string): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/${id}/refresh`, {});
  }

  retryInvoice(id: string): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/${id}/retry`, {});
  }

  respondToInvoice(id: string, payload: OaiFrResponsePayload): Envelope<OaiInvoice> {
    return this.http.post<OaiEnvelope<OaiInvoice>>(`${this.base}/invoices/${id}/response`, payload);
  }

  downloadInvoice(id: string, format: 'xml' | 'pdf'): Observable<Blob> {
    return this.http.get(`${this.base}/invoices/${id}/download/${format}`, {
      responseType: 'blob',
    });
  }

  downloadAttachment(id: string, index: number): Observable<Blob> {
    return this.http.get(`${this.base}/invoices/${id}/attachments/${index}`, {
      responseType: 'blob',
    });
  }

  // --- FR e-reporting ---

  listEreports(kind?: string): Envelope<OaiEreport[]> {
    return this.http.get<OaiEnvelope<OaiEreport[]>>(`${this.base}/ereports`, {
      params: toHttpParams({ kind, per_page: 50 }),
    });
  }

  createEreport(payload: OaiEreportPayload): Envelope<OaiEreport> {
    return this.http.post<OaiEnvelope<OaiEreport>>(`${this.base}/ereports`, payload);
  }

  syncEreports(): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/ereports/sync`, {});
  }

  refreshEreport(id: string): Envelope<OaiEreport> {
    return this.http.post<OaiEnvelope<OaiEreport>>(`${this.base}/ereports/${id}/refresh`, {});
  }

  notifyPayment(payload: { invoice_id?: string; document_number?: string }): Envelope<OaiEreport> {
    return this.http.post<OaiEnvelope<OaiEreport>>(`${this.base}/payment-notifications`, payload);
  }

  // --- Receipts and e-receipts ---

  listReceipts(kind: OaiReceiptKind, filters: OaiReceiptFilters = {}): Envelope<OaiReceipt[]> {
    return this.http.get<OaiEnvelope<OaiReceipt[]>>(`${this.base}/receipts/${kind}`, {
      params: toHttpParams({ ...filters }),
    });
  }

  createReceipt(kind: OaiReceiptKind, payload: OaiReceiptPayload): Envelope<OaiReceipt> {
    return this.http.post<OaiEnvelope<OaiReceipt>>(`${this.base}/receipts/${kind}`, payload);
  }

  syncReceipts(kind: OaiReceiptKind): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/receipts/${kind}/sync`, {});
  }

  getReceipt(kind: OaiReceiptKind, id: string): Envelope<OaiReceipt> {
    return this.http.get<OaiEnvelope<OaiReceipt>>(`${this.base}/receipts/${kind}/${id}`);
  }

  refreshReceipt(kind: OaiReceiptKind, id: string): Envelope<OaiReceipt> {
    return this.http.post<OaiEnvelope<OaiReceipt>>(
      `${this.base}/receipts/${kind}/${id}/refresh`,
      {},
    );
  }

  returnReceiptItems(
    kind: OaiReceiptKind,
    id: string,
    payload: OaiReturnPayload,
  ): Envelope<OaiReceipt> {
    return this.http.patch<OaiEnvelope<OaiReceipt>>(
      `${this.base}/receipts/${kind}/${id}/return`,
      payload,
    );
  }

  voidReceipt(kind: OaiReceiptKind, id: string): Envelope<OaiReceipt> {
    return this.http.delete<OaiEnvelope<OaiReceipt>>(`${this.base}/receipts/${kind}/${id}`);
  }

  getReturnableItems(kind: OaiReceiptKind, id: string): Envelope<OaiReturnableItem[]> {
    return this.http.get<OaiEnvelope<OaiReturnableItem[]>>(
      `${this.base}/receipts/${kind}/${id}/returnable-items`,
    );
  }

  // --- Cashiers, stores and store events ---

  listCashiers(): Envelope<OaiCashier[]> {
    return this.http.get<OaiEnvelope<OaiCashier[]>>(`${this.base}/cashiers`, {
      params: toHttpParams({ per_page: 100 }),
    });
  }

  syncCashiers(): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/cashiers/sync`, {});
  }

  createCashier(payload: OaiCashierPayload): Envelope<OaiCashier> {
    return this.http.post<OaiEnvelope<OaiCashier>>(`${this.base}/cashiers`, payload);
  }

  refreshCashier(id: string): Envelope<OaiCashier> {
    return this.http.post<OaiEnvelope<OaiCashier>>(`${this.base}/cashiers/${id}/refresh`, {});
  }

  deleteCashier(id: string): Envelope<null> {
    return this.http.delete<OaiEnvelope<null>>(`${this.base}/cashiers/${id}`);
  }

  discardStore(storeId: string, reason?: string): Envelope<Record<string, unknown>> {
    return this.http.delete<OaiEnvelope<Record<string, unknown>>>(
      `${this.base}/stores/${encodeURIComponent(storeId)}`,
      { body: reason ? { reason } : {} },
    );
  }

  activateStore(storeId: string, years?: number): Envelope<Record<string, unknown>> {
    return this.http.patch<OaiEnvelope<Record<string, unknown>>>(
      `${this.base}/stores/${encodeURIComponent(storeId)}/activate`,
      years ? { years } : {},
    );
  }

  runStoreAction(
    storeId: string,
    action: string,
    payload: OaiStoreActionPayload,
  ): Envelope<OaiStoreEvent> {
    return this.http.post<OaiEnvelope<OaiStoreEvent>>(
      `${this.base}/stores/${encodeURIComponent(storeId)}/actions/${action}`,
      payload,
    );
  }

  listStoreEvents(storeId?: string): Envelope<OaiStoreEvent[]> {
    return this.http.get<OaiEnvelope<OaiStoreEvent[]>>(`${this.base}/store-events`, {
      params: toHttpParams({ store_id: storeId, per_page: 50 }),
    });
  }

  syncStoreEvents(): Envelope<OaiSyncResult> {
    return this.http.post<OaiEnvelope<OaiSyncResult>>(`${this.base}/store-events/sync`, {});
  }

  // --- Logs ---

  listApiLogs(success?: boolean, page = 1): Envelope<OaiApiLog[]> {
    return this.http.get<OaiEnvelope<OaiApiLog[]>>(`${this.base}/api-logs`, {
      params: toHttpParams({ success: success === undefined ? undefined : success ? 1 : 0, page }),
    });
  }

  listWebhookEvents(status?: string, page = 1): Envelope<OaiWebhookEvent[]> {
    return this.http.get<OaiEnvelope<OaiWebhookEvent[]>>(`${this.base}/webhook-events`, {
      params: toHttpParams({ status, page }),
    });
  }

  reprocessWebhookEvent(id: string): Envelope<OaiWebhookEvent> {
    return this.http.post<OaiEnvelope<OaiWebhookEvent>>(
      `${this.base}/webhook-events/${id}/reprocess`,
      {},
    );
  }
}

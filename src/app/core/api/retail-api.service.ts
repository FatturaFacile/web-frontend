import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  ApiResponse,
  CommercialDocumentResource,
  DailyCorrispettivoResource,
  PaginatedResponse,
  QueryFilterParams,
  RetailCashMovement,
  RetailCashMovementPayload,
  RetailCatalog,
  RetailChannelEvent,
  RetailDrawerSummary,
  RetailGiftCard,
  RetailGiftCardPayload,
  RetailOfflineSale,
  RetailOverview,
  RetailPosSession,
  RetailPromotion,
  RetailStockLevel,
  RetailSyncConflict,
  RetailSyncResponse,
  RetailTerminal,
  RetailTerminalPayload,
  RetailXReport,
  RetailZReport,
  RetailPosSessionPage,
  RetailReturn,
  RetailReturnPayload,
  RetailSaleRefundPayload,
  RetailTicket,
  RetailTicketLinePayload,
  RetailTicketPayload,
  RetailTicketPreview,
  StoreCommercialDocumentPayload,
} from '../models';
import { toHttpParams } from '../http/laravel-http.utils';

@Service()
export class RetailApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fiscal-retail`;

  getCommercialDocuments(params?: QueryFilterParams): Observable<PaginatedResponse<CommercialDocumentResource>> {
    return this.http.get<PaginatedResponse<CommercialDocumentResource>>(`${this.base}/commercial-documents`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }

  getCommercialDocument(id: string): Observable<ApiResponse<CommercialDocumentResource>> {
    return this.http.get<ApiResponse<CommercialDocumentResource>>(`${this.base}/commercial-documents/${id}`);
  }

  createCommercialDocument(payload: StoreCommercialDocumentPayload): Observable<ApiResponse<CommercialDocumentResource>> {
    return this.http.post<ApiResponse<CommercialDocumentResource>>(`${this.base}/commercial-documents`, payload);
  }

  voidCommercialDocument(id: string): Observable<ApiResponse<CommercialDocumentResource>> {
    return this.http.post<ApiResponse<CommercialDocumentResource>>(`${this.base}/commercial-documents/${id}/void`, {});
  }

  getDailyCorrispettivi(date: string): Observable<ApiResponse<DailyCorrispettivoResource>> {
    return this.http.get<ApiResponse<DailyCorrispettivoResource>>(`${this.base}/corrispettivi/daily/${date}`);
  }

  getPosSessions(params?: QueryFilterParams): Observable<ApiResponse<RetailPosSessionPage>> {
    return this.http.get<ApiResponse<RetailPosSessionPage>>(`${environment.apiBaseUrl}/retail/pos/sessions`, {
      params: params ? toHttpParams(params) : undefined,
    });
  }
  previewTicket(items: RetailTicketLinePayload[], terminalId?: string | null): Observable<{ data: RetailTicketPreview }> {
    return this.http.post<{ data: RetailTicketPreview }>(`${this.base}/pos/promotions/preview`, terminalId ? { items, pos_terminal_id: terminalId } : { items });
  }

  createTicket(payload: RetailTicketPayload): Observable<{ data: RetailTicket }> {
    return this.http.post<{ data: RetailTicket }>(`${this.base}/pos/tickets`, payload);
  }

  getTicket(id: string): Observable<{ data: RetailTicket }> {
    return this.http.get<{ data: RetailTicket }>(`${this.base}/pos/tickets/${id}`);
  }

  createReturn(saleId: string, payload: RetailReturnPayload): Observable<{ data: RetailReturn }> {
    return this.http.post<{ data: RetailReturn }>(`${this.base}/pos/sales/${saleId}/returns`, payload);
  }

  refundSale(saleId: string, payload: RetailSaleRefundPayload): Observable<{ data: RetailReturn }> {
    return this.http.post<{ data: RetailReturn }>(`${this.base}/pos/sales/${saleId}/refund`, payload);
  }

  // --- Terminals, sessions and Z closures -------------------------------------------------------------------------

  getTerminals(): Observable<{ data: RetailTerminal[] }> {
    return this.http.get<{ data: RetailTerminal[] }>(`${this.base}/pos/terminals`);
  }

  createTerminal(payload: RetailTerminalPayload): Observable<{ data: RetailTerminal }> {
    return this.http.post<{ data: RetailTerminal }>(`${this.base}/pos/terminals`, payload);
  }

  updateTerminal(id: string, payload: Partial<RetailTerminalPayload>): Observable<{ data: RetailTerminal }> {
    return this.http.put<{ data: RetailTerminal }>(`${this.base}/pos/terminals/${id}`, payload);
  }

  deleteTerminal(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/pos/terminals/${id}`);
  }

  openSession(terminalId: string, openingFloat: number): Observable<ApiResponse<RetailPosSession>> {
    return this.http.post<ApiResponse<RetailPosSession>>(`${environment.apiBaseUrl}/retail/pos/sessions`, { pos_terminal_id: terminalId, opening_float: openingFloat });
  }

  closeSession(sessionId: string, closingCash: number): Observable<ApiResponse<RetailPosSession>> {
    return this.http.post<ApiResponse<RetailPosSession>>(`${environment.apiBaseUrl}/retail/pos/sessions/${sessionId}/close`, { closing_cash: closingCash });
  }

  getCashMovements(sessionId: string): Observable<{ data: RetailCashMovement[]; summary: RetailDrawerSummary }> {
    return this.http.get<{ data: RetailCashMovement[]; summary: RetailDrawerSummary }>(`${this.base}/pos/sessions/${sessionId}/cash-movements`);
  }

  createCashMovement(sessionId: string, payload: RetailCashMovementPayload): Observable<{ data: RetailCashMovement }> {
    return this.http.post<{ data: RetailCashMovement }>(`${this.base}/pos/sessions/${sessionId}/cash-movements`, payload);
  }

  getXReport(sessionId: string): Observable<{ data: RetailXReport }> {
    return this.http.get<{ data: RetailXReport }>(`${this.base}/pos/sessions/${sessionId}/x-report`);
  }

  getZReport(sessionId: string): Observable<{ data: RetailZReport }> {
    return this.http.get<{ data: RetailZReport }>(`${this.base}/pos/sessions/${sessionId}/z-report`);
  }

  getZReports(params?: QueryFilterParams): Observable<PaginatedResponse<RetailZReport>> {
    return this.http.get<PaginatedResponse<RetailZReport>>(`${this.base}/pos/z-reports`, { params: params ? toHttpParams(params) : undefined });
  }

  // --- Offline sync -----------------------------------------------------------------------------------------------

  syncSales(sales: RetailOfflineSale[], terminalId: string | null): Observable<RetailSyncResponse> {
    return this.http.post<RetailSyncResponse>(`${this.base}/pos/sync/sales`, { pos_terminal_id: terminalId, sales });
  }

  getSyncConflicts(): Observable<{ data: RetailSyncConflict[] }> {
    return this.http.get<{ data: RetailSyncConflict[] }>(`${this.base}/pos/sync/conflicts`);
  }

  resolveSyncConflict(id: string, action: 'discard' | 'reassign', posSessionId: string | null, note: string | null): Observable<{ data: RetailSyncConflict }> {
    return this.http.post<{ data: RetailSyncConflict }>(`${this.base}/pos/sync/conflicts/${id}/resolve`, { action, pos_session_id: posSessionId, note });
  }

  // --- Gift cards, invoices ---------------------------------------------------------------------------------------

  getGiftCards(status?: string): Observable<{ data: RetailGiftCard[] }> {
    return this.http.get<{ data: RetailGiftCard[] }>(`${this.base}/pos/gift-cards`, { params: status ? toHttpParams({ status }) : undefined });
  }

  createGiftCard(payload: RetailGiftCardPayload): Observable<{ data: RetailGiftCard }> {
    return this.http.post<{ data: RetailGiftCard }>(`${this.base}/pos/gift-cards`, payload);
  }

  lookupGiftCard(code: string): Observable<{ data: RetailGiftCard }> {
    return this.http.get<{ data: RetailGiftCard }>(`${this.base}/pos/gift-cards/lookup/${encodeURIComponent(code)}`);
  }

  cancelGiftCard(id: string): Observable<{ data: RetailGiftCard }> {
    return this.http.post<{ data: RetailGiftCard }>(`${this.base}/pos/gift-cards/${id}/cancel`, {});
  }

  invoiceSale(saleId: string, contactId: string, simplified: boolean): Observable<{ data: { invoice_id: string; invoice_number: string | null; pos_sale_id: string } }> {
    return this.http.post<{ data: { invoice_id: string; invoice_number: string | null; pos_sale_id: string } }>(`${this.base}/pos/sales/${saleId}/invoice`, { contact_id: contactId, simplified });
  }

  // --- Omnichannel ------------------------------------------------------------------------------------------------

  getCatalog(params: { pos_terminal_id?: string; search?: string; category_id?: string; updated_since?: string; limit?: number }): Observable<RetailCatalog> {
    return this.http.get<RetailCatalog>(`${this.base}/omnichannel/catalog`, { params: toHttpParams(params) });
  }

  getOmnichannelStock(warehouseId?: string): Observable<{ data: RetailStockLevel[] }> {
    return this.http.get<{ data: RetailStockLevel[] }>(`${this.base}/omnichannel/stock`, { params: warehouseId ? toHttpParams({ warehouse_id: warehouseId }) : undefined });
  }

  getOmnichannelOverview(): Observable<{ data: RetailOverview }> {
    return this.http.get<{ data: RetailOverview }>(`${this.base}/omnichannel/overview`);
  }

  getChannelEvents(params: { after?: number; latest?: boolean; limit?: number; type?: string }): Observable<{ data: RetailChannelEvent[]; meta: { next_cursor: number | null } }> {
    return this.http.get<{ data: RetailChannelEvent[]; meta: { next_cursor: number | null } }>(`${this.base}/omnichannel/events`, { params: toHttpParams(params) });
  }

  getPromotions(isActive?: boolean): Observable<PaginatedResponse<RetailPromotion>> {
    return this.http.get<PaginatedResponse<RetailPromotion>>(`${this.base}/pos/promotions`, { params: toHttpParams({ per_page: 100, is_active: isActive === undefined ? undefined : isActive ? 1 : 0 }) });
  }
}

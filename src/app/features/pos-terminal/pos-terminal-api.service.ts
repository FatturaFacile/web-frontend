import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import {
  PosCashMovement,
  PosCashMovementInput,
  PosCatalogSnapshot,
  PosClosePayload,
  PosCloseResult,
  PosCustomer,
  PosEnvelope,
  PosGiftCardLookup,
  PosLoyaltyLookup,
  PosNewCustomer,
  PosOrder,
  PosOrderInput,
  PosSession,
  PosSyncRequest,
  PosSyncResponse,
  PosTerminal,
  PosTerminalPayload,
  PosXReport,
  PosZReport,
} from './pos-terminal.models';

/**
 * The POS decides itself how to present a network failure or a server refusal (offline queue, inline messages), so the
 * global toasts are skipped for these statuses (401 keeps the global handling: the session ended).
 */
const POS_LOCAL_STATUSES = [0, 403, 404, 409, 412, 429, 500, 502, 503, 504];
const POS_CONTEXT = handleErrorsLocally(...POS_LOCAL_STATUSES);

/** Endpoints of the omnichannel POS terminal (`/api/v1/pos-terminal/*`, Mod 085); every method returns the unwrapped `data`. */
@Service()
export class PosTerminalApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/pos-terminal`;

  private get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.http
      .get<PosEnvelope<T>>(`${this.base}${path}`, { params, context: POS_CONTEXT })
      .pipe(map((response) => response.data));
  }

  private post<T>(path: string, body: unknown = {}): Observable<T> {
    return this.http
      .post<PosEnvelope<T>>(`${this.base}${path}`, body, { context: POS_CONTEXT })
      .pipe(map((response) => response.data));
  }

  /** Lightweight call used as the connectivity heartbeat. */
  ping(): Observable<unknown> {
    return this.http.get(`${this.base}/terminals`, {
      params: new HttpParams().set('active', '1'),
      context: POS_CONTEXT,
    });
  }

  // --- Terminals ---

  listTerminals(activeOnly = false): Observable<PosTerminal[]> {
    return this.get<PosTerminal[]>(
      '/terminals',
      activeOnly ? new HttpParams().set('active', '1') : undefined,
    );
  }

  createTerminal(payload: PosTerminalPayload): Observable<PosTerminal> {
    return this.post<PosTerminal>('/terminals', payload);
  }

  updateTerminal(id: string, payload: PosTerminalPayload): Observable<PosTerminal> {
    return this.http
      .put<PosEnvelope<PosTerminal>>(`${this.base}/terminals/${id}`, payload, {
        context: POS_CONTEXT,
      })
      .pipe(map((response) => response.data));
  }

  deleteTerminal(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/terminals/${id}`, { context: POS_CONTEXT });
  }

  // --- Sessions and cash ---

  currentSession(terminalId: string): Observable<PosSession | null> {
    return this.get<PosSession | null>(
      '/sessions/current',
      new HttpParams().set('pos_terminal_id', terminalId),
    );
  }

  openSession(
    terminalId: string,
    openingCashFloat: string,
    clientOfflineUuid: string,
  ): Observable<PosSession> {
    return this.post<PosSession>('/sessions', {
      pos_terminal_id: terminalId,
      opening_cash_float: openingCashFloat,
      client_offline_uuid: clientOfflineUuid,
    });
  }

  recordCashMovement(
    sessionId: string,
    movement: PosCashMovementInput,
  ): Observable<PosCashMovement> {
    return this.post<PosCashMovement>(`/sessions/${sessionId}/cash-movements`, movement);
  }

  xReport(sessionId: string, blind = false): Observable<PosXReport> {
    return this.get<PosXReport>(
      `/sessions/${sessionId}/x-report`,
      blind ? new HttpParams().set('blind', '1') : undefined,
    );
  }

  beginClosing(sessionId: string): Observable<PosSession> {
    return this.post<PosSession>(`/sessions/${sessionId}/begin-closing`);
  }

  closeSession(sessionId: string, payload: PosClosePayload): Observable<PosCloseResult> {
    return this.post<PosCloseResult>(`/sessions/${sessionId}/close`, payload);
  }

  // --- Z reports ---

  listZReports(terminalId?: string): Observable<PosZReport[]> {
    return this.get<PosZReport[]>(
      '/z-reports',
      terminalId ? new HttpParams().set('pos_terminal_id', terminalId) : undefined,
    );
  }

  getZReport(id: string): Observable<PosZReport> {
    return this.get<PosZReport>(`/z-reports/${id}`);
  }

  // --- Catalog snapshot ---

  catalogSnapshot(terminalId: string, since?: string): Observable<PosCatalogSnapshot> {
    let params = new HttpParams().set('pos_terminal_id', terminalId);
    if (since) {
      params = params.set('since', since);
    }
    return this.get<PosCatalogSnapshot>('/catalog-snapshot', params);
  }

  // --- Orders ---

  completeOrder(order: PosOrderInput): Observable<PosOrder> {
    return this.post<PosOrder>('/orders/complete', order);
  }

  syncOrders(request: PosSyncRequest): Observable<PosSyncResponse> {
    return this.post<PosSyncResponse>('/orders/sync', request);
  }

  parkOrder(order: PosOrderInput): Observable<PosOrder> {
    return this.post<PosOrder>('/orders/park', order);
  }

  discardOrder(orderId: string): Observable<unknown> {
    return this.http.delete(`${this.base}/orders/${orderId}`, { context: POS_CONTEXT });
  }

  parkedOrders(sessionId: string): Observable<PosOrder[]> {
    return this.get<PosOrder[]>(`/sessions/${sessionId}/parked-orders`);
  }

  // --- Lookups ---

  quickCustomer(customer: PosNewCustomer): Observable<PosCustomer> {
    return this.post<PosCustomer>('/customers/quick', customer);
  }

  lookupGiftCard(code: string): Observable<PosGiftCardLookup> {
    return this.post<PosGiftCardLookup>('/gift-cards/lookup', { code });
  }

  lookupLoyalty(customerId: string): Observable<PosLoyaltyLookup> {
    return this.post<PosLoyaltyLookup>('/loyalty/lookup', { customer_id: customerId });
  }
}

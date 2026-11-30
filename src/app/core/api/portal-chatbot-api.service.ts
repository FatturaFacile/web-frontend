import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  ChatbotChannelConfig,
  ChatbotChannelPayload,
  ChatbotDossier,
  ChatbotHandoff,
  ChatbotHandoffFilters,
  ChatbotKnowledgeDocument,
  ChatbotKnowledgePayload,
  ChatbotKnowledgeStatus,
  ChatbotOperatorMessage,
  ChatbotOptions,
  ChatbotReindexResult,
  ChatDownloadLink,
  ChatEntrance,
  ChatLocale,
  ChatPaymentIntent,
  ChatPaymentMethod,
  ChatSession,
  ChatStartPayload,
  ChatTurnPayload,
  ChatWidgetConfig,
  PortalChatEnvelope,
} from '../models';

/** Chat widget endpoints (Mod 307): the same calls for the signed-in customer, the signed-in supplier and the anonymous visitor. */
@Service()
export class PortalChatbotWidgetApiService {
  private readonly http = inject(HttpClient);

  getConfig(entrance: ChatEntrance): Observable<PortalChatEnvelope<ChatWidgetConfig>> {
    return this.http.get<PortalChatEnvelope<ChatWidgetConfig>>(
      `${this.base(entrance)}/widget-config`,
      {
        headers: this.headers(entrance),
      },
    );
  }

  startSession(
    entrance: ChatEntrance,
    locale: ChatLocale | null,
  ): Observable<PortalChatEnvelope<ChatStartPayload>> {
    return this.http.post<PortalChatEnvelope<ChatStartPayload>>(
      `${this.base(entrance)}/sessions`,
      locale === null ? {} : { locale },
      { headers: this.headers(entrance, null, locale) },
    );
  }

  getMessages(
    entrance: ChatEntrance,
    sessionId: string,
    after: number,
    accessToken: string | null,
    locale: ChatLocale | null,
  ): Observable<PortalChatEnvelope<ChatTurnPayload>> {
    return this.http.get<PortalChatEnvelope<ChatTurnPayload>>(
      `${this.base(entrance)}/sessions/${sessionId}/messages`,
      { params: toHttpParams({ after }), headers: this.headers(entrance, accessToken, locale) },
    );
  }

  sendMessage(
    entrance: ChatEntrance,
    sessionId: string,
    message: string,
    accessToken: string | null,
    locale: ChatLocale | null,
  ): Observable<PortalChatEnvelope<ChatTurnPayload>> {
    return this.http.post<PortalChatEnvelope<ChatTurnPayload>>(
      `${this.base(entrance)}/sessions/${sessionId}/messages`,
      { message },
      { headers: this.headers(entrance, accessToken, locale) },
    );
  }

  requestHuman(
    entrance: ChatEntrance,
    sessionId: string,
    accessToken: string | null,
    locale: ChatLocale | null,
  ): Observable<PortalChatEnvelope<ChatTurnPayload>> {
    return this.http.post<PortalChatEnvelope<ChatTurnPayload>>(
      `${this.base(entrance)}/sessions/${sessionId}/handoff`,
      {},
      { headers: this.headers(entrance, accessToken, locale) },
    );
  }

  rate(
    entrance: ChatEntrance,
    sessionId: string,
    rating: number,
    comment: string | null,
    accessToken: string | null,
  ): Observable<PortalChatEnvelope<ChatSession>> {
    return this.http.post<PortalChatEnvelope<ChatSession>>(
      `${this.base(entrance)}/sessions/${sessionId}/rating`,
      { rating, comment },
      { headers: this.headers(entrance, accessToken) },
    );
  }

  invoiceDownload(
    entrance: ChatEntrance,
    sessionId: string,
    invoiceId: string,
    accessToken: string | null,
  ): Observable<PortalChatEnvelope<ChatDownloadLink>> {
    return this.http.post<PortalChatEnvelope<ChatDownloadLink>>(
      `${this.base(entrance)}/sessions/${sessionId}/cards/invoice-download`,
      { invoice_id: invoiceId },
      { headers: this.headers(entrance, accessToken) },
    );
  }

  paymentIntent(
    entrance: ChatEntrance,
    sessionId: string,
    invoiceId: string,
    method: ChatPaymentMethod | null,
    accessToken: string | null,
  ): Observable<PortalChatEnvelope<ChatPaymentIntent>> {
    return this.http.post<PortalChatEnvelope<ChatPaymentIntent>>(
      `${this.base(entrance)}/sessions/${sessionId}/cards/payment-intent`,
      { invoice_id: invoiceId, payment_method: method },
      { headers: this.headers(entrance, accessToken) },
    );
  }

  private base(entrance: ChatEntrance): string {
    switch (entrance.mode) {
      case 'supplier':
        return `${environment.apiBaseUrl}/supplier-self-service/chatbot`;
      case 'public':
        return `${environment.apiBaseUrl}/chatbot/public/${encodeURIComponent(entrance.publicKey)}`;
      default:
        return `${environment.apiBaseUrl}/portal/chatbot`;
    }
  }

  /** The customer's bearer is added by the portal interceptor; the supplier token and the guest session token travel in headers. */
  private headers(
    entrance: ChatEntrance,
    accessToken: string | null = null,
    locale: ChatLocale | null = null,
  ): HttpHeaders {
    let headers = new HttpHeaders();

    if (entrance.mode === 'supplier') {
      headers = headers.set('X-Supplier-Token', entrance.supplierToken);
    }
    if (accessToken) {
      headers = headers.set('X-Chat-Session-Token', accessToken);
    }
    if (locale) {
      headers = headers.set('X-Chat-Locale', locale);
    }

    return headers;
  }
}

/** Customer care console endpoints (Mod 307): handoff desk, channel configuration and knowledge base. */
@Service()
export class PortalChatbotAdminApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/portal-chatbot`;

  // --- Handoff desk ---

  listHandoffs(
    filters: ChatbotHandoffFilters = {},
  ): Observable<PortalChatEnvelope<ChatbotHandoff[]>> {
    return this.http.get<PortalChatEnvelope<ChatbotHandoff[]>>(`${this.base}/handoffs`, {
      params: toHttpParams({ ...filters, mine: filters.mine ? 1 : undefined }),
    });
  }

  getDossier(id: string): Observable<PortalChatEnvelope<ChatbotDossier>> {
    return this.http.get<PortalChatEnvelope<ChatbotDossier>>(`${this.base}/handoffs/${id}`);
  }

  getTranscript(
    id: string,
    after: number,
  ): Observable<PortalChatEnvelope<ChatbotOperatorMessage[]>> {
    return this.http.get<PortalChatEnvelope<ChatbotOperatorMessage[]>>(
      `${this.base}/handoffs/${id}/messages`,
      { params: toHttpParams({ after }) },
    );
  }

  claimHandoff(id: string): Observable<PortalChatEnvelope<ChatbotHandoff>> {
    return this.http.post<PortalChatEnvelope<ChatbotHandoff>>(
      `${this.base}/handoffs/${id}/claim`,
      {},
    );
  }

  replyToHandoff(
    id: string,
    message: string,
  ): Observable<PortalChatEnvelope<ChatbotOperatorMessage>> {
    return this.http.post<PortalChatEnvelope<ChatbotOperatorMessage>>(
      `${this.base}/handoffs/${id}/reply`,
      { message },
    );
  }

  resolveHandoff(id: string, note: string | null): Observable<PortalChatEnvelope<ChatbotHandoff>> {
    return this.http.post<PortalChatEnvelope<ChatbotHandoff>>(
      `${this.base}/handoffs/${id}/resolve`,
      { note },
    );
  }

  // --- Channels ---

  getOptions(): Observable<PortalChatEnvelope<ChatbotOptions>> {
    return this.http.get<PortalChatEnvelope<ChatbotOptions>>(`${this.base}/options`);
  }

  listChannels(): Observable<PortalChatEnvelope<ChatbotChannelConfig[]>> {
    return this.http.get<PortalChatEnvelope<ChatbotChannelConfig[]>>(`${this.base}/channels`);
  }

  createChannel(
    payload: ChatbotChannelPayload,
  ): Observable<PortalChatEnvelope<ChatbotChannelConfig>> {
    return this.http.post<PortalChatEnvelope<ChatbotChannelConfig>>(
      `${this.base}/channels`,
      payload,
    );
  }

  updateChannel(
    id: string,
    payload: Partial<ChatbotChannelPayload>,
  ): Observable<PortalChatEnvelope<ChatbotChannelConfig>> {
    return this.http.put<PortalChatEnvelope<ChatbotChannelConfig>>(
      `${this.base}/channels/${id}`,
      payload,
    );
  }

  rotateChannelKey(id: string): Observable<PortalChatEnvelope<ChatbotChannelConfig>> {
    return this.http.post<PortalChatEnvelope<ChatbotChannelConfig>>(
      `${this.base}/channels/${id}/rotate-key`,
      {},
    );
  }

  deleteChannel(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/channels/${id}`);
  }

  // --- Knowledge base ---

  listDocuments(
    locale?: string,
    sourceType?: string,
  ): Observable<PortalChatEnvelope<ChatbotKnowledgeDocument[]>> {
    return this.http.get<PortalChatEnvelope<ChatbotKnowledgeDocument[]>>(
      `${this.base}/knowledge/documents`,
      { params: toHttpParams({ locale, source_type: sourceType }) },
    );
  }

  saveDocument(
    payload: ChatbotKnowledgePayload,
  ): Observable<PortalChatEnvelope<{ source_id: string; chunks: number }>> {
    return this.http.post<PortalChatEnvelope<{ source_id: string; chunks: number }>>(
      `${this.base}/knowledge/documents`,
      payload,
    );
  }

  deleteDocument(
    sourceType: string,
    sourceId: string,
    locale?: string,
  ): Observable<PortalChatEnvelope<{ removed: number }>> {
    return this.http.delete<PortalChatEnvelope<{ removed: number }>>(
      `${this.base}/knowledge/documents/${sourceType}/${encodeURIComponent(sourceId)}`,
      { params: toHttpParams({ locale }) },
    );
  }

  getKnowledgeStatus(): Observable<PortalChatEnvelope<ChatbotKnowledgeStatus>> {
    return this.http.get<PortalChatEnvelope<ChatbotKnowledgeStatus>>(
      `${this.base}/knowledge/status`,
    );
  }

  reindexKnowledge(sourceId?: string): Observable<PortalChatEnvelope<ChatbotReindexResult>> {
    return this.http.post<PortalChatEnvelope<ChatbotReindexResult>>(
      `${this.base}/knowledge/reindex`,
      {},
      { params: toHttpParams({ source_id: sourceId }) },
    );
  }
}

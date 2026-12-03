import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  CertifiedMailAccount,
  CertifiedMailAccountPayload,
  CertifiedMailAssignPayload,
  CertifiedMailConnectionResult,
  CertifiedMailDashboardStats,
  CertifiedMailDeadline,
  CertifiedMailDeadlineFilters,
  CertifiedMailDownloadKind,
  CertifiedMailEntityOption,
  CertifiedMailEntityType,
  CertifiedMailEnvelope,
  CertifiedMailMessage,
  CertifiedMailMessageDetail,
  CertifiedMailMessageFilters,
  CertifiedMailPreset,
  CertifiedMailRenderedTemplate,
  CertifiedMailReplyPayload,
  CertifiedMailSyncResult,
  CertifiedMailTemplate,
  CertifiedMailTemplatePayload,
  CertifiedMailTriageStatus,
} from '../models';

/** Certified mail gateway endpoints: PEC / REM and Swiss IncaMail / PrivaSphere (Mod 306). */
@Service()
export class CertifiedMailApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/certified-mail`;

  // --- Accounts ---

  getPresets(): Observable<CertifiedMailEnvelope<CertifiedMailPreset[]>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailPreset[]>>(`${this.base}/presets`);
  }

  listAccounts(): Observable<CertifiedMailEnvelope<CertifiedMailAccount[]>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailAccount[]>>(`${this.base}/accounts`);
  }

  createAccount(
    payload: CertifiedMailAccountPayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailAccount>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailAccount>>(
      `${this.base}/accounts`,
      payload,
    );
  }

  updateAccount(
    id: string,
    payload: CertifiedMailAccountPayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailAccount>> {
    return this.http.put<CertifiedMailEnvelope<CertifiedMailAccount>>(
      `${this.base}/accounts/${id}`,
      payload,
    );
  }

  deleteAccount(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/accounts/${id}`);
  }

  testConnection(id: string): Observable<CertifiedMailEnvelope<CertifiedMailConnectionResult>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailConnectionResult>>(
      `${this.base}/accounts/${id}/test-connection`,
      {},
    );
  }

  syncAccount(id: string): Observable<CertifiedMailEnvelope<CertifiedMailSyncResult>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailSyncResult>>(
      `${this.base}/accounts/${id}/sync`,
      {},
    );
  }

  // --- Messages ---

  listMessages(
    filters: CertifiedMailMessageFilters = {},
  ): Observable<CertifiedMailEnvelope<CertifiedMailMessage[]>> {
    const { escalated: _escalated, ...query } = filters;

    return this.http.get<CertifiedMailEnvelope<CertifiedMailMessage[]>>(`${this.base}/messages`, {
      params: toHttpParams(query),
    });
  }

  getMessage(id: string): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}`,
    );
  }

  assign(
    id: string,
    payload: CertifiedMailAssignPayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/assign`,
      payload,
    );
  }

  acknowledge(id: string): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/acknowledge`,
      {},
    );
  }

  linkEntity(
    id: string,
    entityType: CertifiedMailEntityType,
    entityId: string | null,
  ): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/link-entity`,
      { entity_type: entityType, entity_id: entityId },
    );
  }

  setTriage(
    id: string,
    triageStatus: CertifiedMailTriageStatus,
  ): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/triage`,
      { triage_status: triageStatus },
    );
  }

  preserve(id: string): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/preserve`,
      {},
    );
  }

  reply(
    id: string,
    payload: CertifiedMailReplyPayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailMessageDetail>> {
    const form = new FormData();
    form.append('subject', payload.subject);
    form.append('body', payload.body);
    if (payload.template_id) {
      form.append('template_id', payload.template_id);
    }
    for (const address of payload.to_addresses ?? []) {
      form.append('to_addresses[]', address);
    }
    for (const file of payload.attachments ?? []) {
      form.append('attachments[]', file, file.name);
    }

    return this.http.post<CertifiedMailEnvelope<CertifiedMailMessageDetail>>(
      `${this.base}/messages/${id}/reply`,
      form,
    );
  }

  downloadEnvelopePart(id: string, kind: CertifiedMailDownloadKind): Observable<Blob> {
    return this.http.get(`${this.base}/messages/${id}/download/${kind}`, { responseType: 'blob' });
  }

  downloadAttachment(id: string, attachmentId: string): Observable<Blob> {
    return this.http.get(`${this.base}/messages/${id}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    });
  }

  lookupEntities(
    type: CertifiedMailEntityType,
    q: string,
  ): Observable<CertifiedMailEnvelope<CertifiedMailEntityOption[]>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailEntityOption[]>>(
      `${this.base}/entity-lookup`,
      { params: toHttpParams({ type, q }) },
    );
  }

  // --- Deadlines and dashboard ---

  listDeadlines(
    filters: CertifiedMailDeadlineFilters = {},
  ): Observable<CertifiedMailEnvelope<CertifiedMailDeadline[]>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailDeadline[]>>(`${this.base}/deadlines`, {
      params: toHttpParams(filters),
    });
  }

  resolveDeadline(
    id: string,
    resolutionNote?: string,
  ): Observable<CertifiedMailEnvelope<CertifiedMailDeadline>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailDeadline>>(
      `${this.base}/deadlines/${id}/resolve`,
      { resolution_note: resolutionNote ?? null },
    );
  }

  getDashboardStats(): Observable<CertifiedMailEnvelope<CertifiedMailDashboardStats>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailDashboardStats>>(
      `${this.base}/dashboard-stats`,
    );
  }

  // --- Reply templates ---

  listTemplates(): Observable<CertifiedMailEnvelope<CertifiedMailTemplate[]>> {
    return this.http.get<CertifiedMailEnvelope<CertifiedMailTemplate[]>>(
      `${this.base}/reply-templates`,
    );
  }

  createTemplate(
    payload: CertifiedMailTemplatePayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailTemplate>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailTemplate>>(
      `${this.base}/reply-templates`,
      payload,
    );
  }

  updateTemplate(
    id: string,
    payload: CertifiedMailTemplatePayload,
  ): Observable<CertifiedMailEnvelope<CertifiedMailTemplate>> {
    return this.http.put<CertifiedMailEnvelope<CertifiedMailTemplate>>(
      `${this.base}/reply-templates/${id}`,
      payload,
    );
  }

  deleteTemplate(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/reply-templates/${id}`);
  }

  renderTemplate(
    id: string,
    messageId: string,
  ): Observable<CertifiedMailEnvelope<CertifiedMailRenderedTemplate>> {
    return this.http.post<CertifiedMailEnvelope<CertifiedMailRenderedTemplate>>(
      `${this.base}/reply-templates/${id}/render`,
      { message_id: messageId },
    );
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { ApiResponse, PaginatedResponse, toHttpParams } from '@core';
import {
  OmnichannelAccount,
  OmnichannelAccountPayload,
  OmnichannelAnalytics,
  OmnichannelAssignee,
  OmnichannelCompliance,
  OmnichannelConnectionTest,
  OmnichannelConsent,
  OmnichannelConsentPayload,
  OmnichannelDispatchRequest,
  OmnichannelEntityContext,
  OmnichannelEntityType,
  OmnichannelMessage,
  OmnichannelPreview,
  OmnichannelPreviewRequest,
  OmnichannelTemplate,
  OmnichannelTemplateFilter,
  OmnichannelTemplatePayload,
  OmnichannelThread,
  OmnichannelThreadFilter,
  OmnichannelThreadStatus,
} from '../models/omnichannel.models';

/** HTTP client of the omnichannel messaging API (WhatsApp Business, Telegram bot, SMS gateways, unified inbox). */
@Service()
export class OmnichannelApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/omnichannel`;

  // Accounts

  getAccounts(): Observable<PaginatedResponse<OmnichannelAccount>> {
    return this.http.get<PaginatedResponse<OmnichannelAccount>>(`${this.base}/accounts`);
  }

  createAccount(payload: OmnichannelAccountPayload): Observable<ApiResponse<OmnichannelAccount>> {
    return this.http.post<ApiResponse<OmnichannelAccount>>(`${this.base}/accounts`, payload);
  }

  updateAccount(id: string, payload: Partial<OmnichannelAccountPayload>): Observable<ApiResponse<OmnichannelAccount>> {
    return this.http.put<ApiResponse<OmnichannelAccount>>(`${this.base}/accounts/${id}`, payload);
  }

  deleteAccount(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/accounts/${id}`);
  }

  testAccountConnection(id: string): Observable<ApiResponse<OmnichannelConnectionTest>> {
    return this.http.post<ApiResponse<OmnichannelConnectionTest>>(`${this.base}/accounts/${id}/test-connection`, {});
  }

  // Templates

  getTemplates(filter?: OmnichannelTemplateFilter): Observable<PaginatedResponse<OmnichannelTemplate>> {
    return this.http.get<PaginatedResponse<OmnichannelTemplate>>(`${this.base}/templates`, {
      params: filter ? toHttpParams(filter) : undefined,
    });
  }

  createTemplate(payload: OmnichannelTemplatePayload): Observable<ApiResponse<OmnichannelTemplate>> {
    return this.http.post<ApiResponse<OmnichannelTemplate>>(`${this.base}/templates`, payload);
  }

  updateTemplate(id: string, payload: Partial<OmnichannelTemplatePayload>): Observable<ApiResponse<OmnichannelTemplate>> {
    return this.http.put<ApiResponse<OmnichannelTemplate>>(`${this.base}/templates/${id}`, payload);
  }

  deleteTemplate(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/templates/${id}`);
  }

  previewTemplate(payload: OmnichannelPreviewRequest): Observable<ApiResponse<OmnichannelPreview>> {
    return this.http.post<ApiResponse<OmnichannelPreview>>(`${this.base}/templates/preview`, payload);
  }

  // Threads and messages

  getThreads(filter?: OmnichannelThreadFilter): Observable<PaginatedResponse<OmnichannelThread>> {
    return this.http.get<PaginatedResponse<OmnichannelThread>>(`${this.base}/threads`, {
      params: filter ? toHttpParams(filter) : undefined,
    });
  }

  getThread(id: string): Observable<ApiResponse<OmnichannelThread>> {
    return this.http.get<ApiResponse<OmnichannelThread>>(`${this.base}/threads/${id}`);
  }

  getThreadMessages(id: string, page = 1, perPage = 100): Observable<PaginatedResponse<OmnichannelMessage>> {
    return this.http.get<PaginatedResponse<OmnichannelMessage>>(`${this.base}/threads/${id}/messages`, {
      params: toHttpParams({ page, per_page: perPage }),
    });
  }

  replyToThread(id: string, body: string): Observable<ApiResponse<OmnichannelMessage>> {
    return this.http.post<ApiResponse<OmnichannelMessage>>(`${this.base}/threads/${id}/reply`, { body });
  }

  assignThread(id: string, userId: string | null): Observable<ApiResponse<OmnichannelThread>> {
    return this.http.post<ApiResponse<OmnichannelThread>>(`${this.base}/threads/${id}/assign`, { user_id: userId });
  }

  changeThreadStatus(id: string, status: OmnichannelThreadStatus): Observable<ApiResponse<OmnichannelThread>> {
    return this.http.post<ApiResponse<OmnichannelThread>>(`${this.base}/threads/${id}/status`, { status });
  }

  markThreadRead(id: string): Observable<ApiResponse<OmnichannelThread>> {
    return this.http.post<ApiResponse<OmnichannelThread>>(`${this.base}/threads/${id}/read`, {});
  }

  getThreadCompliance(id: string): Observable<ApiResponse<OmnichannelCompliance>> {
    return this.http.get<ApiResponse<OmnichannelCompliance>>(`${this.base}/threads/${id}/compliance`);
  }

  getAssignees(): Observable<ApiResponse<OmnichannelAssignee[]>> {
    return this.http.get<ApiResponse<OmnichannelAssignee[]>>(`${this.base}/assignees`);
  }

  // Dispatch from ERP records

  dispatchMessage(payload: OmnichannelDispatchRequest): Observable<ApiResponse<OmnichannelMessage>> {
    return this.http.post<ApiResponse<OmnichannelMessage>>(`${this.base}/messages/dispatch`, payload);
  }

  getEntityContext(type: OmnichannelEntityType, id: string): Observable<ApiResponse<OmnichannelEntityContext>> {
    return this.http.get<ApiResponse<OmnichannelEntityContext>>(`${this.base}/entities/${type}/${id}/context`);
  }

  // Consents

  getConsents(phone?: string): Observable<PaginatedResponse<OmnichannelConsent>> {
    return this.http.get<PaginatedResponse<OmnichannelConsent>>(`${this.base}/consents`, {
      params: toHttpParams({ phone_e164: phone }),
    });
  }

  saveConsent(payload: OmnichannelConsentPayload): Observable<ApiResponse<OmnichannelConsent>> {
    return this.http.post<ApiResponse<OmnichannelConsent>>(`${this.base}/consents`, payload);
  }

  optOutConsent(id: string, reason?: string): Observable<ApiResponse<OmnichannelConsent>> {
    return this.http.post<ApiResponse<OmnichannelConsent>>(`${this.base}/consents/${id}/opt-out`, { reason });
  }

  // Analytics

  getAnalytics(): Observable<ApiResponse<OmnichannelAnalytics>> {
    return this.http.get<ApiResponse<OmnichannelAnalytics>>(`${this.base}/analytics`);
  }
}

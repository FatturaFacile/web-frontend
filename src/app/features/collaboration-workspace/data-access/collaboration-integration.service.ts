import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { ApiResponse, PaginatedResponse, toHttpParams } from '@core';
import {
  ApprovalCardDelivery,
  ApprovalDeliveryFilter,
  CalendarBinding,
  CalendarBindingChanges,
  CalendarBindingPayload,
  CalendarProvider,
  CalendarSyncResult,
  ChatChannel,
  CollaborationIdentity,
  CollaborationIntegration,
  CollaborationOAuthPurpose,
  CollaborationPlatform,
  CollaborationStatus,
  OAuthAuthorizeUrl,
  OAuthCallbackPayload,
  OAuthCallbackResult,
  ProviderCalendar,
} from '../models/collaboration-workspace.models';
import { platformSlug } from '../collaboration-workspace.util';

/** HTTP client of the collaboration API: Teams, Slack and Google Workspace workspaces, personal links, calendar bindings and the approval card log. */
@Service()
export class CollaborationIntegrationService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/collaboration`;

  getStatus(): Observable<ApiResponse<CollaborationStatus>> {
    return this.http.get<ApiResponse<CollaborationStatus>>(`${this.base}/status`);
  }

  // OAuth2 connection of a workspace and personal account links

  getAuthorizeUrl(platform: CollaborationPlatform, purpose: CollaborationOAuthPurpose): Observable<ApiResponse<OAuthAuthorizeUrl>> {
    return this.http.post<ApiResponse<OAuthAuthorizeUrl>>(`${this.base}/oauth/${platformSlug(platform)}/authorize-url`, { purpose });
  }

  completeOAuth(platform: CollaborationPlatform, payload: OAuthCallbackPayload): Observable<ApiResponse<OAuthCallbackResult>> {
    return this.http.post<ApiResponse<OAuthCallbackResult>>(`${this.base}/oauth/${platformSlug(platform)}/callback`, payload);
  }

  unlinkIdentity(platform: CollaborationPlatform): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/identity/unlink/${platformSlug(platform)}`);
  }

  linkIdentity(platform: CollaborationPlatform, code: string, state: string): Observable<ApiResponse<CollaborationIdentity>> {
    return this.http.post<ApiResponse<CollaborationIdentity>>(`${this.base}/identity/link`, { platform: platformSlug(platform), code, state });
  }

  // Connected workspaces (administrators)

  updateIntegration(id: string, changes: { default_alerts_channel_id: string | null }): Observable<ApiResponse<CollaborationIntegration>> {
    return this.http.patch<ApiResponse<CollaborationIntegration>>(`${this.base}/integrations/${id}`, changes);
  }

  getChannels(id: string): Observable<ApiResponse<ChatChannel[]>> {
    return this.http.get<ApiResponse<ChatChannel[]>>(`${this.base}/integrations/${id}/channels`);
  }

  checkHealth(id: string): Observable<ApiResponse<CollaborationIntegration>> {
    return this.http.post<ApiResponse<CollaborationIntegration>>(`${this.base}/integrations/${id}/health-check`, {});
  }

  disconnect(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/integrations/${id}`);
  }

  // Calendars of the signed-in user

  getProviderCalendars(provider: CalendarProvider): Observable<ApiResponse<ProviderCalendar[]>> {
    return this.http.get<ApiResponse<ProviderCalendar[]>>(`${this.base}/calendar-providers/${provider}/calendars`);
  }

  getBindings(): Observable<ApiResponse<CalendarBinding[]>> {
    return this.http.get<ApiResponse<CalendarBinding[]>>(`${this.base}/calendar-bindings`);
  }

  createBinding(payload: CalendarBindingPayload): Observable<ApiResponse<CalendarBinding>> {
    return this.http.post<ApiResponse<CalendarBinding>>(`${this.base}/calendar-bindings`, payload);
  }

  updateBinding(id: string, changes: CalendarBindingChanges): Observable<ApiResponse<CalendarBinding>> {
    return this.http.patch<ApiResponse<CalendarBinding>>(`${this.base}/calendar-bindings/${id}`, changes);
  }

  deleteBinding(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/calendar-bindings/${id}`);
  }

  syncNow(id: string): Observable<ApiResponse<CalendarSyncResult>> {
    return this.http.post<ApiResponse<CalendarSyncResult>>(`${this.base}/calendar-bindings/${id}/sync-now`, {});
  }

  // Delivery log of the approval cards (administrators)

  getDeliveries(filter?: ApprovalDeliveryFilter): Observable<PaginatedResponse<ApprovalCardDelivery>> {
    return this.http.get<PaginatedResponse<ApprovalCardDelivery>>(`${this.base}/deliveries`, {
      params: filter ? toHttpParams(filter) : undefined,
    });
  }
}

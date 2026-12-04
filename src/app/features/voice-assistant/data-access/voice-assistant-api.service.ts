import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@env';
import { ApiResponse, PaginatedResponse, toHttpParams } from '@core';
import {
  VoiceExecuteRequest,
  VoiceExecutionLog,
  VoiceIntentCatalogEntry,
  VoiceLinking,
  VoiceLinkingFilter,
  VoiceLinkingPayload,
  VoiceLinkingUpdatePayload,
  VoiceLocale,
  VoiceLogFilter,
  VoiceOAuthAuthorizeRequest,
  VoiceOAuthAuthorizeResult,
  VoiceOAuthSetup,
  VoicePairingCode,
  VoicePinPayload,
  VoicePlatform,
  VoiceResponse,
} from '../models/voice-assistant.models';

/** HTTP client of the voice assistants API (Alexa, Google Assistant, Siri Shortcuts, in-app console, Voice PIN, audit log). */
@Service()
export class VoiceAssistantApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/voice`;

  // Linkings

  getLinkings(filter?: VoiceLinkingFilter): Observable<PaginatedResponse<VoiceLinking>> {
    return this.http.get<PaginatedResponse<VoiceLinking>>(`${this.base}/linkings`, { params: filter ? toHttpParams(filter) : undefined });
  }

  createLinking(payload: VoiceLinkingPayload): Observable<ApiResponse<VoiceLinking>> {
    return this.http.post<ApiResponse<VoiceLinking>>(`${this.base}/linkings`, payload);
  }

  updateLinking(id: string, payload: VoiceLinkingUpdatePayload): Observable<ApiResponse<VoiceLinking>> {
    return this.http.patch<ApiResponse<VoiceLinking>>(`${this.base}/linkings/${id}`, payload);
  }

  revokeLinking(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.base}/linkings/${id}`);
  }

  setPin(id: string, payload: VoicePinPayload): Observable<ApiResponse<VoiceLinking>> {
    return this.http.put<ApiResponse<VoiceLinking>>(`${this.base}/linkings/${id}/pin`, payload);
  }

  resetPin(id: string): Observable<ApiResponse<VoiceLinking>> {
    return this.http.delete<ApiResponse<VoiceLinking>>(`${this.base}/linkings/${id}/pin`);
  }

  createPairingCode(platform: VoicePlatform, locale: VoiceLocale): Observable<ApiResponse<VoicePairingCode>> {
    return this.http.post<ApiResponse<VoicePairingCode>>(`${this.base}/linkings/pairing-code`, { voice_platform: platform, locale });
  }

  // OAuth account linking

  getOAuthSetup(): Observable<ApiResponse<VoiceOAuthSetup>> {
    return this.http.get<ApiResponse<VoiceOAuthSetup>>(`${this.base}/oauth/setup`);
  }

  authorizeOAuth(request: VoiceOAuthAuthorizeRequest): Observable<ApiResponse<VoiceOAuthAuthorizeResult>> {
    return this.http.post<ApiResponse<VoiceOAuthAuthorizeResult>>(`${this.base}/oauth/authorize`, request);
  }

  // Execution log

  getLogs(filter?: VoiceLogFilter): Observable<PaginatedResponse<VoiceExecutionLog>> {
    return this.http.get<PaginatedResponse<VoiceExecutionLog>>(`${this.base}/logs`, { params: filter ? toHttpParams(filter) : undefined });
  }

  getLog(id: string): Observable<ApiResponse<VoiceExecutionLog>> {
    return this.http.get<ApiResponse<VoiceExecutionLog>>(`${this.base}/logs/${id}`);
  }

  // Catalog

  getIntentCatalog(locale?: VoiceLocale): Observable<ApiResponse<VoiceIntentCatalogEntry[]>> {
    return this.http.get<ApiResponse<VoiceIntentCatalogEntry[]>>(`${this.base}/catalog/intents`, { params: locale ? toHttpParams({ locale }) : undefined });
  }

  // Commands

  execute(request: VoiceExecuteRequest): Observable<ApiResponse<VoiceResponse>> {
    return this.http.post<ApiResponse<VoiceResponse>>(`${this.base}/intents/execute`, request);
  }

  transcribeAndExecute(audio: Blob, options: { locale: VoiceLocale; sessionId: string; platform?: VoicePlatform }): Observable<ApiResponse<VoiceResponse>> {
    const form = new FormData();
    form.append('audio', audio, `voice.${extensionOf(audio.type)}`);
    form.append('locale', options.locale);
    form.append('session_id', options.sessionId);
    if (options.platform) {
      form.append('voice_platform', options.platform);
    }
    return this.http.post<ApiResponse<VoiceResponse>>(`${this.base}/audio/transcribe-and-execute`, form);
  }
}

function extensionOf(mime: string): string {
  if (mime.includes('wav')) {
    return 'wav';
  }
  if (mime.includes('ogg')) {
    return 'ogg';
  }
  if (mime.includes('mp4')) {
    return 'm4a';
  }
  return 'webm';
}

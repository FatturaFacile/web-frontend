import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { handleErrorsLocally } from '../http/error-handling.context';
import { ApiResponse } from '../models';
import {
  TenantBranding,
  UpdateTenantBrandingPayload,
  UpdateUserUiPreferencesPayload,
  UserUiPreferences,
} from '../theme/ui-preferences.types';

/** Interface preferences of the signed-in user and the branding of the active tenant. */
@Service()
export class UiPreferencesApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getUserPreferences(): Observable<ApiResponse<UserUiPreferences>> {
    return this.http.get<ApiResponse<UserUiPreferences>>(`${this.base}/user/preferences`, {
      context: handleErrorsLocally(404, 503),
    });
  }

  updateUserPreferences(
    payload: UpdateUserUiPreferencesPayload,
  ): Observable<ApiResponse<UserUiPreferences>> {
    return this.http.patch<ApiResponse<UserUiPreferences>>(
      `${this.base}/user/preferences`,
      payload,
      { context: handleErrorsLocally(404, 503) },
    );
  }

  getTenantBranding(): Observable<ApiResponse<TenantBranding>> {
    return this.http.get<ApiResponse<TenantBranding>>(`${this.base}/tenant/branding`, {
      context: handleErrorsLocally(404, 503),
    });
  }

  updateTenantBranding(
    payload: UpdateTenantBrandingPayload,
  ): Observable<ApiResponse<TenantBranding>> {
    return this.http.patch<ApiResponse<TenantBranding>>(`${this.base}/tenant/branding`, payload, {
      context: handleErrorsLocally(404, 503),
    });
  }
}

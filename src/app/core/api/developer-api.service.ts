import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { ApiResponse, PaginatedResponse } from '../models';

/** An API key of the company. The token is never part of it, only its short prefix. */
export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
}

/** The answer to creating or rotating a key: the only time the token is returned. */
export interface ApiKeyIssued extends ApiKeyRecord {
  token: string;
  replaces?: string;
}

export interface ApiKeyScopesInfo {
  scopes: string[];
  rate_limit_per_minute: number;
  tenant_rate_limit_per_minute: number;
}

export interface ApiKeyRequest {
  name: string;
  scopes: string[];
  expires_at?: string | null;
}

export interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: { type?: string; format?: string; enum?: unknown[] };
}

export interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  deprecated?: boolean;
  parameters?: OpenApiParameter[];
  requestBody?: { required?: boolean; content?: Record<string, { schema?: unknown }> };
  responses?: Record<string, { description?: string }>;
  security?: Record<string, string[]>[];
}

/** The part of an OpenAPI document the endpoint explorer reads. */
export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  servers?: { url: string; description?: string }[];
  tags?: { name: string; description?: string }[];
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: { securitySchemes?: Record<string, { type: string; scheme?: string; name?: string; in?: string; description?: string }> };
}

/** Developer portal: API keys of the company and the OpenAPI document of the API (`/integrations/api-keys`, `/openapi.json`). */
@Service()
export class DeveloperApiService {
  private readonly http = inject(HttpClient);
  private readonly integrations = `${environment.apiBaseUrl}/integrations`;

  listKeys(): Observable<PaginatedResponse<ApiKeyRecord>> {
    return this.http.get<PaginatedResponse<ApiKeyRecord>>(`${this.integrations}/api-keys`, {
      params: toHttpParams({ per_page: 200 }),
    });
  }

  getScopes(): Observable<ApiResponse<ApiKeyScopesInfo>> {
    return this.http.get<ApiResponse<ApiKeyScopesInfo>>(`${this.integrations}/api-key-scopes`);
  }

  /** The token is returned only in this response. */
  createKey(payload: ApiKeyRequest): Observable<ApiResponse<ApiKeyIssued>> {
    return this.http.post<ApiResponse<ApiKeyIssued>>(`${this.integrations}/api-keys`, payload);
  }

  /** Replaces a key keeping its name, scopes and expiry: the old key is revoked at once. */
  rotateKey(id: string): Observable<ApiResponse<ApiKeyIssued>> {
    return this.http.post<ApiResponse<ApiKeyIssued>>(`${this.integrations}/api-keys/${id}/rotate`, {});
  }

  revokeKey(id: string): Observable<ApiResponse<ApiKeyRecord>> {
    return this.http.delete<ApiResponse<ApiKeyRecord>>(`${this.integrations}/api-keys/${id}`);
  }

  getOpenApiDocument(): Observable<OpenApiDocument> {
    return this.http.get<OpenApiDocument>(`${environment.apiBaseUrl}/openapi.json`);
  }
}
